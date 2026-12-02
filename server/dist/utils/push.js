import { query } from '../db/postgres.js';
function isCategoryEnabled(prefs, category) {
    if (!prefs)
        return true;
    if (prefs.push_enabled === false)
        return false;
    const cat = category.toLowerCase();
    if (cat.includes('break') && prefs.break_reminders === false)
        return false;
    if (cat.includes('attendance') && prefs.attendance_alerts === false)
        return false;
    if (cat.includes('leave') && prefs.leave_updates === false)
        return false;
    if (cat.includes('task') && prefs.task_updates === false)
        return false;
    return true;
}
/**
 * Dispatches an Expo push notification to all active, non-revoked devices
 * for the target user, respecting their notification preferences.
 * Best-effort: failures are logged but never thrown to callers.
 */
export async function sendExpoPushForUser(payload) {
    try {
        const prefRes = await query('SELECT * FROM notification_preferences WHERE user_id = $1', [
            payload.userId,
        ]);
        if (!isCategoryEnabled(prefRes.rows[0], payload.category)) {
            return;
        }
        const devRes = await query(`SELECT push_token FROM mobile_devices
       WHERE user_id = $1 AND revoked_at IS NULL AND push_token IS NOT NULL AND push_token <> ''`, [payload.userId]);
        const tokens = devRes.rows
            .map((r) => String(r.push_token || '').trim())
            .filter((t) => t.startsWith('ExponentPushToken[') || t.startsWith('ExpoPushToken['));
        if (tokens.length === 0)
            return;
        const messages = tokens.map((to) => ({
            to,
            sound: 'default',
            title: payload.title,
            body: payload.body,
            data: {
                category: payload.category,
                deepLink: payload.deepLink || null,
            },
        }));
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
            await fetch('https://exp.host/--/api/v2/push/send', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Accept-encoding': 'gzip, deflate',
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(messages),
                signal: controller.signal,
            });
        }
        finally {
            clearTimeout(timer);
        }
    }
    catch (err) {
        console.warn('[Push] Expo push dispatch skipped/failed:', err?.message || err);
    }
}
