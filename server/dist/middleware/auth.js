import jwt from 'jsonwebtoken';
import { postgresAuthRepo } from '../db/authRepo.js';
import { store } from '../db/store.js';
const JWT_SECRET = process.env.JWT_SECRET || 'toto-crm-super-secure-jwt-secret-key-2026';
export function generateToken(user, sessionId, expiresIn = '30d') {
    return jwt.sign({
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        roleId: user.roleId,
        isPrimarySuperAdmin: Boolean(user.isPrimarySuperAdmin),
        ...(sessionId ? { sid: sessionId } : {}),
    }, JWT_SECRET, { expiresIn: expiresIn });
}
/**
 * Strict Bearer JWT middleware for Mobile & HR endpoints.
 * Never falls back to Primary Super Admin.
 */
export async function requireStrictAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ success: false, message: 'Authentication token required.' });
    }
    const token = authHeader.slice(7).trim();
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        const user = await postgresAuthRepo.getUserById(decoded.id);
        if (!user) {
            return res.status(401).json({ success: false, message: 'Invalid user session.' });
        }
        if (user.status === 'Inactive' && !user.isPrimarySuperAdmin) {
            return res.status(403).json({
                success: false,
                message: 'Your account has been deactivated. Please contact your administrator.',
            });
        }
        // Check if mobile session was remotely revoked
        if (decoded.sid) {
            const { query } = await import('../db/postgres.js');
            const devRes = await query('SELECT revoked_at FROM mobile_devices WHERE id = $1 AND user_id = $2', [decoded.sid, user.id]);
            if (devRes.rows.length > 0 && devRes.rows[0].revoked_at) {
                return res.status(401).json({
                    success: false,
                    message: 'This device session has been revoked. Please sign in again.',
                });
            }
        }
        req.user = user;
        const role = (await postgresAuthRepo.getRoleById(user.roleId)) ||
            (await postgresAuthRepo.getRoleByName(user.role)) ||
            store.getRoles().find((r) => r.id === user.roleId || r.name === user.role);
        req.role = role || store.getRoles()[0];
        next();
    }
    catch (err) {
        return res.status(401).json({
            success: false,
            message: err?.name === 'TokenExpiredError' ? 'Session expired.' : 'Invalid authentication token.',
        });
    }
}
// Extract authenticated user & role from token or headers via PostgreSQL
export async function authenticate(req, res, next) {
    // Always allow unauthenticated auth routes and public document verification routes
    if (req.path.startsWith('/api/auth') ||
        req.path.startsWith('/auth') ||
        req.path.startsWith('/api/verify') ||
        req.path.startsWith('/api/mobile/auth')) {
        return next();
    }
    try {
        let userId;
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            const token = authHeader.slice(7).trim();
            try {
                const decoded = jwt.verify(token, JWT_SECRET);
                userId = decoded.id;
            }
            catch (err) {
                // Token invalid or expired
            }
        }
        // Fallback for dev convenience / switching headers
        if (!userId) {
            const headerUserId = req.headers['x-user-id'];
            const headerUserName = req.headers['x-user-name'];
            if (headerUserId) {
                userId = headerUserId;
            }
            else if (headerUserName) {
                try {
                    const found = await postgresAuthRepo.getUserByEmailOrUsername(headerUserName);
                    if (found)
                        userId = found.id;
                }
                catch (e) {
                    // Fall back to local store
                }
                if (!userId) {
                    const local = store.getUsersWithCredentials().find(u => u.username?.toLowerCase() === headerUserName.toLowerCase() ||
                        u.email?.toLowerCase() === headerUserName.toLowerCase() ||
                        u.name?.toLowerCase() === headerUserName.toLowerCase());
                    if (local)
                        userId = local.id;
                }
            }
        }
        let user;
        let role;
        if (userId) {
            try {
                user = await postgresAuthRepo.getUserById(userId);
            }
            catch (e) {
                user = store.getUserById(userId);
            }
        }
        // Default to Primary Super Admin if running without auth in dev/public
        if (!user) {
            try {
                const allUsers = await postgresAuthRepo.getUsers();
                user = allUsers.find(u => u.isPrimarySuperAdmin) || allUsers[0];
            }
            catch (e) {
                const allUsers = store.getUsers();
                user = allUsers.find(u => u.isPrimarySuperAdmin) || allUsers[0];
            }
        }
        if (user) {
            if (user.status === 'Inactive' && !user.isPrimarySuperAdmin) {
                return res.status(403).json({
                    success: false,
                    message: 'Your account has been deactivated. Please contact your system administrator.'
                });
            }
            req.user = user;
            try {
                role = await postgresAuthRepo.getRoleById(user.roleId) ||
                    await postgresAuthRepo.getRoleByName(user.role);
            }
            catch (e) {
                role = store.getRoles().find(r => r.id === user?.roleId || r.name === user?.role);
            }
            req.role = role || store.getRoles()[0];
        }
        next();
    }
    catch (err) {
        console.error('[AuthMiddlewareError]', err);
        next();
    }
}
// Strict authentication enforcement
export function requireAuth(req, res, next) {
    if (!req.user) {
        return res.status(401).json({ success: false, message: 'Authentication required. Please log in.' });
    }
    next();
}
// Module and Action-level RBAC enforcement
export function requirePermission(moduleId, action) {
    return (req, res, next) => {
        const user = req.user;
        const role = req.role;
        if (!user) {
            return res.status(401).json({ success: false, message: 'Authentication required.' });
        }
        // Super Admin / Primary Super Admin bypasses all restrictions
        if (user.isPrimarySuperAdmin || role?.name === 'Super Admin' || role?.id === 'role-super-admin') {
            return next();
        }
        if (!role) {
            return res.status(403).json({ success: false, message: 'No role assigned to user.' });
        }
        const modulePerms = role.permissions?.[moduleId];
        if (!modulePerms || !modulePerms[action]) {
            return res.status(403).json({
                success: false,
                message: `Forbidden: You do not have permission to ${action} in ${moduleId}.`
            });
        }
        next();
    };
}
// Super Admin only enforcement
export function requireSuperAdmin(req, res, next) {
    const user = req.user;
    const role = req.role;
    if (!user) {
        return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    if (user.isPrimarySuperAdmin || role?.name === 'Super Admin' || role?.id === 'role-super-admin') {
        return next();
    }
    return res.status(403).json({
        success: false,
        message: 'Access denied: Requires Super Admin privileges.'
    });
}
