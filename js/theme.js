// Light / dark / follow-system theme.
import { state } from "./store.js";

const media = window.matchMedia("(prefers-color-scheme: dark)");

export function applyTheme() {
  const pref = state.settings.theme;
  const dark = pref === "dark" || (pref === "auto" && media.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#10131c" : "#f5f6fa");
}

media.addEventListener?.("change", applyTheme);
