// Light / dark / follow-system theme.
import { state } from "./store.js";

const media = window.matchMedia("(prefers-color-scheme: dark)");

export function applyTheme() {
  const pref = state.settings.theme;
  const dark = pref === "dark" || (pref === "auto" && media.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#121116" : "#f6f5f1");
}

media.addEventListener?.("change", applyTheme);
