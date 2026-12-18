// Module Web Worker that runs Python with Pyodide, so a slow or endless
// program never freezes the page (the main thread can terminate this worker).

let pyodide = null;
let ready = null;

function init(indexURL) {
  if (!ready) {
    ready = (async () => {
      const { loadPyodide } = await import(indexURL + "pyodide.mjs");
      pyodide = await loadPyodide({ indexURL });
    })();
    ready.catch(() => { ready = null; });
  }
  return ready;
}

function makeWriter(sink) {
  const dec = new TextDecoder();
  return {
    write(buf) {
      sink.text += dec.decode(buf, { stream: true });
      return buf.length;
    },
  };
}

/** Turn a Pyodide traceback into { type, message, line } about the user's code. */
function parseError(err) {
  const text = String(err && err.message ? err.message : err);
  const lines = text.trim().split("\n");
  const last = lines[lines.length - 1] || text;
  const m = last.match(/^(\w+(?:Error|Exception|Interrupt)?):?\s*(.*)$/);
  let line = null;
  for (const l of lines) {
    const lm = l.match(/File "<exec>", line (\d+)/);
    if (lm) line = Number(lm[1]);
  }
  return { type: m ? m[1] : "Error", message: m ? m[2] : last, line };
}

self.onmessage = async (e) => {
  const { id, type, code, stdin, indexURL } = e.data;
  try {
    await init(indexURL);
  } catch (err) {
    self.postMessage({ id, ok: false, loadError: String(err) });
    return;
  }
  if (type === "init") {
    self.postMessage({ id, ok: true });
    return;
  }

  const out = { text: "" };
  pyodide.setStdout(makeWriter(out));
  pyodide.setStderr(makeWriter(out));
  if (typeof stdin === "string") {
    const lines = stdin.split("\n");
    let i = 0;
    pyodide.setStdin({ stdin: () => (i < lines.length ? lines[i++] : null) });
  } else {
    pyodide.setStdin({ error: true });
  }

  let error = null;
  const globals = pyodide.globals.get("dict")();
  try {
    await pyodide.runPythonAsync(code, { globals });
  } catch (err) {
    error = parseError(err);
  } finally {
    globals.destroy();
  }
  self.postMessage({ id, ok: true, stdout: out.text, error });
};
