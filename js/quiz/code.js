// Write a short piece of code, run it with Pyodide, and compare the output.
import { h, fmt, esc } from "../util.js";
import { icon } from "../icons.js";
import { runPython, preloadPython, pythonStatus, onPythonStatus, errorHint, sameOutput } from "../python.js";

const SYMBOLS = ["(", ")", "\"", "'", ":", "=", "+", "-", "*", "/", "%", "#", "[", "]", "_", ",", "."];

export function createCode(q, ctx) {
  const editor = h("textarea", {
    class: "editor",
    rows: "4",
    autocapitalize: "off",
    autocomplete: "off",
    autocorrect: "off",
    spellcheck: "false",
    id: `editor-${q.id}`,
  });
  editor.value = q.starter || "";

  const consoleEl = h("pre", { class: "console console-out", "aria-live": "polite" });
  const consoleWrap = h("div", { class: "run-output", hidden: true }, h("span", { class: "expected-label" }, "Output kamu"), consoleEl);
  const statusEl = h("p", { class: "py-status" });
  const runLabel = h("span", {}, "Jalankan kode");
  const runBtn = h("button", { class: "btn btn-ghost btn-run", type: "button", onclick: () => run() },
    h("span", { html: icon("play") }), runLabel);

  let lastRun = null; // { code, result }
  let running = false;

  const autosize = () => {
    editor.style.height = "auto";
    editor.style.height = `${Math.max(editor.scrollHeight, 96)}px`;
  };

  function insert(text) {
    const { selectionStart: s, selectionEnd: e, value } = editor;
    editor.value = value.slice(0, s) + text + value.slice(e);
    editor.selectionStart = editor.selectionEnd = s + text.length;
    editor.focus();
    onInput();
  }

  function onInput() {
    autosize();
    ctx.setReady(editor.value.trim() !== "");
  }

  editor.addEventListener("input", onInput);
  editor.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && !e.shiftKey) {
      e.preventDefault();
      insert("    ");
    } else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
      // Keep the indentation of the current line.
      const before = editor.value.slice(0, editor.selectionStart);
      const current = before.split("\n").pop();
      let indent = current.match(/^\s*/)[0];
      if (current.trimEnd().endsWith(":")) indent += "    ";
      e.preventDefault();
      insert("\n" + indent);
    }
  });

  const symbolBar = h("div", { class: "symbol-bar", role: "toolbar", "aria-label": "Sisipkan simbol" },
    h("button", { type: "button", class: "sym", "aria-label": "Sisipkan indentasi", onmousedown: (e) => e.preventDefault(), onclick: () => insert("    ") }, "⇥"),
    SYMBOLS.map((s) => h("button", { type: "button", class: "sym", onmousedown: (e) => e.preventDefault(), onclick: () => insert(s) }, s)));

  function showStatus(s) {
    statusEl.textContent = s === "loading" ? "Menyiapkan Python… (pertama kali butuh beberapa detik)"
      : s === "error" ? "Python belum bisa dimuat. Periksa koneksi internet, lalu muat ulang Python."
      : "";
    statusEl.className = `py-status is-${s}`;
    errorActions.hidden = s !== "error";
  }
  const errorActions = h("div", { class: "py-actions", hidden: true },
    h("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => preloadPython() }, "Muat ulang Python"),
    h("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => ctx.skip() }, "Lewati soal ini"));
  const offStatus = onPythonStatus(showStatus);
  showStatus(pythonStatus());
  preloadPython();

  async function run() {
    if (running) return lastRun?.result;
    const code = editor.value;
    if (!code.trim()) return null;
    running = true;
    runBtn.disabled = true;
    runLabel.textContent = "Menjalankan…";
    consoleWrap.hidden = false;
    consoleEl.className = "console console-out is-running";
    consoleEl.textContent = "Menjalankan…";
    const result = await runPython(code, { stdin: q.stdin });
    running = false;
    runBtn.disabled = false;
    runLabel.textContent = "Jalankan kode";
    lastRun = { code, result };
    renderResult(result);
    consoleWrap.scrollIntoView({ block: "nearest", behavior: "smooth" });
    return result;
  }

  function renderResult({ stdout, error }) {
    consoleEl.className = `console console-out ${error ? "has-error" : ""}`;
    consoleEl.innerHTML = "";
    if (stdout) consoleEl.append(stdout);
    if (error) {
      const where = error.line ? ` (baris ${error.line})` : "";
      consoleEl.append(h("span", { class: "err" }, `${stdout ? "\n" : ""}${error.type}${where}: ${error.message}`));
      const hint = errorHint(error.type);
      if (hint) consoleEl.append(h("span", { class: "err-hint" }, `\n${hint}`));
    }
    if (!stdout && !error) consoleEl.append(h("span", { class: "muted" }, "(tidak ada output)"));
  }

  const el = h("div", { class: "q q-code" },
    h("h2", { class: "q-prompt", html: fmt(q.prompt) }),
    q.expectedOutput != null
      ? h("div", { class: "expected" }, h("span", { class: "expected-label" }, "Output yang diharapkan"), h("pre", { class: "console" }, q.expectedOutput))
      : null,
    h("label", { class: "field-label", for: `editor-${q.id}` }, "Kode kamu"),
    h("div", { class: "editor-wrap" }, editor, symbolBar),
    h("div", { class: "run-row" }, runBtn, q.hint ? h("details", { class: "hint" }, h("summary", {}, "Petunjuk"), h("p", { html: fmt(q.hint) })) : null),
    statusEl,
    errorActions,
    consoleWrap);

  requestAnimationFrame(autosize);
  if (editor.value.trim()) ctx.setReady(true);

  return {
    el,
    keepEnter: true,
    focus() { editor.focus({ preventScroll: true }); },
    lock() { editor.readOnly = true; runBtn.disabled = true; symbolBar.classList.add("is-locked"); },
    destroy() { offStatus(); },
    async check() {
      const code = editor.value;
      const result = lastRun && lastRun.code === code ? lastRun.result : await run();
      if (!result) return { correct: false };
      if (result.loadFailed) return { skipped: true };
      const missing = (q.mustInclude || []).filter((t) => !code.includes(t));
      const outputOk = !result.error && sameOutput(result.stdout, q.expectedOutput ?? "");
      const correct = outputOk && missing.length === 0;
      let note = null;
      if (result.error) note = "Kodenya error. Lihat pesan di bawah editor.";
      else if (!outputOk) note = "Outputnya belum sama dengan yang diharapkan.";
      else if (missing.length) note = `Outputnya benar, tapi gunakan ${missing.map((m) => `\`${m}\``).join(", ")} di kodemu.`;
      return {
        correct,
        note,
        solutionHtml: correct || !q.solution ? null : `<pre class="code code-mini"><code>${esc(q.solution)}</code></pre>`,
      };
    },
  };
}
