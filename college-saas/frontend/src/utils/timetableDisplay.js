export const timetableDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function formatClassTime(time) {
  if (!time) return "";
  const [hour, minute] = time.split(":");
  return `${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? "AM" : "PM"}`;
}

export function periodTime(slots) {
  const times = new Set(slots.map(({ startTime, endTime }) => `${formatClassTime(startTime)} – ${formatClassTime(endTime)}`));
  return times.size === 1 ? [...times][0] : "";
}

export function subjectTone(subject) {
  const key = subject?.subjectCode || subject?.subjectName || "";
  let hash = 0;
  for (const character of key) hash = (hash * 31 + character.charCodeAt(0)) % 7;
  return ["mint", "lilac", "sand", "rose", "lilac", "mint", "sand"][hash];
}
