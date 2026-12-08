import React from "react";

const paths = {
  home: "M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z",
  cap: "M2 9l10-5 10 5-10 5zM6 11v5c4 3 8 3 12 0v-5M22 9v7",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-4M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zm4-4a4 4 0 0 1 0 8",
  person: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z",
  calendar: "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm2-2v4m10-4v4M3 10h18",
  chart: "M3 3v17a1 1 0 0 0 1 1h17M8 16v-5m5 5V7m5 9V4",
  book: "M12 6C8 3 5 3 2 4v15c4-1 7-1 10 1 3-2 6-2 10-1V4c-3-1-6-1-10 2v14",
  wallet: "M3 6h18v13H3zM3 10h18M6 15h4",
  history: "M3 12a9 9 0 1 1 2 6m-2-6V5m0 7h6m3-5v5l3 2",
  file: "M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6",
  bell: "M18 8a6 6 0 1 0-12 0c0 6-3 7-3 9h18c0-2-3-3-3-9m-8 12a2 2 0 0 0 4 0",
  exit: "M10 3H5v18h5m-1-9h12m-4-4 4 4-4 4",
  next: "m9 5 7 7-7 7",
  more: "M4 12h1m6 0h2m6 0h1",
  print: "M6 8V3h12v5M6 17H3V9h18v8h-3m-12-3h12v7H6zm12-3h1",
  plus: "M12 4v16M4 12h16",
  upload: "M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4",
};

export default function WorkspaceIcon({ name, size = 20 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] || paths.file} /></svg>;
}

export function navigationIcon(label) {
  if (/dashboard|overview/i.test(label)) return "home";
  if (/timetable|attendance|calendar|schedule/i.test(label)) return "calendar";
  if (/profile/i.test(label)) return "person";
  if (/student|faculty|staff|employee|parent/i.test(label)) return "users";
  if (/fee|receipts|payroll|finance/i.test(label)) return "wallet";
  if (/history|promotion/i.test(label)) return "history";
  if (/result|insight|reports|performance/i.test(label)) return "chart";
  if (/notice|announcement/i.test(label)) return "bell";
  if (/library|subject|classes/i.test(label)) return "book";
  return "file";
}
