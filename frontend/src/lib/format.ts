export function formatNextDue(iso: string | null | undefined): string {
  if (!iso) return "not scheduled";
  const date = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTarget = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  );
  const diffDays = Math.round(
    (startOfTarget.getTime() - startOfToday.getTime()) / 86_400_000
  );
  if (diffDays <= 0) return "today";
  if (diffDays === 1) return "tomorrow";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function formatScheduleNote(
  passed: boolean,
  nextReviewAt: string,
  intervalDays: number
): string {
  if (!passed) return "Back tomorrow";
  if (intervalDays <= 0) return "Next review: soon";
  if (intervalDays === 1) return "Next review: tomorrow";
  return `Next review: in ${intervalDays} day${intervalDays === 1 ? "" : "s"}`;
}
