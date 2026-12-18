// App entry: loads content, draws the shell, and routes between screens.
import { h } from "./util.js";
import { icon } from "./icons.js";
import { state, regenHearts, subscribe } from "./store.js";
import { loadContent, getLesson, isUnlocked } from "./content.js";
import { statChips, showHeartsSheet } from "./ui.js";
import { applyTheme } from "./theme.js";
import { renderPath } from "./views/path.js";
import { runSession } from "./views/session.js";
import { renderPractice, startPractice } from "./views/practice.js";
import { renderProfile } from "./views/profile.js";
import { renderCheatsheet } from "./views/cheatsheet.js";

const app = document.getElementById("app");
let cleanup = null;

const TABS = [
  { href: "#/", label: "Belajar", icon: "house", match: (r) => r === "path" },
  { href: "#/practice", label: "Latihan", icon: "dumbbell", match: (r) => r === "practice" },
  { href: "#/cheatsheet", label: "Contekan", icon: "scroll-text", match: (r) => r === "cheatsheet" },
  { href: "#/profile", label: "Profil", icon: "user", match: (r) => r === "profile" },
];

/** Shell with top bar (stats) and tab bar; returns the content container. */
function shell(route) {
  const main = h("main", { class: "content", id: "main", tabindex: "-1" });
  const topbar = h("header", { class: "topbar" },
    h("a", { class: "brand", href: "#/", "aria-label": "Sanca, ke beranda" },
      h("span", { class: "brand-mark", "aria-hidden": "true" }, ">_"),
      h("span", { class: "brand-name" }, "sanca")),
    statChips());
  const tabbar = h("nav", { class: "tabbar", "aria-label": "Navigasi utama" },
    TABS.map((t) => h("a", { href: t.href, class: `tab ${t.match(route) ? "is-active" : ""}`, "aria-current": t.match(route) ? "page" : null },
      h("span", { html: icon(t.icon) }), h("span", { class: "tab-label" }, t.label))));
  app.className = "app has-shell";
  app.replaceChildren(topbar, main, tabbar);
  return main;
}

function refreshChips() {
  const chips = app.querySelector(".topbar .chips");
  if (chips) chips.replaceWith(statChips());
}

function route() {
  cleanup?.();
  cleanup = null;
  document.querySelectorAll(".overlay, .confetti").forEach((o) => o.remove());
  regenHearts();
  const hash = location.hash || "#/";
  window.scrollTo(0, 0);

  let m;
  if ((m = hash.match(/^#\/lesson\/([\w-]+)$/))) {
    const lesson = getLesson(m[1]);
    if (!lesson || !isUnlocked(lesson.id)) return (location.hash = "#/");
    if (state.hearts <= 0) {
      location.hash = "#/";
      setTimeout(showHeartsSheet, 50);
      return;
    }
    app.className = "app is-session";
    document.title = `${lesson.title} · Sanca`;
    cleanup = runSession(app, { mode: "lesson", lesson, questions: lesson.questions, intro: lesson.intro || [], title: lesson.title });
    return;
  }
  if (hash === "#/practice/go") {
    app.className = "app is-session";
    document.title = "Latihan · Sanca";
    cleanup = startPractice(app);
    return;
  }
  if (hash === "#/practice") {
    document.title = "Latihan · Sanca";
    return renderPractice(shell("practice"));
  }
  if (hash === "#/profile") {
    document.title = "Profil · Sanca";
    return renderProfile(shell("profile"));
  }
  if (hash === "#/cheatsheet") {
    document.title = "Contekan · Sanca";
    return renderCheatsheet(shell("cheatsheet"));
  }
  document.title = "Sanca · Belajar Python";
  renderPath(shell("path"));
}

async function boot() {
  applyTheme();
  try {
    await loadContent();
  } catch (err) {
    console.error(err);
    app.replaceChildren(h("div", { class: "boot-error" },
      h("h1", {}, "Materi belum bisa dimuat"),
      h("p", {}, "Pastikan situs dibuka lewat server (misalnya GitHub Pages atau `python3 -m http.server`), bukan langsung dari file."),
      h("button", { class: "btn btn-primary", onclick: () => location.reload() }, "Muat ulang")));
    return;
  }
  subscribe(refreshChips);
  // The skip link would change the route hash, so move focus by hand.
  document.querySelector(".skip-link")?.addEventListener("click", (e) => {
    e.preventDefault();
    document.getElementById("main")?.focus();
  });
  window.addEventListener("hashchange", route);
  // Hearts refill over time; keep the top bar current.
  setInterval(() => { if (regenHearts()) refreshChips(); }, 20000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && regenHearts()) refreshChips();
  });
  route();
}

boot();
