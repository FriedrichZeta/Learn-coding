// Main-thread side of the Python runner. Loads Pyodide lazily in a worker.

// Pinned Pyodide build served by the jsDelivr CDN. Change the version here to upgrade.
// To self-host Pyodide, set window.SANCA_CONFIG = { pyodideUrl: "path/to/pyodide/" }
// in index.html before the app script.
export const PYODIDE_URL = new URL(window.SANCA_CONFIG?.pyodideUrl || "https://cdn.jsdelivr.net/npm/pyodide@314.0.8/", location.href).href;

const RUN_TIMEOUT_MS = 6000;
const LOAD_TIMEOUT_MS = 90000;

let worker = null;
let readyPromise = null;
let nextId = 1;
const pending = new Map();
const statusListeners = new Set();
let status = "idle"; // idle | loading | ready | error

function setStatus(s) {
  status = s;
  statusListeners.forEach((fn) => fn(s));
}

export const pythonStatus = () => status;
export function onPythonStatus(fn) {
  statusListeners.add(fn);
  return () => statusListeners.delete(fn);
}

function spawn() {
  worker = new Worker(new URL("./py-worker.js", import.meta.url), { type: "module" });
  worker.onmessage = (e) => {
    const p = pending.get(e.data.id);
    if (!p) return;
    pending.delete(e.data.id);
    clearTimeout(p.timer);
    p.resolve(e.data);
  };
  worker.onerror = (e) => {
    pending.forEach((p) => { clearTimeout(p.timer); p.resolve({ ok: false, loadError: e.message || "worker error" }); });
    pending.clear();
  };
}

function send(msg, timeout) {
  return new Promise((resolve) => {
    const id = nextId++;
    const timer = setTimeout(() => {
      pending.delete(id);
      resolve({ ok: false, timeout: true });
    }, timeout);
    pending.set(id, { resolve, timer });
    worker.postMessage({ ...msg, id, indexURL: PYODIDE_URL });
  });
}

/** Start downloading Python in the background. Safe to call many times. */
export function preloadPython() {
  if (readyPromise) return readyPromise;
  if (!worker) spawn();
  setStatus("loading");
  readyPromise = send({ type: "init" }, LOAD_TIMEOUT_MS).then((res) => {
    if (res.ok) {
      setStatus("ready");
      return true;
    }
    setStatus("error");
    readyPromise = null;
    worker?.terminate();
    worker = null;
    return false;
  });
  return readyPromise;
}

/**
 * Run code. Resolves to { stdout, error } where error is null or
 * { type, message, line }. Never rejects.
 */
export async function runPython(code, { stdin } = {}) {
  const ok = await preloadPython();
  if (!ok) return { stdout: "", error: { type: "LoadError", message: "Python belum bisa dimuat.", line: null }, loadFailed: true };
  const res = await send({ type: "run", code, stdin }, RUN_TIMEOUT_MS);
  if (res.timeout) {
    // Kill the stuck worker and start a fresh one for next time.
    worker.terminate();
    worker = null;
    readyPromise = null;
    preloadPython();
    return { stdout: "", error: { type: "Timeout", message: "Kode berjalan terlalu lama (mungkin ada perulangan tanpa akhir).", line: null } };
  }
  if (!res.ok) return { stdout: "", error: { type: "LoadError", message: res.loadError || "Python gagal dimuat.", line: null }, loadFailed: true };
  return { stdout: res.stdout, error: res.error };
}

const HINTS = {
  NameError: "Ada nama yang belum dibuat atau salah ketik. Cek ejaan dan huruf besar-kecil.",
  SyntaxError: "Penulisan kode tidak sesuai aturan Python. Cek tanda kutip, kurung, dan titik dua.",
  IndentationError: "Spasi di awal baris tidak sesuai.",
  TypeError: "Operasi dipakai pada tipe data yang tidak cocok, misalnya string + angka.",
  ZeroDivisionError: "Tidak bisa membagi dengan nol.",
  ValueError: "Nilainya tidak bisa diubah ke tipe yang diminta.",
  EOFError: "Soal ini tidak memakai input(). Hapus input() dari kodemu.",
};

export function errorHint(type) {
  return HINTS[type] || "";
}

/** Compare program output with the expected text, ignoring trailing spaces and blank lines at the end. */
export function sameOutput(actual, expected) {
  const norm = (s) => String(s).replace(/\r/g, "").split("\n").map((l) => l.trimEnd()).join("\n").trim();
  return norm(actual) === norm(expected);
}
