/**
 * Grade scale for mid-exam memos (the familiar 10-point A1..E scale).
 * Percentage bands, so it works for any maximum (20, 30, 50, 100 ...).
 */
const BANDS = [
  { min: 90, grade: "A1", points: 10 },
  { min: 80, grade: "A2", points: 9 },
  { min: 70, grade: "B1", points: 8 },
  { min: 60, grade: "B2", points: 7 },
  { min: 50, grade: "C1", points: 6 },
  { min: 40, grade: "C2", points: 5 },
  { min: 35, grade: "D", points: 4 },
  { min: 0, grade: "E", points: 0 }, // below 35% = fail
];

// Compare with integers/cross-multiplication so 27/30 or 63/70 never lands in the wrong band through float error.
const gradeFor = (marks, max, absent = false) => {
  if (absent) return { grade: "AB", points: 0 };
  const m = Number(marks);
  const mx = Number(max);
  if (!Number.isFinite(m) || !Number.isFinite(mx) || mx <= 0) return { grade: "E", points: 0 };
  const band = BANDS.find((b) => m * 100 + 1e-9 >= b.min * mx) || BANDS[BANDS.length - 1];
  return { grade: band.grade, points: band.points };
};

const WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const pointsFigure = (p) => (p < 10 ? `0${p}` : String(p)); // "08", "10" - as printed on the memo
const pointsWords = (p) => WORDS[p] ?? String(p);

// Average grade points over the subjects that have a result. Absent/fail count as 0.
const gpaOf = (pointsList) => {
  if (!pointsList.length) return null;
  const avg = pointsList.reduce((s, p) => s + p, 0) / pointsList.length;
  return Math.round(avg * 100) / 100;
};
const formatGpa = (g) => (g === null ? "-" : String(g)); // 9.5, 8.75, 10
const gpaWords = (g) => {
  if (g === null) return "";
  const [whole, frac] = String(g).split(".");
  const head = WORDS[Number(whole)] ?? whole;
  return frac ? `${head} Point ${frac.split("").map((d) => WORDS[Number(d)]).join(" ")}` : head;
};

const SCALE_TEXT = BANDS.map((b) => ({ grade: b.grade, from: b.min, points: b.points }));

module.exports = { BANDS, SCALE_TEXT, gradeFor, pointsFigure, pointsWords, gpaOf, formatGpa, gpaWords };
