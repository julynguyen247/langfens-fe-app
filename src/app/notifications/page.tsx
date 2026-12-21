"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  getNotifications,
  getNotificationSettings,
  updateNotificationSettings,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  formatNotificationMessage,
} from "@/services/notifications";

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  message: string;
  data?: string;
  isRead: boolean;
  createdAt: string;
};

type NotificationSettings = {
  dailyReminderTime?: string | null;
  enableStreak: boolean;
  enableGoalProgress: boolean;
  enableAchievement: boolean;
  enableInactivity: boolean;
};

const SETTINGS_CONFIG = [
  {
    key: "enableAchievement" as const,
    label: "Achievement Unlocked",
    description: "Get notified when you earn a new badge.",
    badgeColor: "bg-[var(--skill-writing-light)] text-[var(--skill-writing)] border-[var(--skill-writing-border)]",
  },
  {
    key: "enableStreak" as const,
    label: "Streak Reminders",
    description: "Don't lose your learning streak.",
    badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
  },
  {
    key: "enableGoalProgress" as const,
    label: "Study Progress",
    description: "Weekly reports on your performance.",
    badgeColor: "bg-[var(--skill-listening-light)] text-[var(--skill-listening)] border-[var(--skill-listening-border)]",
  },
  {
    key: "enableInactivity" as const,
    label: "Inactivity Alerts",
    description: "Gentle reminders when you've been away.",
    badgeColor: "bg-[var(--background)] text-[var(--text-body)] border-[var(--border)]",
  },
];

type SettingKey = (typeof SETTINGS_CONFIG)[number]["key"];

const NOTIFICATION_TYPE_STYLES: Record<string, string> = {
  ACHIEVEMENT: "bg-[var(--skill-writing-light)] text-[var(--skill-writing)] border-[var(--skill-writing-border)]",
  STREAK: "bg-blue-50 text-blue-700 border-blue-200",
  GOAL_PROGRESS: "bg-[var(--skill-listening-light)] text-[var(--skill-listening)] border-[var(--skill-listening-border)]",
  STUDY_REMINDER: "bg-[var(--skill-reading-light)] text-[var(--skill-reading)] border-[var(--skill-reading-border)]",
  INACTIVITY: "bg-[var(--background)] text-[var(--text-body)] border-[var(--border)]",
  LEVEL_UP: "bg-[var(--skill-speaking-light)] text-[var(--skill-speaking)] border-[var(--skill-speaking-border)]",
  TEST_COMPLETED: "bg-[#F0FDF4] text-[#15803D] border-[#86EFAC]",
  WELCOME: "bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD]",
  default: "bg-[var(--primary-light)] text-[var(--primary)] border-[var(--skill-reading-border)]",
};

const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  ACHIEVEMENT: "Achievement",
  STREAK: "Streak",
  GOAL_PROGRESS: "Goal Progress",
  STUDY_REMINDER: "Study Reminder",
  INACTIVITY: "Inactivity",
  LEVEL_UP: "Level Up",
  TEST_COMPLETED: "Test Completed",
  WELCOME: "Welcome",
};

function formatNotificationType(rawType: string): string {
  const key = rawType.toUpperCase().trim();
  if (NOTIFICATION_TYPE_LABELS[key]) return NOTIFICATION_TYPE_LABELS[key];
  return rawType
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

export default function NotificationsPage() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "settings" ? "settings" : "all";
  const [tab, setTab] = useState<"all" | "settings">(initialTab);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loadingNotifications, setLoadingNotifications] = useState(true);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [settingsError, setSettingsError] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const mountedRef = useRef(false);
  const loadVersion = useRef(0);
  const currentSettings = useRef<NotificationSettings | null>(null);
  const savedSettings = useRef<NotificationSettings | null>(null);
  const versions = useRef<Partial<Record<SettingKey, number>>>({});
  const pendingCount = useRef(0);
  const hadSaveFailure = useRef(false);
  const writeQueue = useRef(Promise.resolve());
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadSettings = useCallback(async () => {
    const version = ++loadVersion.current;
    setLoadingSettings(true);
    setSettingsError(false);
    const isCurrent = () => mountedRef.current && version === loadVersion.current;
    try {
      const response = await getNotificationSettings();
      const data = response.data?.data ?? response.data;
      if (response.data?.isSuccess === false || !data ||
          SETTINGS_CONFIG.some(({ key }) => typeof data[key] !== "boolean")) {
        throw new Error("Invalid notification settings");
      }
      if (!isCurrent()) return;
      const next = {
        dailyReminderTime: data.dailyReminderTime ?? null,
        enableStreak: data.enableStreak,
        enableGoalProgress: data.enableGoalProgress,
        enableAchievement: data.enableAchievement,
        enableInactivity: data.enableInactivity,
      };
      savedSettings.current = next;
      currentSettings.current = next;
      setSettings(next);
    } catch {
      if (isCurrent()) setSettingsError(true);
    } finally {
      if (isCurrent()) setLoadingSettings(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    getNotifications(1, 50)
      .then((notifRes) => {
        if (cancelled) return;
        const notifData = (notifRes as any)?.data?.data ?? (notifRes as any)?.data;
        if (notifData?.items) setNotifications(notifData.items);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingNotifications(false);
      });

    void loadSettings();
    return () => {
      cancelled = true;
      mountedRef.current = false;
      ++loadVersion.current;
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [loadSettings]);

  const loading = tab === "all" ? loadingNotifications : loadingSettings;

  const handleToggle = (key: SettingKey) => {
    const current = currentSettings.current;
    if (!current || !savedSettings.current) return;
    const value = !current[key];
    const version = (versions.current[key] ?? 0) + 1;
    versions.current[key] = version;
    const next = { ...current, [key]: value };
    currentSettings.current = next;
    setSettings(next);
    if (pendingCount.current++ === 0) {
      hadSaveFailure.current = false;
      if (toastTimer.current) clearTimeout(toastTimer.current);
      setToast(null);
    }

    // The endpoint replaces every setting. Apply only this user's intent
    // over the last acknowledged snapshot, and never overlap two writes.
    writeQueue.current = writeQueue.current.then(async () => {
      try {
        const confirmed = savedSettings.current!;
        const payload = { ...confirmed, [key]: value };
        if (payload[key] !== confirmed[key]) {
          const response = await updateNotificationSettings(payload);
          if (response.data?.isSuccess === false) throw new Error("Settings update failed");
          savedSettings.current = payload;
        }
      } catch {
        hadSaveFailure.current = true;
        if (versions.current[key] === version && currentSettings.current && savedSettings.current) {
          const restored = { ...currentSettings.current, [key]: savedSettings.current[key] };
          currentSettings.current = restored;
          if (mountedRef.current) setSettings(restored);
        }
      } finally {
        if (--pendingCount.current === 0 && mountedRef.current) {
          setToast(hadSaveFailure.current ? "Some settings could not be saved" : "Settings saved");
          toastTimer.current = setTimeout(() => setToast(null), 2500);
        }
      }
    });
  };

  async function handleMarkAsRead(id: string) {
    try {
      await markNotificationAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
    } catch (e) {
      console.error("Failed to mark as read:", e);
    }
  }

  async function handleMarkAllAsRead() {
    try {
      await markAllNotificationsAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (e) {
      console.error("Failed to mark all as read:", e);
    }
  }

  function formatTime(dateStr: string) {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--background)]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
          <div className="animate-pulse space-y-6">
            <div className="h-10 w-48 bg-[#E2E8F0] rounded-full" />
            <div className="h-4 w-64 bg-[#F1F5F9] rounded-full" />
            <div className="h-10 bg-[#E2E8F0] rounded-full w-64" />
            <div className="duo-card p-6 space-y-4">
              <div className="h-16 bg-[#F1F5F9] rounded-[14px]" />
              <div className="h-16 bg-[#F1F5F9] rounded-[14px]" />
              <div className="h-16 bg-[#F1F5F9] rounded-[14px]" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--background)]">
      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 bg-[#2563EB] text-white text-sm font-bold rounded-full border-2 border-[#1D4ED8] shadow-[0_3px_0_#1D4ED8]"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] mb-1.5">
            Notifications
          </h1>
          <p className="text-sm text-[#64748B]">
            Customize your learning updates.
          </p>
        </motion.div>

        {/* Tabs */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="flex flex-wrap gap-2.5 mb-8"
        >
          <button
            type="button"
            onClick={() => setTab("all")}
            className={`inline-flex items-center h-10 px-5 text-sm font-bold rounded-full border-2 transition-all cursor-pointer ${
              tab === "all"
                ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_3px_0_#38BDF8] active:translate-y-[2px] active:shadow-[0_1px_0_#38BDF8]"
                : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] hover:border-[#7DD3FC] hover:bg-[#F8FAFC] active:translate-y-[2px] active:shadow-[0_1px_0_#CBD5E1]"
            }`}
          >
            All Notifications
            {unreadCount > 0 && tab !== "all" && (
              <span className="ml-2 inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-[#FF4B4B] text-white text-xs font-bold leading-none pt-[1px] tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab("settings")}
            className={`inline-flex items-center h-10 px-5 text-sm font-bold rounded-full border-2 transition-all cursor-pointer ${
              tab === "settings"
                ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_3px_0_#38BDF8] active:translate-y-[2px] active:shadow-[0_1px_0_#38BDF8]"
                : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] hover:border-[#7DD3FC] hover:bg-[#F8FAFC] active:translate-y-[2px] active:shadow-[0_1px_0_#CBD5E1]"
            }`}
          >
            Settings
          </button>
        </motion.div>

        {/* Tab Content */}
        <AnimatePresence mode="wait">
          {tab === "all" ? (
            <motion.div
              key="notifications"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="space-y-4"
            >
              {/* Mark All Read Button */}
              {unreadCount > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleMarkAllAsRead}
                    className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer"
                  >
                    Mark all as read
                  </button>
                </div>
              )}

              {/* Notification List */}
              {notifications.length === 0 ? (
                <div className="duo-card p-16 text-center">
                  <div className="w-16 h-16 mx-auto mb-4 bg-[#EFF6FF] border-2 border-[#93C5FD] shadow-[0_3px_0_#BFDBFE] rounded-full inline-flex items-center justify-center">
                    <span className="text-2xl font-bold text-[#2563EB] leading-none pt-[1px] tabular-nums">
                      0
                    </span>
                  </div>
                  <p className="font-bold text-[#0F172A]">No notifications yet</p>
                  <p className="text-[#64748B] text-sm mt-1">We will let you know when something happens.</p>
                </div>
              ) : (
                <div className="duo-card overflow-hidden divide-y-2 divide-[#F1F5F9]">
                  {notifications.map((notification, index) => {
                    const typeKey = notification.type.toUpperCase().trim();
                    const badgeStyle = NOTIFICATION_TYPE_STYLES[typeKey] || NOTIFICATION_TYPE_STYLES.default;

                    return (
                      <motion.div
                        key={notification.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.02 }}
                        className={`p-5 flex gap-4 cursor-pointer transition-colors ${
                          !notification.isRead
                            ? "bg-[#EFF6FF] hover:bg-[#DBEAFE]/60"
                            : "hover:bg-[#F8FAFC]"
                        }`}
                        onClick={() => !notification.isRead && handleMarkAsRead(notification.id)}
                      >
                        <div className={`px-3 py-1 h-fit text-xs font-bold rounded-full border-2 shrink-0 ${badgeStyle}`}>
                          {formatNotificationType(notification.type)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <p className={`text-sm ${!notification.isRead ? "font-bold text-[#0F172A]" : "font-medium text-[#334155]"}`}>
                              {notification.title}
                            </p>
                            {!notification.isRead && (
                              <span className="w-3 h-3 bg-[#1CB0F6] rounded-full shrink-0 mt-1" />
                            )}
                          </div>
                          <p className="text-sm text-[#64748B] mt-0.5 line-clamp-2">
                            {formatNotificationMessage(notification)}
                          </p>
                          <p className="text-xs font-semibold tabular-nums text-[#64748B] mt-2">
                            {formatTime(notification.createdAt)}
                          </p>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="settings"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
            >
              {settingsError || !settings ? (
                <div className="duo-card p-6">
                  <p role="alert" className="text-sm font-bold text-[#0F172A]">
                    Could not load notification settings.
                  </p>
                  <button type="button" className="duo-btn-primary mt-4" onClick={() => void loadSettings()}>
                    Retry settings
                  </button>
                </div>
              ) : (
                <>
                  {/* Settings Card */}
                  <div className="duo-card overflow-hidden divide-y-2 divide-[#F1F5F9]">
                    {SETTINGS_CONFIG.map((setting) => (
                      <div
                        key={setting.key}
                        className="p-5 flex items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <span className={`px-3 py-1 text-xs font-bold rounded-full border-2 shrink-0 ${setting.badgeColor}`}>
                            {setting.label.split(" ")[0]}
                          </span>
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-[#0F172A]">
                              {setting.label}
                            </h3>
                            <p className="text-xs text-[#64748B] mt-0.5">{setting.description}</p>
                          </div>
                        </div>
                        {/* Toggle Switch */}
                        <button
                          type="button"
                          role="switch"
                          aria-checked={Boolean(settings[setting.key])}
                          aria-label={setting.label}
                          onClick={() => handleToggle(setting.key)}
                          className={`relative w-12 h-7 rounded-full transition-colors border-2 shrink-0 cursor-pointer ${
                            settings[setting.key]
                              ? "bg-[#58CC02] border-[#46A302]"
                              : "bg-[#E2E8F0] border-[#CBD5E1]"
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                              settings[setting.key] ? "translate-x-5" : ""
                            }`}
                          />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Footer Note */}
                  <p className="text-center text-xs font-semibold text-[#64748B] mt-6">
                    Changes are saved automatically.
                  </p>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
