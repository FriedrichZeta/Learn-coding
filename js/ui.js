// Shared UI pieces: dialogs, popovers, toasts, and the stat chips in the top bar.
import { h, formatDuration } from "./util.js";
import { icon } from "./icons.js";
import { state, CONFIG, currentStreak, todayXP, nextHeartIn, practicedToday } from "./store.js";

/* ---------- Dialog (modal) ---------- */

/**
 * Open a modal dialog. Bottom sheet on phones, centred on wider screens.
 * actions: [{ label, kind: "primary"|"ghost"|"danger", onClick(close) }]
 * focusAction: index of the action that gets focus first (Cancel for destructive dialogs).
 * Returns close().
 */
export function openDialog({ title, body, actions = [], dismissible = true, focusAction = 0, onClose }) {
  const previous = document.activeElement;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    overlay.classList.add("is-leaving");
    document.removeEventListener("keydown", onKey);
    setTimeout(() => overlay.remove(), 150);
    onClose?.();
    if (previous?.isConnected) previous.focus?.();
  };
  const onKey = (e) => {
    if (e.key === "Escape" && dismissible) { e.preventDefault(); close(); }
    if (e.key === "Tab") trapFocus(e, panel);
  };
  const titleId = `dlg-${Math.random().toString(36).slice(2, 8)}`;
  const buttons = actions.map((a) =>
    h("button", { class: `btn btn-${a.kind || "primary"} btn-block`, type: "button", onclick: () => (a.onClick ? a.onClick(close) : close()) }, a.label));
  const panel = h("div", { class: "dialog", role: "dialog", "aria-modal": "true", "aria-labelledby": titleId, tabindex: "-1" },
    h("h2", { class: "dialog-title", id: titleId }, title),
    body ? (body instanceof Node ? body : h("p", { class: "dialog-text" }, body)) : null,
    buttons.length ? h("div", { class: "dialog-actions" }, buttons) : null);
  const overlay = h("div", { class: "overlay", onpointerdown: (e) => { if (e.target === overlay && dismissible) close(); } }, panel);
  document.body.append(overlay);
  document.addEventListener("keydown", onKey);
  requestAnimationFrame(() => (buttons[focusAction] || panel).focus());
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

/** Confirm a destructive action. Cancel has focus by default; Escape cancels. */
export function confirmDialog({ title, text, confirmLabel, cancelLabel = "Batal", danger = true }) {
  return new Promise((resolve) => {
    let answered = false;
    openDialog({
      title,
      body: text,
      focusAction: 1,
      onClose: () => { if (!answered) resolve(false); },
      actions: [
        { label: confirmLabel, kind: danger ? "danger" : "primary", onClick: (close) => { answered = true; close(); resolve(true); } },
        { label: cancelLabel, kind: "ghost", onClick: (close) => { answered = true; close(); resolve(false); } },
      ],
    });
  });
}

/* ---------- Popover (non-modal, anchored to a trigger) ---------- */

let openPopover = null;

export function closePopover() {
  openPopover?.close();
}

/** Toggle a small non-modal panel under `anchor`. build(close) returns its content. */
export function togglePopover(anchor, build, label) {
  if (openPopover?.anchor === anchor) return closePopover();
  closePopover();
  const close = () => {
    document.removeEventListener("pointerdown", onDown, true);
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("resize", close);
    anchor.setAttribute("aria-expanded", "false");
    pop.remove();
    cleanup?.();
    if (openPopover?.pop === pop) openPopover = null;
  };
  const onDown = (e) => { if (!pop.contains(e.target) && !anchor.contains(e.target)) close(); };
  const onKey = (e) => { if (e.key === "Escape") { close(); anchor.focus(); } };
  const pop = h("div", { class: "popover", role: "dialog", "aria-label": label });
  const content = build(close);
  const cleanup = content.cleanup;
  pop.append(content.el || content);
  document.body.append(pop);
  const r = anchor.getBoundingClientRect();
  const width = Math.min(320, window.innerWidth - 32);
  pop.style.width = `${width}px`;
  pop.style.top = `${r.bottom + 8}px`;
  pop.style.left = `${Math.max(16, Math.min(r.right - width, window.innerWidth - width - 16))}px`;
  anchor.setAttribute("aria-expanded", "true");
  document.addEventListener("pointerdown", onDown, true);
  document.addEventListener("keydown", onKey);
  window.addEventListener("resize", close);
  openPopover = { anchor, pop, close };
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
  el.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("is-visible"), 2400);
}

/* ---------- Top bar stat chips ---------- */

export function statChips() {
  const streak = currentStreak();
  const goal = state.settings.dailyGoal;
  const xp = todayXP();
  const pct = Math.min(1, xp / goal);
  const C = 2 * Math.PI * 8;
  const ring = `<svg class="ring" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" class="ring-track"/><circle cx="10" cy="10" r="8" class="ring-fill" stroke-dasharray="${(pct * C).toFixed(2)} ${C.toFixed(2)}"/></svg>`;

  const streakBtn = h("button", {
    class: `chip chip-streak ${practicedToday() ? "is-lit" : ""}`, type: "button", "aria-haspopup": "dialog", "aria-expanded": "false",
    "aria-label": `Streak ${streak} hari`, "data-tip": "Lihat streak",
    onclick: (e) => togglePopover(e.currentTarget, streakPanel, "Streak"),
  }, h("span", { html: icon("flame") }), h("span", { class: "chip-num" }, streak));
  const goalBtn = h("button", {
    class: "chip chip-goal", type: "button", "aria-haspopup": "dialog", "aria-expanded": "false",
    "aria-label": `Target harian: ${xp} dari ${goal} XP`, "data-tip": "Lihat target harian",
    onclick: (e) => togglePopover(e.currentTarget, goalPanel, "Target harian"),
  }, h("span", { class: "ring-wrap", html: ring }), h("span", { class: "chip-num" }, `${xp}/${goal}`));
  const heartBtn = h("button", {
    class: "chip chip-hearts", type: "button", "aria-haspopup": "dialog", "aria-expanded": "false",
    "aria-label": `${state.hearts} dari ${CONFIG.HEART_MAX} hati`, "data-tip": "Lihat hati",
    onclick: (e) => togglePopover(e.currentTarget, heartsPanel, "Hati"),
  }, h("span", { html: icon("heart") }), h("span", { class: "chip-num" }, state.hearts));
  return h("div", { class: "chips" }, streakBtn, goalBtn, heartBtn);
}

/** Open the hearts panel from anywhere (e.g. when a lesson can't start). */
export function showHeartsPanel() {
  const chip = document.querySelector(".chip-hearts");
  if (chip) togglePopover(chip, heartsPanel, "Hati");
}

function heartsPanel(close) {
  const full = state.hearts >= CONFIG.HEART_MAX;
  const row = h("div", { class: "hearts-row", "aria-hidden": "true" },
    Array.from({ length: CONFIG.HEART_MAX }, (_, i) => h("span", { class: `heart ${i < state.hearts ? "is-full" : ""}`, html: icon("heart") })));
  const text = h("p", { class: "pop-text" });
  const tick = () => {
    text.textContent = state.hearts >= CONFIG.HEART_MAX
      ? "Hati penuh. Jawaban salah di pelajaran mengurangi satu hati."
      : `Hati berikutnya terisi dalam ${formatDuration(nextHeartIn())}. Selesaikan latihan untuk +${CONFIG.PRACTICE_HEARTS} hati sekarang.`;
  };
  tick();
  const iv = setInterval(tick, 1000);
  const el = h("div", { class: "pop-body" },
    h("p", { class: "pop-title" }, `${state.hearts} dari ${CONFIG.HEART_MAX} hati`),
    row, text,
    full ? null : h("a", { class: "btn btn-primary btn-block", href: "#/practice", onclick: () => close() }, "Mulai latihan"));
  return { el, cleanup: () => clearInterval(iv) };
}

function goalPanel(close) {
  const goal = state.settings.dailyGoal;
  const xp = todayXP();
  return h("div", { class: "pop-body" },
    h("p", { class: "pop-title" }, `${xp} dari ${goal} XP hari ini`),
    h("div", { class: "meter" }, h("div", { class: "meter-fill", style: { transform: `scaleX(${Math.min(1, xp / goal)})` } })),
    h("p", { class: "pop-text" }, xp >= goal ? "Target hari ini tercapai." : `Kurang ${goal - xp} XP lagi. Satu pelajaran memberi ${CONFIG.LESSON_XP}–${CONFIG.LESSON_XP + CONFIG.PERFECT_BONUS} XP.`),
    h("a", { class: "btn btn-ghost btn-block", href: "#/profile/settings", onclick: () => close() }, "Ubah target harian"));
}

function streakPanel(close) {
  const streak = currentStreak();
  return h("div", { class: "pop-body" },
    h("p", { class: "pop-title" }, `Streak ${streak} hari`),
    h("p", { class: "pop-text" }, practicedToday()
      ? "Hari ini sudah tercatat. Belajar lagi besok supaya streak tidak putus."
      : "Selesaikan satu pelajaran atau latihan hari ini untuk menjaga streak."),
    h("a", { class: "btn btn-ghost btn-block", href: "#/profile", onclick: () => close() }, "Lihat kalender streak"));
}
