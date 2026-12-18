// Runs a lesson or a practice session (page pattern: Form / wizard):
// intro cards, one question per step, feedback, hearts, a retry of each
// missed question, and the summary screen.
import { h, fmt, pick, vibrate, formatDuration, codeBlock, prefersReducedMotion } from "../util.js";
import { icon } from "../icons.js";
import { play } from "../sound.js";
import { createQuestion } from "../quiz/index.js";
import { preloadPython } from "../python.js";
import { openDialog, confirmDialog } from "../ui.js";
import { evaluateBadges } from "../badges.js";
import {
  state, save, CONFIG, loseHeart, gainHearts, addMistake, clearMistake, recordSession, regenHearts, levelInfo,
} from "../store.js";

const PRAISE = ["Tepat!", "Mantap!", "Keren!", "Betul sekali!", "Hebat!", "Pintar!"];

export const TYPE_LABEL = {
  mc: "Pilihan ganda",
  tf: "Benar atau salah",
  fill: "Isi yang kosong",
  order: "Susun kode",
  match: "Pasangkan",
  bug: "Perbaiki bug",
  code: "Tulis kode",
};

/**
 * mode: "lesson" | "practice"
 * Returns a cleanup function.
 */
export function runSession(root, { mode, lesson = null, questions, intro = [], title }) {
  const isPractice = mode === "practice";
  const queue = [
    ...intro.map((card) => ({ kind: "intro", card })),
    ...questions.map((q, i) => ({ kind: "q", q, n: i + 1, retry: false })),
  ];
  const total = queue.length;
  const stats = { done: 0, firstTry: 0, scored: 0, mistakes: 0, answered: 0, correct: 0, start: Date.now() };
  let comp = null;
  let phase = "answer"; // answer | checking | feedback | over
  let ready = false;

  if (questions.some((q) => q.type === "code")) preloadPython();

  /* ----- layout ----- */
  const fill = h("div", { class: "progress-fill" });
  const progress = h("div", { class: "progress", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(total), "aria-label": "Kemajuan" }, fill);
  const heartsNum = h("span", { class: "chip-num" }, state.hearts);
  const statusPill = isPractice
    ? h("span", { class: "session-pill is-practice", "data-tip": "Latihan tidak mengurangi hati", tabindex: "0" }, h("span", { html: icon("dumbbell") }), "Latihan")
    : h("span", { class: "session-pill is-hearts", "aria-label": `${state.hearts} hati`, "data-tip": "Jawaban salah mengurangi satu hati", tabindex: "0" }, h("span", { html: icon("heart") }), heartsNum);
  const closeLabel = isPractice ? "Keluar dari latihan" : "Keluar dari pelajaran";
  const closeBtn = h("button", { class: "icon-btn", type: "button", "aria-label": closeLabel, "data-tip": closeLabel, "data-tip-align": "start", onclick: exit, html: icon("x") });
  const body = h("div", { class: "session-body" });
  const foot = h("footer", { class: "session-foot" });
  const screen = h("div", { class: "session" },
    h("header", { class: "session-top" }, h("div", { class: "session-top-inner" }, closeBtn, progress, statusPill)),
    h("main", { class: "session-main", id: "main" }, body),
    foot);
  root.replaceChildren(screen);

  function updateProgress() {
    fill.style.transform = `scaleX(${stats.done / total})`;
    progress.setAttribute("aria-valuenow", String(stats.done));
    progress.setAttribute("aria-valuetext", `${stats.done} dari ${total} langkah`);
  }

  function updateHearts() {
    if (isPractice) return;
    heartsNum.textContent = state.hearts;
    statusPill.setAttribute("aria-label", `${state.hearts} hati`);
    statusPill.classList.toggle("is-empty", state.hearts <= 0);
  }

  function setFoot(kind, ...children) {
    foot.className = `session-foot${kind ? ` is-${kind}` : ""}`;
    foot.replaceChildren(h("div", { class: "session-foot-inner" }, ...children));
  }

  /* ----- steps ----- */
  function next() {
    comp?.destroy?.();
    comp = null;
    if (!queue.length) return finish();
    const step = queue[0];
    phase = "answer";
    ready = false;
    window.scrollTo(0, 0);
    if (step.kind === "intro") showIntro(step.card);
    else showQuestion(step);
  }

  function showIntro(card) {
    body.replaceChildren(h("article", { class: "step intro-card enter" },
      h("p", { class: "step-kicker" }, h("span", { html: icon("lightbulb") }), "Konsep baru"),
      h("h1", { class: "step-title" }, card.title),
      h("p", { class: "intro-text", html: fmt(card.text) }),
      card.code ? codeBlock(card.code) : null));
    const btn = h("button", { class: "btn btn-primary btn-lg btn-block", type: "button", onclick: () => {
      play("tap");
      queue.shift();
      stats.done++;
      updateProgress();
      next();
    } }, "Lanjut");
    setFoot("", btn);
    btn.focus({ preventScroll: true });
  }

  function showQuestion(step) {
    const checkBtn = h("button", { class: "btn btn-primary btn-lg btn-block", type: "button", disabled: true, onclick: () => check(step) }, "Periksa jawaban");
    comp = createQuestion(step.q, {
      setReady(v) { ready = v; checkBtn.disabled = !v; },
      submit() { if (phase === "answer") check(step); },
      skip() { if (phase === "answer") finishStep(step, { skipped: true }); },
    });
    const label = TYPE_LABEL[step.q.type] || "Soal";
    const kicker = step.retry
      ? h("p", { class: "step-kicker is-retry" }, h("span", { html: icon("refresh-cw") }), `Coba lagi · ${label}`)
      : h("p", { class: "step-kicker" }, `Soal ${step.n} dari ${questions.length} · ${label}`);
    body.replaceChildren(h("div", { class: "step q-wrap enter" }, kicker, comp.el));
    if (comp.autoSubmit) setFoot("", h("p", { class: "foot-hint" }, "Pasangkan semua item untuk lanjut."));
    else setFoot("", checkBtn);
    comp.focus?.();
  }

  async function check(step) {
    if (phase !== "answer") return;
    phase = "checking";
    const checkBtn = foot.querySelector(".btn");
    if (checkBtn) { checkBtn.disabled = true; checkBtn.textContent = "Memeriksa…"; }
    let result;
    try {
      result = await comp.check();
    } catch (err) {
      console.error(err);
      result = { skipped: true };
    }
    finishStep(step, result);
  }

  function finishStep(step, result) {
    phase = "feedback";
    comp.lock?.();
    body.querySelector(".q-wrap")?.classList.add("is-locked");
    const q = step.q;

    if (result.skipped) {
      queue.shift();
      stats.done++;
      updateProgress();
      showFeedback("skip", result, q);
      return;
    }

    stats.answered++;
    if (!step.retry) stats.scored++;

    if (result.correct) {
      stats.correct++;
      if (!step.retry) stats.firstTry++;
      if (q.type === "bug") state.stats.bugsFixed++;
      if (q.type === "code") state.stats.codeRuns++;
      clearMistake(q.id);
      queue.shift();
      stats.done++;
      play("correct");
      vibrate(15);
    } else {
      stats.mistakes++;
      addMistake(q.id);
      queue.shift();
      if (!step.retry) queue.push({ ...step, retry: true });
      else stats.done++;
      if (!isPractice) {
        loseHeart();
        updateHearts();
      }
      play("wrong");
      vibrate([30, 40, 30]);
    }
    save();
    updateProgress();
    showFeedback(result.correct ? "good" : "bad", result, q);
  }

  function showFeedback(kind, result, q) {
    const title = kind === "good" ? pick(PRAISE) : kind === "bad" ? "Belum tepat" : "Soal dilewati";
    const iconName = kind === "good" ? "circle-check" : kind === "bad" ? "x" : "chevron-right";
    const outOfHearts = !isPractice && kind === "bad" && state.hearts <= 0;
    const retryNote = kind === "bad"
      ? isPractice ? "Soal ini akan muncul lagi di akhir." : `Kamu kehilangan 1 hati. Soal ini akan muncul lagi di akhir.`
      : null;
    const cont = h("button", { class: `btn btn-lg btn-block ${kind === "bad" ? "btn-bad" : kind === "good" ? "btn-good" : "btn-primary"}`, type: "button",
      onclick: () => (outOfHearts ? noHearts() : next()) }, "Lanjut");
    const panel = h("div", { class: `feedback is-${kind}`, role: "status", "aria-live": "assertive" },
      h("div", { class: "feedback-head" },
        h("span", { class: "feedback-icon", html: icon(iconName) }),
        h("strong", { class: "feedback-title" }, title)),
      h("div", { class: "feedback-body" },
        result.note ? h("p", { class: "feedback-note", html: fmt(result.note) }) : null,
        kind === "bad" && result.solutionHtml ? h("div", { class: "feedback-answer" }, h("span", { class: "feedback-label" }, "Jawaban benar"), h("div", { html: result.solutionHtml })) : null,
        kind === "bad" && q.explain ? h("p", { class: "feedback-explain", html: fmt(q.explain) }) : null,
        retryNote ? h("p", { class: "feedback-meta" }, retryNote) : null,
        kind === "skip" ? h("p", { class: "feedback-meta" }, "Tidak ada hati yang berkurang.") : null),
      cont);
    setFoot(kind, panel);
    cont.focus({ preventScroll: true });
  }

  function noHearts() {
    phase = "over";
    const mins = CONFIG.HEART_REFILL_MS / 60000;
    openDialog({
      title: "Hatimu habis",
      body: h("div", { class: "dialog-body" },
        h("div", { class: "hearts-row", "aria-hidden": "true" }, Array.from({ length: CONFIG.HEART_MAX }, () => h("span", { class: "heart", html: icon("heart") }))),
        h("p", { class: "dialog-text" }, `Kerjakan latihan untuk mendapat +${CONFIG.PRACTICE_HEARTS} hati sekarang, atau tunggu: satu hati terisi tiap ${mins} menit. Progres pelajaran ini tidak disimpan.`)),
      dismissible: false,
      actions: [
        { label: "Mulai latihan", onClick: (c) => { c(); location.hash = "#/practice"; } },
        { label: "Kembali ke jalur", kind: "ghost", onClick: (c) => { c(); location.hash = "#/"; } },
      ],
    });
  }

  async function exit() {
    if (phase === "over") return (location.hash = isPractice ? "#/practice" : "#/");
    const ok = await confirmDialog({
      title: isPractice ? "Keluar dari latihan?" : `Keluar dari “${title}”?`,
      text: isPractice
        ? "Latihan ini berhenti dan tidak memberi XP atau hati."
        : "Progres pelajaran ini tidak disimpan. Hati yang sudah berkurang tidak kembali.",
      confirmLabel: isPractice ? "Keluar dari latihan" : "Keluar dari pelajaran",
      cancelLabel: "Lanjut belajar",
      danger: true,
    });
    if (ok) location.hash = isPractice ? "#/practice" : "#/";
  }

  /* ----- finish & summary ----- */
  function finish() {
    phase = "over";
    const timeMs = Date.now() - stats.start;
    const accuracy = stats.scored ? Math.round((stats.firstTry / stats.scored) * 100) : 100;
    const perfect = stats.mistakes === 0;
    const bonus = !isPractice && perfect ? CONFIG.PERFECT_BONUS : 0;
    const xp = (isPractice ? CONFIG.PRACTICE_XP : CONFIG.LESSON_XP) + bonus;
    const heartsBefore = state.hearts;
    if (isPractice) {
      regenHearts();
      gainHearts(CONFIG.PRACTICE_HEARTS);
    }
    const changes = recordSession({
      xp, lessonId: lesson?.id, accuracy, perfect, timeMs, practice: isPractice,
      answered: stats.answered, correct: stats.correct,
    });
    const badges = evaluateBadges({ finishedAt: Date.now() });
    save();
    play("complete");
    renderSummary({ xp, bonus, accuracy, timeMs, perfect, changes, badges, heartsGained: state.hearts - heartsBefore });
  }

  function renderSummary({ xp, bonus, accuracy, timeMs, perfect, changes, badges, heartsGained }) {
    const xpNum = h("span", { class: "stat-value" }, `+${xp}`);
    const lvl = levelInfo();
    const extras = [];
    if (changes.levelUp) extras.push(extra("medal", "accent", `Naik ke level ${changes.levelUp}`, "Kumpulkan XP lagi untuk level berikutnya."));
    if (changes.goalReached) extras.push(extra("target", "good", "Target harian tercapai", `${state.settings.dailyGoal} XP hari ini.`));
    if (changes.streakExtended) extras.push(extra("flame", "streak", `Streak ${changes.streak} hari`, "Belajar lagi besok supaya streak tidak putus."));
    if (heartsGained > 0) extras.push(extra("heart", "heart", `+${heartsGained} hati`, "Hadiah karena sudah berlatih."));
    badges.forEach((b) => extras.push(extra(b.icon, "xp", `Lencana baru: ${b.title}`, b.desc)));

    const headline = isPractice ? "Latihan selesai" : perfect ? "Sempurna, tanpa salah" : "Pelajaran selesai";
    const done = h("button", { class: "btn btn-primary btn-lg btn-block", type: "button", onclick: () => (location.hash = isPractice ? "#/practice" : "#/") },
      isPractice ? "Kembali ke latihan" : "Kembali ke jalur");

    body.replaceChildren(h("section", { class: "step summary enter", "aria-labelledby": "summary-title" },
      h("div", { class: `summary-mark ${perfect ? "is-perfect" : ""}`, "aria-hidden": "true", html: icon(perfect ? "sparkles" : "trophy") }),
      h("h1", { class: "step-title", id: "summary-title" }, headline),
      h("p", { class: "summary-sub" }, title),
      h("dl", { class: "frame stat-grid" },
        statCell("XP", xpNum, bonus ? `termasuk +${bonus} bonus` : null),
        statCell("Akurasi", h("span", { class: "stat-value" }, `${accuracy}%`), `${stats.firstTry}/${stats.scored} benar pertama`),
        statCell("Waktu", h("span", { class: "stat-value" }, formatDuration(timeMs)), null)),
      h("div", { class: "frame level-row" },
        h("div", { class: "level-top" },
          h("span", { class: "level-name" }, `Level ${lvl.level}`),
          h("span", { class: "level-xp" }, `${lvl.into} / ${lvl.need} XP`)),
        h("div", { class: "meter" }, h("div", { class: "meter-fill", style: { transform: `scaleX(${lvl.progress})` } }))),
      extras.length ? h("ul", { class: "frame extras" }, extras) : null));
    setFoot("", done);
    fill.style.transform = "scaleX(1)";
    countUp(xpNum, xp);
    if (badges.length) setTimeout(() => play("badge"), 600);
    done.focus({ preventScroll: true });
  }

  function statCell(label, valueEl, note) {
    return h("div", { class: "stat" },
      h("dt", { class: "stat-label" }, label),
      h("dd", { class: "stat-dd" }, valueEl, note ? h("span", { class: "stat-note" }, note) : null));
  }

  function extra(iconName, tone, titleText, desc) {
    return h("li", { class: `extra tone-${tone}` },
      h("span", { class: "extra-icon", html: icon(iconName) }),
      h("span", { class: "extra-text" }, h("span", { class: "extra-title" }, titleText), h("span", { class: "extra-desc" }, desc)));
  }

  function countUp(el, to) {
    if (prefersReducedMotion()) return;
    const start = performance.now();
    const stepFn = (t) => {
      const p = Math.min(1, (t - start) / 300);
      el.textContent = `+${Math.round(to * (1 - Math.pow(1 - p, 3)))}`;
      if (p < 1) requestAnimationFrame(stepFn);
    };
    el.textContent = "+0";
    requestAnimationFrame(stepFn);
  }

  /* ----- keyboard ----- */
  function onKey(e) {
    if (document.querySelector(".overlay")) return;
    const typing = e.target.matches?.("textarea, input");
    if (e.key === "Enter") {
      if (phase === "feedback" || phase === "over") {
        if (e.target.tagName !== "BUTTON") { e.preventDefault(); foot.querySelector(".btn")?.click(); }
        return;
      }
      if (phase === "answer" && ready && comp) {
        if (comp.keepEnter && !(e.ctrlKey || e.metaKey)) return;
        if (e.target.tagName === "BUTTON" && !typing) return;
        e.preventDefault();
        foot.querySelector(".btn")?.click();
      }
      return;
    }
    if (!typing && phase === "answer") comp?.onKey?.(e);
  }
  document.addEventListener("keydown", onKey);

  updateProgress();
  next();

  return () => {
    document.removeEventListener("keydown", onKey);
    comp?.destroy?.();
  };
}
