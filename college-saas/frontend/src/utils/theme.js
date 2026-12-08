// Light / dark theme. A saved choice wins; otherwise follow the device setting. Applied as data-theme on <html>
// (index.html applies it before first paint so there is no flash).
const KEY = "cp_theme";

export const getTheme = () => {
  const saved = localStorage.getItem(KEY);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};

export const setTheme = (theme) => {
  localStorage.setItem(KEY, theme);
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", theme === "dark" ? "dark" : "light");
};

export const applySavedTheme = () => { document.documentElement.dataset.theme = getTheme(); };
