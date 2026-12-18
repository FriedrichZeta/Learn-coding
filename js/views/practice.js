// Practice (page pattern: Inbox / Activity feed). The questions you missed,
// newest first, with one action that replays them. Finished lessons top up
// the set with review questions.
import { h, shuffle } from "../util.js";
import { icon } from "../icons.js";
import { state, CONFIG, regenHearts } from "../store.js";
import { getQuestion, reviewPool } from "../content.js";
import { runSession, TYPE_LABEL } from "./session.js";

const TYPE_ICON = {
  mc: "list-ordered",
  tf: "circle-check",
  fill: "code-xml",
  order: "grip-vertical",
  match: "sparkles",
  bug: "bug",
  code: "terminal",
};

/** Up to PRACTICE_SIZE questions: recent mistakes first, topped up with review. */
export function buildPracticeSet() {
  const size = CONFIG.PRACTICE_SIZE;
  const mistakes = [...state.mistakes].reverse().map((id) => getQuestion(id)?.q).filter(Boolean).slice(0, size);
  const chosen = new Set(mistakes.map((q) => q.id));
  const review = shuffle(reviewPool().filter((q) => !chosen.has(q.id))).slice(0, Math.max(0, size - mistakes.length));
  return { mistakes, questions: shuffle([...mistakes, ...review]) };
}

/** One-line plain-text prompt for a question, for the feed. */
function promptText(q) {
  const raw = q.type === "tf" ? q.statement : q.type === "code" ? q.prompt : q.prompt || q.question || "";
  return String(raw || TYPE_LABEL[q.type]).replace(/`([^`]+)`/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1").split("\n")[0];
}

/** The code as one line, so two "what does this print" items can be told apart. */
function codePreview(code) {
  return code.split("\n").map((l) => l.trim()).filter(Boolean).join("; ");
}

export function renderPractice(root) {
  regenHearts();
  const { questions } = buildPracticeSet();
  const items = [...state.mistakes].reverse().map((id) => getQuestion(id)).filter(Boolean);
  const canPractice = questions.length > 0;
  const mins = CONFIG.HEART_REFILL_MS / 60000;

  const head = h("header", { class: "page-head has-action" },
    h("div", {},
      h("h1", { class: "page-title" }, "Latihan"),
      h("p", { class: "page-desc" }, "Ulangi soal yang pernah salah sampai kamu menguasainya. Latihan tidak mengurangi hati.")),
    canPractice ? h("a", { class: "btn btn-primary", href: "#/practice/go" }, h("span", { html: icon("play") }), "Mulai latihan") : null);

  const rewards = h("ul", { class: "facts", "aria-label": "Hadiah latihan" },
    h("li", {}, h("span", { html: icon("list-ordered") }), `${questions.length || CONFIG.PRACTICE_SIZE} soal per sesi`),
    h("li", {}, h("span", { html: icon("heart") }), `+${CONFIG.PRACTICE_HEARTS} hati`),
    h("li", {}, h("span", { html: icon("zap") }), `+${CONFIG.PRACTICE_XP} XP`));

  let feed;
  if (items.length) {
    feed = h("ol", { class: "frame feed" }, items.map(({ q, lesson }) =>
      h("li", { class: "feed-item" },
        h("span", { class: "feed-icon", "aria-hidden": "true", html: icon(TYPE_ICON[q.type] || "code-xml") }),
        h("span", { class: "feed-main" },
          h("span", { class: "feed-title" }, promptText(q)),
          q.code ? h("code", { class: "feed-code" }, codePreview(q.code)) : null,
          h("span", { class: "feed-meta" }, `${lesson?.title || "Pelajaran"} · ${TYPE_LABEL[q.type] || "Soal"}`)))));
  } else {
    feed = h("div", { class: "frame empty" },
      h("span", { class: "empty-icon", "aria-hidden": "true", html: icon(canPractice ? "circle-check" : "book-open") }),
      h("h2", { class: "empty-title" }, canPractice ? "Tidak ada soal yang salah" : "Belum ada yang bisa dilatih"),
      h("p", { class: "empty-text" }, canPractice
        ? "Kamu tetap bisa berlatih dengan soal acak dari pelajaran yang sudah selesai untuk menjaga ingatan."
        : "Soal yang salah di pelajaran akan muncul di sini supaya bisa kamu ulangi."),
      canPractice
        ? h("a", { class: "btn btn-ghost", href: "#/practice/go" }, "Latihan soal acak")
        : h("a", { class: "btn btn-primary", href: "#/" }, "Mulai pelajaran pertama"));
  }

  root.replaceChildren(h("div", { class: "page" },
    head,
    rewards,
    h("section", { class: "section", "aria-labelledby": "feed-title" },
      h("div", { class: "section-head" },
        h("h2", { class: "section-title", id: "feed-title" }, "Perlu diulang"),
        items.length ? h("span", { class: "count" }, items.length) : null),
      feed),
    h("p", { class: "page-note" }, `Hati: ${state.hearts} dari ${CONFIG.HEART_MAX}. Satu hati terisi otomatis tiap ${mins} menit.`)));
}

export function startPractice(root) {
  const { questions } = buildPracticeSet();
  if (!questions.length) {
    location.hash = "#/practice";
    return null;
  }
  return runSession(root, { mode: "practice", questions, title: "Mengulang soal" });
}
