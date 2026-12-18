// Practice: replays questions answered wrong (and reviews finished lessons).
import { h, shuffle } from "../util.js";
import { icon } from "../icons.js";
import { state, CONFIG, regenHearts } from "../store.js";
import { getQuestion, reviewPool } from "../content.js";
import { runSession } from "./session.js";

/** Up to PRACTICE_SIZE questions: recent mistakes first, topped up with review. */
export function buildPracticeSet() {
  const size = CONFIG.PRACTICE_SIZE;
  const mistakes = [...state.mistakes].reverse().map((id) => getQuestion(id)?.q).filter(Boolean).slice(0, size);
  const chosen = new Set(mistakes.map((q) => q.id));
  const review = shuffle(reviewPool().filter((q) => !chosen.has(q.id))).slice(0, Math.max(0, size - mistakes.length));
  return { mistakes, questions: shuffle([...mistakes, ...review]) };
}

export function renderPractice(root) {
  regenHearts();
  const { mistakes, questions } = buildPracticeSet();
  const canPractice = questions.length > 0;

  root.replaceChildren(h("section", { class: "page" },
    h("h1", { class: "page-title" }, "Latihan"),
    h("p", { class: "page-lead" }, "Ulangi soal yang pernah salah sampai kamu menguasainya. Latihan tidak mengurangi hati."),
    h("div", { class: "practice-card" },
      h("div", { class: "practice-icon", html: icon("dumbbell") }),
      h("div", { class: "practice-info" },
        h("strong", {}, mistakes.length ? `${state.mistakes.length} soal perlu diulang` : canPractice ? "Tidak ada soal yang salah" : "Belum ada yang bisa dilatih"),
        h("p", {}, mistakes.length
          ? "Jawab dengan benar untuk menghapusnya dari daftar."
          : canPractice ? "Kamu tetap bisa mengulang soal acak dari pelajaran yang sudah selesai." : "Selesaikan pelajaran pertama dulu, lalu kembali ke sini.")),
      h("ul", { class: "reward-list" },
        h("li", {}, h("span", { html: icon("heart") }), `+${CONFIG.PRACTICE_HEARTS} hati`),
        h("li", {}, h("span", { html: icon("zap") }), `+${CONFIG.PRACTICE_XP} XP`),
        h("li", {}, h("span", { html: icon("list-ordered") }), `${questions.length} soal`)),
      canPractice
        ? h("a", { class: "btn btn-primary btn-block btn-lg", href: "#/practice/go" }, "Mulai latihan")
        : h("a", { class: "btn btn-primary btn-block btn-lg", href: "#/" }, "Ke jalur belajar")),
    h("p", { class: "muted small" }, `Hati: ${state.hearts}/${CONFIG.HEART_MAX}. Satu hati terisi otomatis tiap ${CONFIG.HEART_REFILL_MS / 60000} menit.`)));
}

export function startPractice(root) {
  const { questions } = buildPracticeSet();
  if (!questions.length) {
    location.hash = "#/practice";
    return null;
  }
  return runSession(root, { mode: "practice", questions, title: "Mengulang soal yang salah" });
}
