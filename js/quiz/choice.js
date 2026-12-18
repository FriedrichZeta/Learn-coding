// Multiple choice ("mc") and true/false ("tf") questions.
import { h, fmt, esc, shuffle, codeBlock } from "../util.js";
import { play } from "../sound.js";

function optionList(options, ctx, onPick) {
  const list = h("div", { class: "options", role: "radiogroup" });
  options.forEach((opt, i) => {
    const btn = h("button", {
      class: "option",
      type: "button",
      role: "radio",
      "aria-checked": "false",
      dataset: { i },
      onclick: () => {
        list.querySelectorAll(".option").forEach((b) => { b.classList.remove("selected"); b.setAttribute("aria-checked", "false"); });
        btn.classList.add("selected");
        btn.setAttribute("aria-checked", "true");
        play("tap");
        onPick(opt, i);
        ctx.setReady(true);
      },
    },
      h("span", { class: "option-key" }, String(i + 1)),
      h("span", { class: `option-text ${opt.mono ? "mono" : ""}`, html: opt.html }));
    list.append(btn);
  });
  return list;
}

/** After checking, colour the picked option and the right one. */
function markOptions(list, rightIdx, pickedIdx) {
  const btns = list.querySelectorAll(".option");
  btns[rightIdx]?.classList.add("is-right");
  if (pickedIdx !== rightIdx) btns[pickedIdx]?.classList.add("is-wrong");
}

/** Number keys 1-9 choose an option. */
function keyShortcuts(list) {
  return (e) => {
    const n = Number(e.key);
    if (n >= 1 && n <= 9) list.querySelectorAll(".option")[n - 1]?.click();
  };
}

export function createMC(q, ctx) {
  const looksLikeCode = (s) => /[()"'=<>[\]]/.test(s) || /^-?[\d.]+$/.test(s.trim());
  const opts = shuffle(q.options.map((text, index) => ({ index, html: esc(text), mono: looksLikeCode(text), text })));
  let picked = null;
  const list = optionList(opts, ctx, (o) => (picked = o));
  const shownIndex = (orig) => opts.findIndex((o) => o.index === orig);
  const el = h("div", { class: "q q-mc" },
    h("h2", { class: "q-prompt", html: fmt(q.prompt) }),
    q.code ? codeBlock(q.code) : null,
    list);
  return {
    el,
    onKey: keyShortcuts(list),
    check() {
      const correct = picked.index === q.answer;
      markOptions(list, shownIndex(q.answer), shownIndex(picked.index));
      return { correct, solutionHtml: correct ? null : `<code>${esc(q.options[q.answer])}</code>` };
    },
  };
}

export function createTF(q, ctx) {
  let picked = null;
  const opts = [
    { value: true, html: "Benar" },
    { value: false, html: "Salah" },
  ];
  const list = optionList(opts, ctx, (o) => (picked = o.value));
  list.classList.add("options-tf");
  const el = h("div", { class: "q q-tf" },
    h("p", { class: "q-kicker" }, "Benar atau salah?"),
    h("h2", { class: "q-prompt", html: fmt(q.statement) }),
    q.code ? codeBlock(q.code) : null,
    list);
  return {
    el,
    onKey: keyShortcuts(list),
    check() {
      const correct = picked === q.answer;
      markOptions(list, q.answer ? 0 : 1, picked ? 0 : 1);
      return { correct, solutionHtml: correct ? null : `Pernyataan ini <strong>${q.answer ? "benar" : "salah"}</strong>.` };
    },
  };
}
