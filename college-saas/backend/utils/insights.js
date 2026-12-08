const DAY = 24 * 60 * 60 * 1000;

// Monday 00:00 UTC of the week containing `date`.
const weekStart = (date) => {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(d.getTime() - dow * DAY);
};

// Counts per week for the last `weeks` weeks (oldest first), zero-filled.
const bucketWeeks = (dates, now = new Date(), weeks = 8) => {
  const start = weekStart(new Date(now.getTime() - (weeks - 1) * 7 * DAY));
  const buckets = Array.from({ length: weeks }, (_, i) => ({ weekStart: new Date(start.getTime() + i * 7 * DAY).toISOString().slice(0, 10), count: 0 }));
  dates.forEach((d) => {
    const idx = Math.floor((weekStart(new Date(d)).getTime() - start.getTime()) / (7 * DAY));
    if (idx >= 0 && idx < weeks) buckets[idx].count += 1;
  });
  return buckets;
};

// ["2026-06", ..., "2026-11"] ending at the current month.
const lastMonths = (now = new Date(), n = 6) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (n - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });

module.exports = { weekStart, bucketWeeks, lastMonths };
