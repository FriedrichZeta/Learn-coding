// Match terms (left) to meanings (right). Tap one on each side to pair them.
// The question checks itself once every pair is found; any wrong pairing
// along the way makes the answer count as a mistake.
import { h, fmt, esc, shuffle, vibrate } from "../util.js";
import { play } from "../sound.js";

export function createMatch(q, ctx) {
  const pairs = q.pairs.map(([term, meaning], i) => ({ term, meaning, i }));
  let mistakes = 0;
  let found = 0;
  let selected = null; // { side, i, btn }

  const makeBtn = (side, p) =>
    h("button", {
      class: `match-item ${side === "L" ? "mono" : ""}`,
      type: "button",
      dataset: { side, i: p.i },
      onclick: (e) => choose(side, p.i, e.currentTarget),
    }, side === "L" ? p.term : p.meaning);

  const left = h("div", { class: "match-col" }, shuffle(pairs).map((p) => makeBtn("L", p)));
  const right = h("div", { class: "match-col" }, shuffle(pairs).map((p) => makeBtn("R", p)));

  function choose(side, i, btn) {
    if (btn.classList.contains("matched")) return;
    if (!selected || selected.side === side) {
      selected?.btn.classList.remove("selected");
      if (selected?.btn === btn) { selected = null; return; }
      selected = { side, i, btn };
      btn.classList.add("selected");
      play("tap");
      return;
    }
    const a = selected.btn;
    selected = null;
    a.classList.remove("selected");
    if (Number(a.dataset.i) === i) {
      [a, btn].forEach((b) => { b.classList.add("matched"); b.disabled = true; });
      found++;
      play("match");
      if (found === pairs.length) setTimeout(() => ctx.submit(), 350);
    } else {
      mistakes++;
      [a, btn].forEach((b) => {
        b.classList.add("mismatch");
        setTimeout(() => b.classList.remove("mismatch"), 450);
      });
      play("wrong");
      vibrate(40);
    }
  }

  const el = h("div", { class: "q q-match" },
    h("h2", { class: "q-prompt", html: fmt(q.prompt || "Pasangkan yang cocok") }),
    h("div", { class: "match-grid" }, left, right));

  return {
    el,
    autoSubmit: true,
    check() {
      const correct = mistakes === 0;
      const list = q.pairs.map(([t, m]) => `<li><code>${esc(t)}</code> → ${esc(m)}</li>`).join("");
      return {
        correct,
        note: correct ? null : `Semua pasangan ketemu, tapi ada ${mistakes} kali salah pasang.`,
        solutionHtml: correct ? null : `<ul class="pair-list">${list}</ul>`,
      };
    },
  };
}
