import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, CheckCircle2, Send, X } from 'lucide-react';
import {
  getNotificationPermissionState,
  getNotificationPermissionStateAsync,
  requestAppNotificationPermission,
  showAppNotification,
  type ReminderPreferences,
} from '../utils/notifications';

interface NotificationsModalProps {
  open: boolean;
  onClose: () => void;
  prefs: ReminderPreferences;
  onSavePrefs: (next: ReminderPreferences) => void;
}

const PRESET_TIMES = [
  { label: 'Morning (8:00 AM)', hour: 8, minute: 0 },
  { label: 'Midday (12:00 PM)', hour: 12, minute: 0 },
  { label: 'Evening (6:00 PM)', hour: 18, minute: 0 },
  { label: 'Night (8:00 PM)', hour: 20, minute: 0 },
];

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  open,
  onClose,
  prefs,
  onSavePrefs,
}) => {
  const [permission, setPermission] = useState(() => getNotificationPermissionState());
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    void getNotificationPermissionStateAsync().then((p) => setPermission(p));
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const timeString = `${String(prefs.hour).padStart(2, '0')}:${String(prefs.minute).padStart(2, '0')}`;

  const handleToggleEnabled = async () => {
    setStatusMsg(null);
    if (!prefs.enabled) {
      const nextPerm = await requestAppNotificationPermission();
      setPermission(nextPerm);
      if (nextPerm === 'unsupported') {
        setStatusMsg('Notifications are not supported by this browser or device.');
        return;
      }
      if (nextPerm !== 'granted') {
        setStatusMsg('Please allow notifications in your browser or Android app settings.');
        return;
      }
      onSavePrefs({ ...prefs, enabled: true });
      await showAppNotification(
        'Iguta Path Reminders Active',
        `Daily study reminders set for ${timeString}.`,
      );
      setStatusMsg('Daily practice reminders enabled!');
    } else {
      onSavePrefs({ ...prefs, enabled: false });
      setStatusMsg('Daily reminders paused.');
    }
  };

  const handleTimeChange = (value: string) => {
    const [hStr, mStr] = value.split(':');
    const hour = Number(hStr);
    const minute = Number(mStr);
    if (!Number.isNaN(hour) && !Number.isNaN(minute)) {
      onSavePrefs({ ...prefs, hour, minute });
    }
  };

  const handleTest = async () => {
    setStatusMsg(null);
    let currentPerm = await getNotificationPermissionStateAsync();
    if (currentPerm === 'default') {
      currentPerm = await requestAppNotificationPermission();
      setPermission(currentPerm);
    }
    if (currentPerm !== 'granted') {
      setStatusMsg(
        currentPerm === 'unsupported'
          ? 'Notifications are unavailable in this environment.'
          : 'Permission is required before sending a test notification.',
      );
      return;
    }
    const ok = await showAppNotification(
      'Iguta Path — Practice Reminder',
      'Ká wá! Practice 5 Iguta words or base-12 numbers today to protect your streak.',
      'iguta-test-notification',
    );
    setStatusMsg(
      ok
        ? 'Test notification sent!'
        : 'Notification could not be displayed by this device.',
    );
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notifications-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white border border-[#D9E2DB] p-6 shadow-xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EBF5EE] text-[#15803D] flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="notifications-modal-title"
                className="font-display text-lg font-extrabold text-[#142119]"
              >
                Practice Notifications
              </h2>
              <p className="text-xs text-[#4F6356]">
                Daily streak reminders inside your standalone app
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications dialog"
            className="p-1.5 rounded-lg text-[#4F6356] hover:bg-[#F6F8F6] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-[#F6F8F6] border border-[#E5ECE6] p-4 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-bold text-[#142119]">
              Daily Study Reminder
            </div>
            <div className="text-xs text-[#4F6356] mt-0.5">
              Status:{' '}
              <strong className="text-[#142119]">
                {prefs.enabled && permission === 'granted'
                  ? `Active at ${timeString}`
                  : permission === 'denied'
                    ? 'Blocked in browser settings'
                    : 'Off'}
              </strong>
            </div>
          </div>
          <button
            type="button"
            onClick={handleToggleEnabled}
            className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              prefs.enabled && permission === 'granted'
                ? 'bg-[#EBF5EE] border border-[#15803D]/30 text-[#14532D]'
                : 'bg-[#15803D] border-b-2 border-[#14532D] text-white hover:bg-[#166534]'
            }`}
          >
            {prefs.enabled && permission === 'granted' ? 'Turn Off' : 'Enable'}
          </button>
        </div>

        <div>
          <label
            htmlFor="reminder-time-input"
            className="block text-xs font-semibold text-[#142119] mb-2"
          >
            Preferred Reminder Time
          </label>
          <input
            id="reminder-time-input"
            type="time"
            value={timeString}
            onChange={(e) => handleTimeChange(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F8F6] border border-[#D9E2DB] text-sm font-mono text-[#142119] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
          />
          <div className="flex flex-wrap gap-1.5 mt-2.5">
            {PRESET_TIMES.map((preset) => {
              const active = prefs.hour === preset.hour && prefs.minute === preset.minute;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    onSavePrefs({ ...prefs, hour: preset.hour, minute: preset.minute })
                  }
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#15803D] text-white'
                      : 'bg-[#F6F8F6] border border-[#D9E2DB] text-[#142119] hover:bg-[#EBF5EE]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {statusMsg && (
          <div className="rounded-xl bg-[#EBF5EE] border border-[#15803D]/30 px-3.5 py-2.5 text-xs font-medium text-[#14532D] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleTest}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-white border border-[#D9E2DB] border-b-2 py-2.5 px-3 text-xs font-semibold text-[#142119] hover:bg-[#F6F8F6] cursor-pointer"
          >
            <Send className="w-3.5 h-3.5 text-[#15803D]" />
            Send Test Notification
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
