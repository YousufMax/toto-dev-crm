import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

const BREAK_REMINDER_TAG = 'toto-break-reminder';

export async function initNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      status = requested.status;
    }
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('toto-hr', {
        name: 'TOTO HR & Attendance',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#8b7dff',
      });
    }
    return status === 'granted';
  } catch {
    return false;
  }
}

export async function getExpoPushTokenSafe(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    const granted = await initNotificationPermissions();
    if (!granted) return null;
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const tokenRes = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    return tokenRes.data ?? null;
  } catch {
    return null;
  }
}

export async function scheduleBreakReminders(
  breakName: string,
  maxMinutes: number
): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await cancelBreakReminders();
    const granted = await initNotificationPermissions();
    if (!granted || maxMinutes <= 0) return;

    const warnAtMinutes = Math.max(1, maxMinutes - 2);
    if (maxMinutes > 3) {
      await Notifications.scheduleNotificationAsync({
        identifier: `${BREAK_REMINDER_TAG}-warn`,
        content: {
          title: 'Break Ending Soon',
          body: `Your ${breakName} ends in 2 minutes. Please prepare to resume work.`,
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: warnAtMinutes * 60,
        },
      });
    }

    await Notifications.scheduleNotificationAsync({
      identifier: `${BREAK_REMINDER_TAG}-due`,
      content: {
        title: 'Break Limit Reached',
        body: `Your ${maxMinutes}-minute ${breakName} limit has been reached. Tap to end your break.`,
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: maxMinutes * 60,
      },
    });
  } catch {
    // Notifications are best-effort
  }
}

export async function cancelBreakReminders(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.cancelScheduledNotificationAsync(`${BREAK_REMINDER_TAG}-warn`);
    await Notifications.cancelScheduledNotificationAsync(`${BREAK_REMINDER_TAG}-due`);
  } catch {
    // ignore
  }
}
