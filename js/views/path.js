// Home (page pattern: Dashboard / Overview). Greeting, the next lesson,
// today's goal, and each unit as a framed list of lessons along a path.
import { h, fmt } from "../util.js";
import { icon } from "../icons.js";
import { toast, showHeartsPanel } from "../ui.js";
import { state, todayXP, regenHearts, CONFIG } from "../store.js";
import { units, isDone, isUnlocked, currentLesson, unitProgress, isUnitUnlocked } from "../content.js";

const minutes = (lesson) => Math.max(3, Math.round(lesson.questions.length * 0.4));

function guardHearts(e) {
  regenHearts();
  if (state.hearts <= 0) {
    e.preventDefault();
    showHeartsPanel();
  }
}

export function renderPath(root) {
  const next = currentLesson();
  const name = state.settings.name?.trim();
  const started = Object.keys(state.completed).length > 0;

  const head = h("header", { class: "page-head" },
    h("h1", { class: "page-title" }, name ? `Halo, ${name}` : started ? "Selamat datang kembali" : "Halo!"),
    h("p", { class: "page-desc" }, next
      ? started ? "Lanjutkan dari pelajaran terakhirmu." : "Belajar Python sedikit demi sedikit, 3–5 menit per pelajaran."
      : "Semua pelajaran yang ada sudah selesai."));

  root.replaceChildren(h("div", { class: "page" },
    head,
    next ? nextCard(next) : doneCard(),
    goalRow(),
    state.mistakes.length ? practiceRow() : null,
    h("div", { class: "units" }, units().map(unitBlock))));
}

function nextCard(lesson) {
  const position = lesson.lessonIndex + 1;
  const total = lesson.unit.lessons.length;
  return h("section", { class: "next-card", "aria-labelledby": "next-title" },
    h("p", { class: "next-kicker" },
      h("span", { class: `unit-dot tone-${lesson.unit.color || "blue"}`, "aria-hidden": "true" }),
      `Unit ${lesson.unitIndex + 1} · Pelajaran ${position} dari ${total}`),
    h("h2", { class: "next-title", id: "next-title" }, lesson.title),
    h("p", { class: "next-desc", html: fmt(lesson.description || "") }),
    h("ul", { class: "facts", "aria-label": "Tentang pelajaran ini" },
      h("li", {}, h("span", { html: icon("list-ordered") }), `${lesson.questions.length} soal`),
      h("li", {}, h("span", { html: icon("clock") }), `±${minutes(lesson)} menit`),
      h("li", {}, h("span", { html: icon("zap") }), `+${CONFIG.LESSON_XP} XP`)),
    h("a", { class: "btn btn-primary btn-lg btn-block", href: `#/lesson/${lesson.id}`, onclick: guardHearts },
      isDone(lesson.id) ? "Ulangi pelajaran" : "Mulai pelajaran", h("span", { html: icon("chevron-right") })));
}

function doneCard() {
  return h("section", { class: "next-card is-done" },
    h("p", { class: "next-kicker" }, h("span", { html: icon("graduation-cap") }), "Semua pelajaran selesai"),
    h("h2", { class: "next-title" }, "Unit berikutnya sedang disiapkan"),
    h("p", { class: "next-desc" }, "Sambil menunggu, ulangi soal di Latihan supaya materinya makin melekat."),
    h("a", { class: "btn btn-primary btn-lg btn-block", href: "#/practice" }, "Buka latihan"));
}

function goalRow() {
  const goal = state.settings.dailyGoal;
  const xp = todayXP();
  const done = xp >= goal;
  return h("section", { class: "goal-row", "aria-label": "Target harian" },
    h("div", { class: "goal-top" },
      h("span", { class: "goal-label" }, h("span", { html: icon("target") }), "Target harian"),
      h("span", { class: "goal-value" }, done ? "Tercapai" : `${xp} / ${goal} XP`)),
    h("div", { class: `meter ${done ? "is-done" : ""}` }, h("div", { class: "meter-fill", style: { transform: `scaleX(${Math.min(1, xp / goal)})` } })));
}

function practiceRow() {
  const n = state.mistakes.length;
  return h("a", { class: "practice-row", href: "#/practice" },
    h("span", { class: "practice-icon", html: icon("refresh-cw") }),
    h("span", { class: "practice-text" },
      h("span", { class: "practice-title" }, `Ulangi ${n} soal yang salah`),
      h("span", { class: "practice-meta" }, `Dapat +${CONFIG.PRACTICE_HEARTS} hati dan +${CONFIG.PRACTICE_XP} XP`)),
    h("span", { class: "row-chevron", html: icon("chevron-right") }));
}

function unitBlock(unit, ui) {
  const prog = unitProgress(unit);
  const lessons = unit.lessons || [];
  const open = isUnitUnlocked(ui) && lessons.length > 0;
  const head = h("header", { class: "unit-head" },
    h("span", { class: `unit-badge tone-${unit.color || "blue"} ${open ? "" : "is-muted"}`, "aria-hidden": "true" }, String(ui + 1).padStart(2, "0")),
    h("div", { class: "unit-text" },
      h("p", { class: "unit-level" }, `Unit ${ui + 1} · ${unit.level}`),
      h("h2", { class: "unit-title", id: `unit-${unit.id}` }, unit.title)),
    lessons.length ? h("span", { class: "unit-count" }, prog.complete ? "Selesai" : `${prog.done}/${prog.total}`) : null);

  const section = h("section", { class: `unit ${prog.complete ? "is-complete" : ""}`, "aria-labelledby": `unit-${unit.id}` }, head);
  if (!lessons.length) {
    section.append(h("div", { class: "frame unit-soon" },
      h("span", { html: icon("lock") }),
      h("div", {},
        h("p", { class: "soon-title" }, "Segera hadir"),
        h("p", { class: "soon-text" }, unit.description))));
    return section;
  }
  section.append(h("ol", { class: "frame lesson-list" }, lessons.map((l, li) => lessonRow(l, li, lessons))));
  return section;
}

function lessonRow(lesson, li, siblings) {
  const done = isDone(lesson.id);
  const unlocked = isUnlocked(lesson.id);
  const current = currentLesson()?.id === lesson.id;
  const info = state.completed[lesson.id];
  const status = done ? "is-done" : current ? "is-current" : unlocked ? "is-open" : "is-locked";

  const meta = done
    ? `Selesai · akurasi terbaik ${info.bestAccuracy}%`
    : current ? `Berikutnya · ${lesson.questions.length} soal · ±${minutes(lesson)} menit`
    : `${lesson.questions.length} soal · ±${minutes(lesson)} menit`;

  const inner = [
    h("span", { class: "lesson-dot", "aria-hidden": "true", html: icon(done ? "check" : unlocked ? "play" : "lock") }),
    h("span", { class: "lesson-main" },
      h("span", { class: "lesson-title" }, lesson.title, info?.perfect ? h("span", { class: "perfect", html: icon("star"), "aria-label": "pernah tanpa salah" }) : null),
      h("span", { class: "lesson-meta" }, meta)),
    h("span", { class: "row-chevron", "aria-hidden": "true", html: icon(unlocked ? "chevron-right" : "lock") }),
  ];

  const row = unlocked
    ? h("a", { class: `lesson-row ${status}`, href: `#/lesson/${lesson.id}`, onclick: guardHearts, "aria-label": `${lesson.title}. ${meta}. ${done ? "Ulangi" : "Mulai"} pelajaran` }, inner)
    : h("button", { class: `lesson-row ${status}`, type: "button", "aria-disabled": "true", "aria-label": `${lesson.title}. Terkunci`,
        onclick: () => toast("Selesaikan pelajaran sebelumnya untuk membuka ini.") }, inner);
  return h("li", { class: `lesson-item ${done ? "is-done" : ""}` }, row);
}
