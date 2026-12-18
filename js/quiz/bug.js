// Find and fix the bug: tap the broken line, then pick the fix.
// "bugLine" is 1-based (the first line is 1).
import { h, fmt, esc, shuffle, highlight } from "../util.js";
import { play } from "../sound.js";

export function createBug(q, ctx) {
  const lines = q.code.split("\n");
  let line = null;
  let fix = null;

  const codeEl = h("div", { class: "bug-code", role: "radiogroup", "aria-label": "Baris kode" });
  lines.forEach((text, i) => {
    const btn = h("button", {
      class: "bug-line",
      type: "button",
      role: "radio",
      "aria-checked": "false",
      onclick: () => {
        codeEl.querySelectorAll(".bug-line").forEach((b) => { b.classList.remove("selected"); b.setAttribute("aria-checked", "false"); });
        btn.classList.add("selected");
        btn.setAttribute("aria-checked", "true");
        line = i + 1;
        play("tap");
        fixesWrap.hidden = false;
        fixesWrap.classList.add("reveal");
        update();
      },
    }, h("span", { class: "ln" }, String(i + 1)), h("code", { html: highlight(text) || " " }));
    codeEl.append(btn);
  });

  const fixes = h("div", { class: "options", role: "radiogroup" });
  shuffle(q.fixes.map((text, index) => ({ text, index }))).forEach((f, i) => {
    const btn = h("button", {
      class: "option",
      type: "button",
      role: "radio",
      dataset: { index: f.index },
      onclick: () => {
        fixes.querySelectorAll(".option").forEach((b) => b.classList.remove("selected"));
        btn.classList.add("selected");
        fix = f.index;
        play("tap");
        update();
      },
    }, h("span", { class: "option-key" }, String(i + 1)), h("span", { class: "option-text mono", html: esc(f.text) }));
    fixes.append(btn);
  });

  const fixesWrap = h("div", { class: "bug-fixes", hidden: true },
    h("p", { class: "step-label" }, h("span", { class: "step-num" }, "2"), "Pilih perbaikan untuk baris itu"),
    fixes);

  function update() {
    ctx.setReady(line !== null && fix !== null);
  }

  const el = h("div", { class: "q q-bug" },
    h("h2", { class: "q-prompt", html: fmt(q.prompt || "Temukan dan perbaiki bug") }),
    h("p", { class: "step-label" }, h("span", { class: "step-num" }, "1"), "Ketuk baris yang salah"),
    codeEl,
    fixesWrap);

  return {
    el,
    onKey(e) {
      const n = Number(e.key);
      if (!fixesWrap.hidden && n >= 1 && n <= 9) fixes.querySelectorAll(".option")[n - 1]?.click();
    },
    check() {
      const lineOk = line === q.bugLine;
      const fixOk = fix === q.answer;
      const lineBtns = codeEl.querySelectorAll(".bug-line");
      const correct = lineOk && fixOk;
      lineBtns[q.bugLine - 1]?.classList.add(correct ? "is-fixed" : "is-bug");
      if (correct) {
        const fixed = lineBtns[q.bugLine - 1]?.querySelector("code");
        if (fixed) fixed.innerHTML = highlight(q.fixes[q.answer]);
      }
      fixes.querySelectorAll(".option").forEach((b) => {
        const idx = Number(b.dataset.index);
        if (idx === q.answer && lineOk) b.classList.add("is-right");
        else if (idx === fix) b.classList.add("is-wrong");
      });
      return {
        correct,
        note: correct ? null : lineOk ? "Barisnya sudah tepat, tapi perbaikannya belum." : `Bug-nya ada di baris ${q.bugLine}.`,
        solutionHtml: correct ? null : `Baris ${q.bugLine}: <code>${esc(q.fixes[q.answer])}</code>`,
      };
    },
  };
}
