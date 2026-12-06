import type { PracticeSession } from "./types";
export const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export function practiceStats(sessions: PracticeSession[], now = new Date()) {
  const days = new Set(sessions.map((s) => dayKey(new Date(s.createdAt))));
  const today = dayKey(now);
  let streak = 0;
  const cursor = new Date(now);
  if (!days.has(today)) cursor.setDate(cursor.getDate() - 1);
  while (days.has(dayKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  monday.setHours(0, 0, 0, 0);
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + i);
    return {
      date,
      count: sessions.filter(
        (s) => dayKey(new Date(s.createdAt)) === dayKey(date),
      ).length,
    };
  });
  const scored = sessions.filter(
    (s) => s.assessment && !s.assessment.retryRecommended,
  );
  return {
    todayCount: sessions.filter((s) => dayKey(new Date(s.createdAt)) === today)
      .length,
    days: days.size,
    streak,
    week,
    minutes: Math.round(sessions.reduce((n, s) => n + s.duration, 0) / 60),
    average: scored.length
      ? Math.round(
          scored.reduce((n, s) => n + s.assessment!.pronunciation, 0) /
            scored.length,
        )
      : null,
  };
}
