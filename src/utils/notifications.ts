import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

export interface ReminderPreferences {
  enabled: boolean;
  hour: number;
  minute: number;
  lastNotifiedDate: string;
}

const STORAGE_REMINDERS = 'iguta_path_reminders_v1';
const DAILY_REMINDER_ID = 7001;

export const DEFAULT_REMINDERS: ReminderPreferences = {
  enabled: false,
  hour: 18,
  minute: 0,
  lastNotifiedDate: '',
};

function isNativeAndroidOrIos(): boolean {
  try {
    return typeof window !== 'undefined' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function readReminderPreferences(): ReminderPreferences {
  if (typeof window === 'undefined') return DEFAULT_REMINDERS;
  try {
    const raw = window.localStorage.getItem(STORAGE_REMINDERS);
    if (!raw) return DEFAULT_REMINDERS;
    const parsed = JSON.parse(raw) as Partial<ReminderPreferences>;
    return {
      enabled: Boolean(parsed.enabled),
      hour:
        typeof parsed.hour === 'number' && parsed.hour >= 0 && parsed.hour <= 23
          ? parsed.hour
          : 18,
      minute:
        typeof parsed.minute === 'number' && parsed.minute >= 0 && parsed.minute <= 59
          ? parsed.minute
          : 0,
      lastNotifiedDate:
        typeof parsed.lastNotifiedDate === 'string' ? parsed.lastNotifiedDate : '',
    };
  } catch {
    return DEFAULT_REMINDERS;
  }
}

export function writeReminderPreferences(prefs: ReminderPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_REMINDERS, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function getNotificationPermissionState():
  | NotificationPermission
  | 'unsupported' {
  if (isNativeAndroidOrIos()) {
    return 'default';
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function getNotificationPermissionStateAsync(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (isNativeAndroidOrIos()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'unsupported';
    }
  }
  return getNotificationPermissionState();
}

export async function requestAppNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (isNativeAndroidOrIos()) {
    try {
      const status = await LocalNotifications.requestPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'unsupported';
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function syncNativeDailyNotificationSchedule(
  prefs: ReminderPreferences,
): Promise<void> {
  if (!isNativeAndroidOrIos()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: DAILY_REMINDER_ID }] });
    if (!prefs.enabled) return;

    const status = await LocalNotifications.checkPermissions();
    if (status.display !== 'granted') return;

    await LocalNotifications.schedule({
      notifications: [
        {
          id: DAILY_REMINDER_ID,
          title: 'Time to practice Iguta!',
          body: 'Keep your Anaguta streak alive with a quick daily quiz or 5 flashcards.',
          schedule: {
            on: { hour: prefs.hour, minute: prefs.minute },
            repeats: true,
            allowWhileIdle: true,
          },
          autoCancel: true,
        },
      ],
    });
  } catch {
    // Ignore native scheduling failures gracefully
  }
}

export async function showAppNotification(
  title: string,
  body: string,
  tag = 'iguta-practice-reminder',
): Promise<boolean> {
  if (isNativeAndroidOrIos()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display !== 'granted') return false;
      await LocalNotifications.schedule({
        notifications: [
          {
            id: Math.floor(10000 + Math.random() * 80000),
            title,
            body,
            schedule: { at: new Date(Date.now() + 250) },
            autoCancel: true,
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    data: { url: '/?tab=learn' },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fall back to direct Notification constructor below
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

export async function maybeTriggerDailyReminder(params: {
  prefs: ReminderPreferences;
  todayKey: string;
  dailyDone: boolean;
  streak: number;
  now?: Date;
}): Promise<ReminderPreferences | null> {
  if (isNativeAndroidOrIos()) {
    // Native OS handles scheduled repeating daily notifications automatically
    return null;
  }

  const { prefs, todayKey, dailyDone, streak, now = new Date() } = params;
  if (!prefs.enabled || dailyDone || prefs.lastNotifiedDate === todayKey) {
    return null;
  }
  if (getNotificationPermissionState() !== 'granted') {
    return null;
  }
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const targetMinutes = prefs.hour * 60 + prefs.minute;
  if (nowMinutes < targetMinutes) {
    return null;
  }

  const body =
    streak > 0
      ? `Protect your ${streak}-day Iguta streak with a quick 2-minute daily quiz!`
      : 'Take 2 minutes today to practice Iguta words and base-12 numbers.';
  const sent = await showAppNotification('Time to practice Iguta!', body);
  if (!sent) return null;

  const updated: ReminderPreferences = {
    ...prefs,
    lastNotifiedDate: todayKey,
  };
  writeReminderPreferences(updated);
  return updated;
}
