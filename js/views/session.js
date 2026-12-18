// Runs a lesson or a practice session: intro cards, questions, feedback,
// hearts, retries of missed questions, and the summary screen.
import { h, fmt, pick, vibrate, formatDuration, codeBlock, prefersReducedMotion } from "../util.js";
import { icon } from "../icons.js";
import { play } from "../sound.js";
import { createQuestion } from "../quiz/index.js";
import { preloadPython } from "../python.js";
import { openSheet, confirmDialog, confetti } from "../ui.js";
import { evaluateBadges } from "../badges.js";
import {
  state, save, CONFIG, loseHeart, gainHearts, addMistake, clearMistake, recordSession, regenHearts, levelInfo,
} from "../store.js";

const PRAISE = ["Tepat!", "Mantap!", "Keren!", "Betul sekali!", "Hebat!", "Pintar!"];

/**
 * mode: "lesson" | "practice"
 * Returns a cleanup function.
 */
export function runSession(root, { mode, lesson = null, questions, intro = [], title }) {
  const isPractice = mode === "practice";
  const queue = [
    ...intro.map((card) => ({ kind: "intro", card })),
    ...questions.map((q) => ({ kind: "q", q, retry: false })),
  ];
  const total = queue.length;
  const stats = { done: 0, firstTry: 0, scored: 0, mistakes: 0, answered: 0, correct: 0, start: Date.now() };
  let comp = null;
  let phase = "answer"; // answer | checking | feedback | over
  let ready = false;

  if (questions.some((q) => q.type === "code")) preloadPython();

  /* ----- layout ----- */
  const fill = h("div", { class: "progress-fill" });
  const progress = h("div", { class: "progress", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(total), "aria-label": "Kemajuan pelajaran" }, fill);
  const heartsPill = isPractice
    ? h("div", { class: "pill pill-practice", title: "Latihan tidak mengurangi hati" }, h("span", { html: icon("dumbbell") }), h("b", {}, "Latihan"))
    : h("div", { class: "pill pill-hearts", "aria-label": "Hati" }, h("span", { html: icon("heart") }), h("b", {}, state.hearts));
  const closeBtn = h("button", { class: "icon-btn", type: "button", "aria-label": "Keluar dari pelajaran", onclick: exit, html: icon("x") });
  const body = h("main", { class: "session-body" });
  const foot = h("footer", { class: "session-foot" });
  const screen = h("div", { class: "session" },
    h("header", { class: "session-top" }, closeBtn, progress, heartsPill),
    body,
    foot);
  root.replaceChildren(screen);

  function updateProgress() {
    fill.style.width = `${(stats.done / total) * 100}%`;
    progress.setAttribute("aria-valuenow", String(stats.done));
  }

  function updateHearts(lost) {
    if (isPractice) return;
    heartsPill.querySelector("b").textContent = state.hearts;
    if (lost) {
      heartsPill.classList.remove("shake");
      void heartsPill.offsetWidth;
      heartsPill.classList.add("shake");
    }
  }

  /* ----- steps ----- */
  function next() {
    comp?.destroy?.();
    comp = null;
    if (!queue.length) return finish();
    const step = queue[0];
    phase = "answer";
    ready = false;
    body.scrollTop = 0;
    window.scrollTo(0, 0);
    if (step.kind === "intro") showIntro(step.card);
    else showQuestion(step);
  }

  function showIntro(card) {
    body.replaceChildren(h("article", { class: "intro-card enter" },
      h("p", { class: "q-kicker" }, h("span", { html: icon("lightbulb") }), "Konsep baru"),
      h("h2", { class: "intro-title" }, card.title),
      h("p", { class: "intro-text", html: fmt(card.text) }),
      card.code ? codeBlock(card.code) : null));
    const btn = h("button", { class: "btn btn-primary btn-block btn-lg", type: "button", onclick: () => {
      play("tap");
      queue.shift();
      stats.done++;
      updateProgress();
      next();
    } }, "Lanjut");
    foot.className = "session-foot";
    foot.replaceChildren(btn);
    btn.focus({ preventScroll: true });
  }

  function showQuestion(step) {
    const checkBtn = h("button", { class: "btn btn-primary btn-block btn-lg", type: "button", disabled: true, onclick: () => check(step) }, "Periksa");
    comp = createQuestion(step.q, {
      setReady(v) { ready = v; checkBtn.disabled = !v; },
      submit() { if (phase === "answer") check(step); },
      skip() { if (phase === "answer") finishStep(step, { skipped: true }); },
    });
    const wrap = h("div", { class: "q-wrap enter" }, step.retry ? h("p", { class: "retry-tag" }, h("span", { html: icon("refresh-cw") }), "Coba lagi soal sebelumnya") : null, comp.el);
    body.replaceChildren(wrap);
    foot.className = "session-foot";
    if (comp.autoSubmit) foot.replaceChildren(h("p", { class: "foot-hint" }, "Pasangkan semua item untuk lanjut"));
    else foot.replaceChildren(checkBtn);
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
    body.querySelector(".q-wrap")?.classList.add("locked");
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
      if (!step.retry) queue.push({ kind: "q", q, retry: true });
      else stats.done++;
      if (!isPractice) {
        loseHeart();
        updateHearts(true);
      }
      play("wrong");
      vibrate([30, 40, 30]);
    }
    save();
    updateProgress();
    showFeedback(result.correct ? "good" : "bad", result, q);
  }

  function showFeedback(kind, result, q) {
    const title = kind === "good" ? pick(PRAISE) : kind === "bad" ? "Kurang tepat" : "Soal dilewati";
    const iconName = kind === "good" ? "circle-check" : kind === "bad" ? "x" : "chevron-right";
    const outOfHearts = !isPractice && kind === "bad" && state.hearts <= 0;
    const cont = h("button", { class: `btn btn-block btn-lg ${kind === "bad" ? "btn-danger" : kind === "good" ? "btn-success" : "btn-primary"}`, type: "button",
      onclick: () => (outOfHearts ? noHearts() : next()) }, "Lanjut");
    const panel = h("div", { class: `feedback feedback-${kind}`, role: "status", "aria-live": "assertive" },
      h("div", { class: "feedback-head" },
        h("span", { class: "feedback-icon", html: icon(iconName) }),
        h("strong", { class: "feedback-title" }, title)),
      result.note ? h("p", { class: "feedback-note", html: fmt(result.note) }) : null,
      kind === "bad" && result.solutionHtml ? h("div", { class: "feedback-answer" }, h("span", { class: "feedback-label" }, "Jawaban benar"), h("div", { html: result.solutionHtml })) : null,
      kind === "bad" && q.explain ? h("p", { class: "feedback-explain", html: fmt(q.explain) }) : null,
      kind === "skip" ? h("p", { class: "feedback-note" }, "Tidak ada hati yang berkurang.") : null,
      cont);
    foot.className = `session-foot is-${kind}`;
    foot.replaceChildren(panel);
    cont.focus({ preventScroll: true });
  }

  function noHearts() {
    phase = "over";
    openSheet({
      title: "Hatimu habis",
      body: h("div", {},
        h("div", { class: "hearts-row" }, Array.from({ length: CONFIG.HEART_MAX }, () => h("span", { class: "heart-big empty", html: icon("heart") }))),
        h("p", { class: "sheet-text" }, `Ulangi soal yang salah di mode Latihan untuk mendapat hati, atau tunggu: 1 hati terisi tiap ${CONFIG.HEART_REFILL_MS / 60000} menit.`)),
      dismissible: false,
      actions: [
        { label: "Latihan sekarang", onClick: (c) => { c(); location.hash = "#/practice"; } },
        { label: "Kembali ke jalur", kind: "ghost", onClick: (c) => { c(); location.hash = "#/"; } },
      ],
    });
  }

  async function exit() {
    if (phase === "over") return (location.hash = "#/");
    const ok = await confirmDialog({
      title: "Keluar dari sesi?",
      text: isPractice ? "Latihan ini akan berhenti dan tidak memberi XP." : "Progres pelajaran ini akan hilang. Hati yang sudah berkurang tidak kembali.",
      confirmLabel: "Keluar",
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
    const xpNum = h("b", { class: "stat-value" }, "0");
    const lvl = levelInfo();
    const extras = [];
    if (changes.levelUp) extras.push(extra("medal", "violet", `Naik ke level ${changes.levelUp}!`, "Terus kumpulkan XP untuk level berikutnya."));
    if (changes.goalReached) extras.push(extra("target", "green", "Target harian tercapai", `${state.settings.dailyGoal} XP hari ini. Sampai jumpa besok!`));
    if (changes.streakExtended) extras.push(extra("flame", "orange", `Streak ${changes.streak} hari`, "Belajar lagi besok supaya streak tidak putus."));
    if (heartsGained > 0) extras.push(extra("heart", "red", `+${heartsGained} hati`, "Hadiah karena sudah berlatih."));
    badges.forEach((b) => extras.push(extra(b.icon, b.color, `Lencana baru: ${b.title}`, b.desc, true)));

    const done = h("button", { class: "btn btn-primary btn-block btn-lg", type: "button", onclick: () => (location.hash = isPractice ? "#/practice" : "#/") }, "Lanjutkan");
    body.replaceChildren(h("section", { class: "summary" },
      h("div", { class: `summary-hero ${perfect ? "is-perfect" : ""}`, html: icon(perfect ? "sparkles" : "trophy") }),
      h("h1", { class: "summary-title" }, isPractice ? "Latihan selesai!" : perfect ? "Sempurna!" : "Pelajaran selesai!"),
      h("p", { class: "summary-sub" }, title),
      h("div", { class: "summary-stats" },
        h("div", { class: "stat stat-xp" }, h("span", { class: "stat-label" }, "XP"), h("div", { class: "stat-row" }, h("span", { html: icon("zap") }), xpNum),
          bonus ? h("span", { class: "stat-note" }, `+${bonus} bonus sempurna`) : null),
        h("div", { class: "stat stat-acc" }, h("span", { class: "stat-label" }, "Akurasi"), h("div", { class: "stat-row" }, h("span", { html: icon("target") }), h("b", { class: "stat-value" }, `${accuracy}%`))),
        h("div", { class: "stat stat-time" }, h("span", { class: "stat-label" }, "Waktu"), h("div", { class: "stat-row" }, h("span", { html: icon("clock") }), h("b", { class: "stat-value" }, formatDuration(timeMs))))),
      h("div", { class: "level-line" },
        h("span", {}, `Level ${lvl.level}`),
        h("div", { class: "meter" }, h("div", { class: "meter-fill", style: { width: `${Math.round(lvl.progress * 100)}%` } })),
        h("span", { class: "muted" }, `${lvl.into}/${lvl.need} XP`)),
      extras.length ? h("ul", { class: "summary-extras" }, extras) : null));
    foot.className = "session-foot";
    foot.replaceChildren(done);
    fill.style.width = "100%";
    countUp(xpNum, xp);
    if (perfect || changes.levelUp || badges.length) confetti();
    if (badges.length) setTimeout(() => play("badge"), 600);
    done.focus({ preventScroll: true });
  }

  function extra(iconName, color, titleText, desc, isBadge = false) {
    return h("li", { class: `extra tone-${color} ${isBadge ? "is-badge" : ""}` },
      h("span", { class: "extra-icon", html: icon(iconName) }),
      h("div", {}, h("strong", {}, titleText), h("p", {}, desc)));
  }

  function countUp(el, to) {
    if (prefersReducedMotion()) { el.textContent = `+${to}`; return; }
    const start = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - start) / 700);
      el.textContent = `+${Math.round(to * (1 - Math.pow(1 - p, 3)))}`;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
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
