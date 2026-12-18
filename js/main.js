// App entry: loads content, draws the shell, and routes between screens.
import { h } from "./util.js";
import { icon } from "./icons.js";
import { state, regenHearts, subscribe } from "./store.js";
import { loadContent, getLesson, isUnlocked } from "./content.js";
import { statChips, showHeartsPanel, closePopover } from "./ui.js";
import { applyTheme } from "./theme.js";
import { renderPath } from "./views/path.js";
import { runSession } from "./views/session.js";
import { renderPractice, startPractice } from "./views/practice.js";
import { renderProfile } from "./views/profile.js";
import { renderCheatsheet } from "./views/cheatsheet.js";

const app = document.getElementById("app");
let cleanup = null;

const TABS = [
  { href: "#/", label: "Belajar", icon: "house", route: "path" },
  { href: "#/practice", label: "Latihan", icon: "dumbbell", route: "practice" },
  { href: "#/cheatsheet", label: "Contekan", icon: "scroll-text", route: "cheatsheet" },
  { href: "#/profile", label: "Profil", icon: "user", route: "profile" },
];

const brand = () =>
  h("a", { class: "brand", href: "#/", "aria-label": "Sanca, ke halaman Belajar" },
    h("span", { class: "brand-mark", "aria-hidden": "true" }, ">_"),
    h("span", { class: "brand-name" }, "sanca"));

/** Shell: nav (bottom tabs on phones, sidebar on wide), top bar with stats, main content. */
function shell(route) {
  const main = h("main", { class: "main", id: "main", tabindex: "-1" });
  const nav = h("nav", { class: "nav", "aria-label": "Navigasi utama" },
    h("div", { class: "nav-brand" }, brand()),
    h("ul", { class: "nav-list" },
      TABS.map((t) => h("li", {},
        h("a", { href: t.href, class: `nav-link ${t.route === route ? "is-active" : ""}`, "aria-current": t.route === route ? "page" : null },
          h("span", { class: "nav-icon", html: icon(t.icon) }), h("span", { class: "nav-label" }, t.label))))));
  const topbar = h("header", { class: "topbar" }, h("div", { class: "topbar-brand" }, brand()), statChips());
  app.className = "app has-shell";
  app.replaceChildren(nav, h("div", { class: "frame-col" }, topbar, main));
  return main;
}

function refreshChips() {
  const chips = app.querySelector(".topbar .chips");
  if (chips && !document.querySelector(".popover")) chips.replaceWith(statChips());
}

function route() {
  cleanup?.();
  cleanup = null;
  closePopover();
  document.querySelectorAll(".overlay").forEach((o) => o.remove());
  regenHearts();
  const hash = location.hash || "#/";
  window.scrollTo(0, 0);

  let m;
  if ((m = hash.match(/^#\/lesson\/([\w-]+)$/))) {
    const lesson = getLesson(m[1]);
    if (!lesson || !isUnlocked(lesson.id)) return (location.hash = "#/");
    if (state.hearts <= 0) {
      location.hash = "#/";
      setTimeout(showHeartsPanel, 50);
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
  if ((m = hash.match(/^#\/profile(?:\/(stats|badges|settings))?$/))) {
    document.title = "Profil · Sanca";
    return renderProfile(shell("profile"), m[1] || "stats");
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
      h("p", {}, "Halaman perlu dibuka lewat server (GitHub Pages atau python3 -m http.server), bukan langsung dari file. Muat ulang untuk mencoba lagi."),
      h("button", { class: "btn btn-primary", type: "button", onclick: () => location.reload() }, "Muat ulang halaman")));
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
