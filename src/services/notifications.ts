import { apisNotification } from "../utils/api.customize";

export async function getNotifications(page: number = 1, pageSize: number = 20) {
  const res = await apisNotification.get("/notifications", {
    params: { page, pageSize },
  });
  return res;
}

export async function getUnreadNotificationCount() {
  const res = await apisNotification.get("/notifications/unread-count");
  return res;
}

export async function markNotificationAsRead(notificationId: string) {
  const res = await apisNotification.patch(`/notifications/${notificationId}/read`);
  return res;
}

export async function markAllNotificationsAsRead() {
  const res = await apisNotification.patch("/notifications/read-all");
  return res;
}

export async function getNotificationSettings() {
  const res = await apisNotification.get("/notifications/settings");
  return res;
}

export async function updateNotificationSettings(settings: {
  dailyReminderTime?: string | null;
  enableStreak: boolean;
  enableGoalProgress: boolean;
  enableAchievement: boolean;
  enableInactivity: boolean;
}) {
  const res = await apisNotification.put("/notifications/settings", settings);
  return res;
}

export function formatNotificationMessage(notification: {
  title?: string;
  message?: string;
  data?: string;
}): string {
  const msg = notification.message ?? "";
  let parsedData: Record<string, unknown> | null = null;
  if (notification.data) {
    try {
      const parsed = JSON.parse(notification.data);
      if (parsed && typeof parsed === "object") {
        parsedData = parsed as Record<string, unknown>;
      }
    } catch {
      // ignore non-JSON data payloads
    }
  }

  const skillStr = String(parsedData?.skill ?? "").toLowerCase();
  const isPronunciation =
    skillStr.includes("pronunciation") ||
    /pronunciation|read[-\s]?aloud/i.test(`${notification.title ?? ""} ${msg}`);

  if (!isPronunciation) return msg;

  // Normalize legacy stored "(Score: 0.9)" / "Score: 1.0" ratios to percentages.
  const withPctScore = msg.replace(
    /(\bScore:\s*)(0(?:\.\d+)?|1(?:\.0+)?)(?!\s*%)/i,
    (_, prefix: string, n: string) => `${prefix}${Math.round(Number(n) * 100)}%`
  );
  if (withPctScore !== msg) return withPctScore;

  const rawScore = Number(parsedData?.score);
  if (Number.isFinite(rawScore) && rawScore >= 0 && rawScore <= 1) {
    const pct = `${Math.round(rawScore * 100)}%`;
    if (/with\s+\d+(?:\.\d+)?\s+correct answers?/i.test(msg)) {
      return msg.replace(/with\s+\d+(?:\.\d+)?\s+correct answers?/i, `with ${pct} accuracy`);
    }
    if (/(?:band\s+)?(?:0(?:\.\d+)?|1(?:\.0+)?)(?!\s*%)/i.test(msg)) {
      return msg.replace(/(?:band\s+)?(?:0(?:\.\d+)?|1(?:\.0+)?)(?!\s*%)/i, pct);
    }
    return msg;
  }

  return msg.replace(
    /with\s+(0(?:\.\d+)?|1(?:\.0+)?)\s+correct answers?/i,
    (_, n: string) => `with ${Math.round(Number(n) * 100)}% accuracy`
  );
}
