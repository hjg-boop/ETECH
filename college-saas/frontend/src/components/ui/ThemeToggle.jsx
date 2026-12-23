import React, { useState } from "react";
import { getTheme, setTheme } from "../../utils/theme";

const ThemeToggle = () => {
  const [theme, set] = useState(getTheme());
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button type="button" className="btn btn-ghost btn-sm" aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`}
      onClick={() => { setTheme(next); set(next); }} style={{ fontSize: 17, lineHeight: 1 }}>
      <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span>
    </button>
  );
};

export default ThemeToggle;
