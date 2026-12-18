// Shared UI pieces: bottom sheets, dialogs, toasts, confetti, stat chips.
import { h, prefersReducedMotion } from "./util.js";
import { icon } from "./icons.js";
import { state, CONFIG, currentStreak, todayXP, nextHeartIn, practicedToday } from "./store.js";
import { formatDuration } from "./util.js";

/* ---------- Sheet / dialog ---------- */

/**
 * Open a modal sheet. Returns a close() function.
 * actions: [{ label, kind: "primary"|"ghost"|"danger", onClick(close) }]
 */
export function openSheet({ title, body, actions = [], dismissible = true, className = "" }) {
  const previous = document.activeElement;
  const close = () => {
    overlay.classList.add("closing");
    document.removeEventListener("keydown", onKey);
    setTimeout(() => overlay.remove(), prefersReducedMotion() ? 0 : 180);
    previous?.focus?.();
  };
  const onKey = (e) => {
    if (e.key === "Escape" && dismissible) close();
    if (e.key === "Tab") trapFocus(e, panel);
  };
  const panel = h("div", { class: `sheet ${className}`, role: "dialog", "aria-modal": "true", "aria-label": title || "Dialog" },
    title ? h("h2", { class: "sheet-title" }, title) : null,
    body ? (body instanceof Node ? body : h("div", { class: "sheet-body", html: body })) : null,
    actions.length
      ? h("div", { class: "sheet-actions" },
          actions.map((a) => h("button", { class: `btn btn-${a.kind || "primary"} btn-block`, onclick: () => a.onClick ? a.onClick(close) : close() }, a.label)))
      : null,
  );
  const overlay = h("div", { class: "overlay", onclick: (e) => { if (e.target === overlay && dismissible) close(); } }, panel);
  document.body.append(overlay);
  document.addEventListener("keydown", onKey);
  requestAnimationFrame(() => (panel.querySelector(".btn-primary, .btn, input, button") || panel).focus());
  return close;
}

function trapFocus(e, root) {
  const items = [...root.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")].filter((el) => !el.disabled);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

export function confirmDialog({ title, text, confirmLabel, cancelLabel = "Batal", danger = false }) {
  return new Promise((resolve) => {
    openSheet({
      title,
      body: h("p", { class: "sheet-text" }, text),
      dismissible: true,
      actions: [
        { label: confirmLabel, kind: danger ? "danger" : "primary", onClick: (close) => { close(); resolve(true); } },
        { label: cancelLabel, kind: "ghost", onClick: (close) => { close(); resolve(false); } },
      ],
    });
  });
}

/* ---------- Toast ---------- */

let toastTimer = null;
export function toast(message) {
  let el = document.querySelector(".toast");
  if (!el) {
    el = h("div", { class: "toast", role: "status", "aria-live": "polite" });
    document.body.append(el);
  }
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
}

/* ---------- Confetti ---------- */

export function confetti(count = 60) {
  if (prefersReducedMotion()) return;
  const layer = h("div", { class: "confetti", "aria-hidden": "true" });
  const colors = ["var(--brand)", "var(--accent)", "var(--good)", "var(--streak)", "var(--violet)"];
  for (let i = 0; i < count; i++) {
    const p = h("i");
    p.style.left = `${Math.random() * 100}%`;
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = `${Math.random() * 0.4}s`;
    p.style.animationDuration = `${1.6 + Math.random() * 1.2}s`;
    p.style.setProperty("--drift", `${(Math.random() - 0.5) * 160}px`);
    p.style.setProperty("--spin", `${Math.random() * 720 - 360}deg`);
    layer.append(p);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 3400);
}

/* ---------- Stat chips in the top bar ---------- */

export function statChips() {
  const streak = currentStreak();
  const goal = state.settings.dailyGoal;
  const xpToday = todayXP();
  const pct = Math.min(1, xpToday / goal);
  const ring = `<svg class="ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" class="ring-bg"/><circle cx="18" cy="18" r="15" class="ring-fg" style="stroke-dasharray:${(pct * 94.25).toFixed(2)} 94.25"/></svg>`;

  return h("div", { class: "chips" },
    h("a", { class: `chip chip-streak ${practicedToday() ? "is-lit" : ""}`, href: "#/profile", "aria-label": `Streak ${streak} hari` },
      h("span", { html: icon("flame") }), h("b", {}, streak)),
    h("button", { class: "chip chip-goal", type: "button", "aria-label": `Target harian ${xpToday} dari ${goal} XP`, onclick: showGoalSheet },
      h("span", { class: "ring-wrap", html: ring }), h("b", {}, `${xpToday}/${goal}`)),
    h("button", { class: "chip chip-hearts", type: "button", "aria-label": `${state.hearts} hati`, onclick: showHeartsSheet },
      h("span", { html: icon("heart") }), h("b", {}, state.hearts)),
  );
}

export function showHeartsSheet() {
  const full = state.hearts >= CONFIG.HEART_MAX;
  const hearts = h("div", { class: "hearts-row" },
    Array.from({ length: CONFIG.HEART_MAX }, (_, i) =>
      h("span", { class: `heart-big ${i < state.hearts ? "" : "empty"}`, html: icon("heart") })));
  const timer = h("p", { class: "sheet-text" });
  const tick = () => {
    timer.textContent = state.hearts >= CONFIG.HEART_MAX
      ? "Hatimu penuh. Setiap jawaban salah di pelajaran mengurangi satu hati."
      : `Hati berikutnya dalam ${formatDuration(nextHeartIn())}. Selesaikan sesi latihan untuk mendapat +${CONFIG.PRACTICE_HEARTS} hati sekarang.`;
  };
  tick();
  const iv = setInterval(tick, 1000);
  const close = openSheet({
    title: `Hati: ${state.hearts}/${CONFIG.HEART_MAX}`,
    body: h("div", {}, hearts, timer),
    actions: full
      ? [{ label: "Tutup", kind: "ghost", onClick: (c) => { clearInterval(iv); c(); } }]
      : [
          { label: "Latihan sekarang", onClick: (c) => { clearInterval(iv); c(); location.hash = "#/practice"; } },
          { label: "Nanti saja", kind: "ghost", onClick: (c) => { clearInterval(iv); c(); } },
        ],
  });
  return close;
}

function showGoalSheet() {
  const goal = state.settings.dailyGoal;
  const xp = todayXP();
  openSheet({
    title: "Target harian",
    body: h("div", {},
      h("div", { class: "goal-meter" }, h("div", { class: "goal-fill", style: { width: `${Math.min(100, (xp / goal) * 100)}%` } })),
      h("p", { class: "sheet-text" }, xp >= goal
        ? `Target tercapai: ${xp} XP hari ini. Mantap!`
        : `${xp} dari ${goal} XP hari ini. Kurang ${goal - xp} XP lagi. Ubah target di halaman Profil.`)),
    actions: [{ label: "Tutup", kind: "ghost" }],
  });
}
