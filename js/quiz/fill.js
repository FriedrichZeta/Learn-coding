// Fill in the blank(s) in a line of code. Blanks are written as ___ in "code".
// With "options" the learner taps word chips; without, they type into the blank.
import { h, fmt, esc, shuffle } from "../util.js";
import { play } from "../sound.js";

const normalize = (s) => String(s).trim().replace(/\s+/g, "").replace(/'/g, '"');

export function createFill(q, ctx) {
  const parts = q.code.split("___");
  const blankCount = parts.length - 1;
  const values = Array(blankCount).fill(null); // for chips: { text, chip }
  const useBank = Array.isArray(q.options) && q.options.length > 0;
  const slots = [];
  const inputs = [];

  const pre = h("pre", { class: "code code-fill" });
  const code = h("code");
  pre.append(code);
  parts.forEach((part, i) => {
    code.append(document.createTextNode(part));
    if (i === blankCount) return;
    if (useBank) {
      const slot = h("button", { class: "slot", type: "button", "aria-label": `Kotak kosong ${i + 1}`, onclick: () => clearSlot(i) });
      slots.push(slot);
      code.append(slot);
    } else {
      const longest = Math.max(...q.answers[i].map((a) => a.length), 3);
      const input = h("input", {
        class: "slot-input",
        type: "text",
        autocapitalize: "off",
        autocomplete: "off",
        autocorrect: "off",
        spellcheck: "false",
        "aria-label": `Isian ${i + 1}`,
        style: { width: `${longest + 2}ch` },
        oninput: updateReady,
      });
      inputs.push(input);
      code.append(input);
    }
  });

  const bank = h("div", { class: "word-bank" });
  if (useBank) {
    shuffle(q.options).forEach((text) => {
      const chip = h("button", { class: "chip-word mono", type: "button", onclick: () => place(text, chip) }, text);
      bank.append(chip);
    });
  }

  function place(text, chip) {
    const i = values.findIndex((v) => v === null);
    if (i === -1) return;
    values[i] = { text, chip };
    chip.disabled = true;
    chip.classList.add("used");
    slots[i].textContent = text;
    slots[i].classList.add("filled", "pop");
    setTimeout(() => slots[i].classList.remove("pop"), 250);
    play("tap");
    updateReady();
  }

  function clearSlot(i) {
    const v = values[i];
    if (!v) return;
    v.chip.disabled = false;
    v.chip.classList.remove("used");
    values[i] = null;
    slots[i].textContent = "";
    slots[i].classList.remove("filled");
    updateReady();
  }

  function answersGiven() {
    return useBank ? values.map((v) => v?.text ?? "") : inputs.map((inp) => inp.value);
  }

  function updateReady() {
    ctx.setReady(answersGiven().every((a) => a.trim() !== ""));
  }

  const el = h("div", { class: "q q-fill" },
    h("h2", { class: "q-prompt", html: fmt(q.prompt || "Lengkapi kode berikut") }),
    pre,
    useBank ? h("p", { class: "q-help" }, "Ketuk kata untuk mengisi kotak. Ketuk kotak untuk menghapus.") : null,
    useBank ? bank : null);

  return {
    el,
    focus() { inputs[0]?.focus(); },
    check() {
      const given = answersGiven();
      const results = given.map((g, i) => q.answers[i].some((a) => normalize(a) === normalize(g)));
      results.forEach((ok, i) => (slots[i] || inputs[i]).classList.add(ok ? "is-right" : "is-wrong"));
      const correct = results.every(Boolean);
      const solved = parts.map((p, i) => esc(p) + (i < blankCount ? `<mark>${esc(q.answers[i][0])}</mark>` : "")).join("");
      return { correct, solutionHtml: correct ? null : `<pre class="code code-mini"><code>${solved}</code></pre>` };
    },
  };
}
