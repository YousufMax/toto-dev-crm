import { Router } from 'express';
import crypto from 'crypto';
import { postgresAuthRepo, verifyPassword } from '../db/authRepo.js';
import { postgresHRRepo } from '../db/hrRepo.js';
import { query } from '../db/postgres.js';
import { generateToken, requireStrictAuth } from '../middleware/auth.js';
import { store } from '../db/store.js';
export const mobileAuthRouter = Router();
function hashToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}
// POST /api/mobile/auth/login
mobileAuthRouter.post('/auth/login', async (req, res) => {
    try {
        const { usernameOrEmail, password, deviceId, deviceName, platform, appVersion, pushToken } = req.body;
        if (!usernameOrEmail || !password) {
            return res.status(400).json({ success: false, message: 'Username/email and password are required.' });
        }
        const policies = await postgresHRRepo.getPolicies();
        if (!policies.mobileAccessEnabled) {
            return res.status(403).json({
                success: false,
                message: 'Mobile app access is currently disabled by your administrator.',
            });
        }
        const userWithCreds = await postgresAuthRepo.getUserByEmailOrUsernameWithCredentials(String(usernameOrEmail).trim());
        if (!userWithCreds || !verifyPassword(String(password), userWithCreds.passwordHash)) {
            return res.status(401).json({ success: false, message: 'Invalid credentials.' });
        }
        if (userWithCreds.status === 'Inactive' && !userWithCreds.isPrimarySuperAdmin) {
            return res.status(403).json({
                success: false,
                message: 'Your account has been deactivated. Please contact your administrator.',
            });
        }
        const role = (await postgresAuthRepo.getRoleById(userWithCreds.roleId)) ||
            (await postgresAuthRepo.getRoleByName(userWithCreds.role)) ||
            store.getRoles()[0];
        await query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [userWithCreds.id]);
        await postgresHRRepo.initSchema();
        const rawRefreshToken = crypto.randomBytes(48).toString('hex');
        const refreshHash = hashToken(rawRefreshToken);
        const expiresAt = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
        const resolvedDeviceId = String(deviceId || `dev-${crypto.randomUUID()}`).slice(0, 200);
        const devRes = await query(`INSERT INTO mobile_devices (user_id, device_id, device_name, platform, app_version, push_token, refresh_token_hash, expires_at, last_active_at, revoked_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NULL)
       ON CONFLICT (user_id, device_id)
       DO UPDATE SET
         device_name = COALESCE(EXCLUDED.device_name, mobile_devices.device_name),
         platform = EXCLUDED.platform,
         app_version = COALESCE(EXCLUDED.app_version, mobile_devices.app_version),
         push_token = COALESCE(EXCLUDED.push_token, mobile_devices.push_token),
         refresh_token_hash = EXCLUDED.refresh_token_hash,
         expires_at = EXCLUDED.expires_at,
         last_active_at = NOW(),
         revoked_at = NULL
       RETURNING id`, [
            userWithCreds.id,
            resolvedDeviceId,
            deviceName || 'Mobile Device',
            platform || 'android',
            appVersion || '1.0.0',
            pushToken || null,
            refreshHash,
            expiresAt,
        ]);
        const sessionId = devRes.rows[0].id;
        const { passwordHash, ...safeUser } = userWithCreds;
        const accessToken = generateToken(safeUser, sessionId, '15m');
        await store.addAuditLog({
            entityType: 'Settings',
            entityId: safeUser.id,
            action: 'CREATE',
            fieldChanged: 'mobile_login',
            newValue: `${platform || 'android'}:${resolvedDeviceId}`,
            changedBy: safeUser.name,
            source: 'API',
            details: `Mobile login from ${deviceName || resolvedDeviceId}`,
        });
        res.json({
            success: true,
            accessToken,
            refreshToken: rawRefreshToken,
            sessionId,
            deviceId: resolvedDeviceId,
            user: safeUser,
            role,
            policies,
        });
    }
    catch (err) {
        console.error('[MobileAuth] Login error:', err);
        res.status(500).json({ success: false, message: 'Login failed.' });
    }
});
// POST /api/mobile/auth/refresh
mobileAuthRouter.post('/auth/refresh', async (req, res) => {
    try {
        const { refreshToken, deviceId } = req.body;
        if (!refreshToken) {
            return res.status(400).json({ success: false, message: 'Refresh token is required.' });
        }
        await postgresHRRepo.initSchema();
        const tokenHash = hashToken(String(refreshToken));
        const devRes = await query(`SELECT * FROM mobile_devices WHERE refresh_token_hash = $1`, [tokenHash]);
        if (devRes.rows.length === 0) {
            return res.status(401).json({ success: false, message: 'Invalid refresh token.' });
        }
        const device = devRes.rows[0];
        if (device.revoked_at) {
            return res.status(401).json({ success: false, message: 'Session has been revoked.' });
        }
        if (new Date(device.expires_at).getTime() < Date.now()) {
            return res.status(401).json({ success: false, message: 'Refresh token expired. Please sign in again.' });
        }
        if (deviceId && device.device_id !== String(deviceId)) {
            return res.status(401).json({ success: false, message: 'Device mismatch.' });
        }
        const user = await postgresAuthRepo.getUserById(device.user_id);
        if (!user || (user.status === 'Inactive' && !user.isPrimarySuperAdmin)) {
            return res.status(403).json({ success: false, message: 'Account is inactive or unavailable.' });
        }
        const role = (await postgresAuthRepo.getRoleById(user.roleId)) ||
            (await postgresAuthRepo.getRoleByName(user.role)) ||
            store.getRoles()[0];
        // Rotate refresh token
        const nextRefresh = crypto.randomBytes(48).toString('hex');
        const nextHash = hashToken(nextRefresh);
        const nextExpires = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
        await query(`UPDATE mobile_devices
       SET refresh_token_hash = $1, expires_at = $2, last_active_at = NOW()
       WHERE id = $3`, [nextHash, nextExpires, device.id]);
        const accessToken = generateToken(user, device.id, '15m');
        const policies = await postgresHRRepo.getPolicies();
        res.json({
            success: true,
            accessToken,
            refreshToken: nextRefresh,
            user,
            role,
            policies,
        });
    }
    catch (err) {
        console.error('[MobileAuth] Refresh error:', err);
        res.status(500).json({ success: false, message: 'Token refresh failed.' });
    }
});
// POST /api/mobile/auth/logout
mobileAuthRouter.post('/auth/logout', requireStrictAuth, async (req, res) => {
    try {
        const { deviceId } = req.body;
        if (deviceId) {
            await query('UPDATE mobile_devices SET revoked_at = NOW() WHERE user_id = $1 AND device_id = $2', [req.user.id, String(deviceId)]);
        }
        res.json({ success: true, message: 'Logged out successfully.' });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// POST /api/mobile/devices/push-token
mobileAuthRouter.post('/devices/push-token', requireStrictAuth, async (req, res) => {
    try {
        const { deviceId, pushToken } = req.body;
        if (!deviceId || !pushToken) {
            return res.status(400).json({ success: false, message: 'deviceId and pushToken are required.' });
        }
        await query(`UPDATE mobile_devices SET push_token = $1, last_active_at = NOW() WHERE user_id = $2 AND device_id = $3`, [String(pushToken), req.user.id, String(deviceId)]);
        res.json({ success: true });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// GET /api/mobile/devices (Admin sees all devices; regular user sees own devices)
mobileAuthRouter.get('/devices', requireStrictAuth, async (req, res) => {
    try {
        await postgresHRRepo.initSchema();
        const isAdmin = Boolean(req.user?.isPrimarySuperAdmin || req.user?.role === 'Super Admin');
        const result = isAdmin
            ? await query(`SELECT md.id, md.user_id, md.device_id, md.device_name, md.platform, md.app_version, md.last_active_at, md.revoked_at, md.created_at,
                  u.username, u.email, e.name as employee_name
           FROM mobile_devices md
           JOIN users u ON u.id = md.user_id
           LEFT JOIN employees e ON e.id = u.employee_id
           ORDER BY md.last_active_at DESC`)
            : await query(`SELECT id, user_id, device_id, device_name, platform, app_version, last_active_at, revoked_at, created_at
           FROM mobile_devices
           WHERE user_id = $1
           ORDER BY last_active_at DESC`, [req.user.id]);
        res.json({ success: true, devices: result.rows });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// POST /api/mobile/devices/:id/revoke
mobileAuthRouter.post('/devices/:id/revoke', requireStrictAuth, async (req, res) => {
    try {
        const isAdmin = Boolean(req.user?.isPrimarySuperAdmin || req.user?.role === 'Super Admin');
        const devRes = await query('SELECT * FROM mobile_devices WHERE id = $1', [req.params.id]);
        if (devRes.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Device session not found.' });
        }
        const dev = devRes.rows[0];
        if (!isAdmin && dev.user_id !== req.user.id) {
            return res.status(403).json({ success: false, message: 'Forbidden.' });
        }
        await query('UPDATE mobile_devices SET revoked_at = NOW() WHERE id = $1', [req.params.id]);
        res.json({ success: true, message: 'Device session revoked.' });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
