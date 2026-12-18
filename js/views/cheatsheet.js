// Cheat sheet (page pattern: Detail with section nav). Labelled search,
// a section nav (sticky column on wide screens, scroll row on phones),
// and each section as a framed list of snippets with a copy button.
import { h, highlight } from "../util.js";
import { icon } from "../icons.js";
import { toast } from "../ui.js";
import { loadCheatsheet } from "../content.js";

const TITLE = "Contekan Python";

export async function renderCheatsheet(root) {
  const head = () => h("header", { class: "page-head" },
    h("h1", { class: "page-title" }, TITLE),
    h("p", { class: "page-desc" }, "Sintaks yang sering dipakai, siap disalin. Penjelasan dalam Bahasa Indonesia, kode dalam bahasa Inggris."));

  // Skeleton only if loading takes longer than 100ms.
  const skeletonTimer = setTimeout(() => {
    root.replaceChildren(h("div", { class: "page", "aria-busy": "true" }, head(),
      h("div", { class: "frame skeleton-list" }, Array.from({ length: 4 }, () => h("div", { class: "skeleton-row" }, h("span", { class: "skeleton is-code" }), h("span", { class: "skeleton is-line" }))))));
  }, 100);

  let data;
  try {
    data = await loadCheatsheet();
  } catch {
    clearTimeout(skeletonTimer);
    root.replaceChildren(h("div", { class: "page" }, head(),
      h("div", { class: "frame empty" },
        h("h2", { class: "empty-title" }, "Contekan belum bisa dimuat"),
        h("p", { class: "empty-text" }, "Koneksi ke berkas contekan terputus. Coba muat lagi."),
        h("button", { class: "btn btn-primary", type: "button", onclick: () => renderCheatsheet(root) }, "Muat ulang contekan"))));
    return;
  }
  clearTimeout(skeletonTimer);
  if (!root.isConnected) return;

  const search = h("input", {
    class: "input search-input",
    type: "search",
    id: "cheat-search",
    autocomplete: "off",
    spellcheck: "false",
    placeholder: "mis. list, f-string, range",
    "aria-controls": "cheat-sections",
    oninput: () => filter(),
    onkeydown: (e) => { if (e.key === "Escape" && search.value) { e.stopPropagation(); clear(); } },
  });
  const clearBtn = h("button", { class: "icon-btn search-clear", type: "button", "aria-label": "Hapus pencarian", "data-tip": "Hapus pencarian", hidden: true, onclick: clear, html: icon("x") });
  const status = h("p", { class: "sr-only", role: "status", "aria-live": "polite" });

  const navButtons = [];
  const sections = data.sections.map((sec, si) => {
    const id = `cs-${si}`;
    const rows = sec.items.map((item) => h("li", { class: "cheat-row", dataset: { text: `${sec.title} ${item.code} ${item.note}`.toLowerCase() } },
      h("div", { class: "cheat-code" },
        h("pre", { class: "code" }, h("code", { html: highlight(item.code) })),
        h("button", { class: "icon-btn copy-btn", type: "button", "aria-label": `Salin kode: ${item.code.split("\n")[0]}`, "data-tip": "Salin kode", onclick: () => copy(item.code), html: icon("copy") })),
      h("p", { class: "cheat-note" }, item.note)));
    const el = h("section", { class: "cheat-section", id, "aria-labelledby": `${id}-t` },
      h("div", { class: "section-head" }, h("h2", { class: "section-title", id: `${id}-t` }, sec.title), h("span", { class: "count" }, rows.length)),
      h("ul", { class: "frame cheat-list" }, rows));
    const btn = h("button", { class: "toc-link", type: "button", onclick: () => {
      el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      el.querySelector(".section-title").focus({ preventScroll: true });
    } }, sec.title);
    el.querySelector(".section-title").tabIndex = -1;
    navButtons.push(btn);
    return { el, rows, btn, count: el.querySelector(".count") };
  });

  const empty = h("div", { class: "frame empty", hidden: true },
    h("span", { class: "empty-icon", "aria-hidden": "true", html: icon("search") }),
    h("h2", { class: "empty-title" }, "Tidak ada yang cocok"),
    h("p", { class: "empty-text" }),
    h("button", { class: "btn btn-ghost", type: "button", onclick: clear }, "Hapus pencarian"));

  function filter() {
    const term = search.value.trim().toLowerCase();
    clearBtn.hidden = !search.value;
    let total = 0;
    sections.forEach(({ el, rows, btn, count }) => {
      let visible = 0;
      rows.forEach((r) => {
        const show = !term || r.dataset.text.includes(term);
        r.hidden = !show;
        if (show) visible++;
      });
      el.hidden = visible === 0;
      btn.hidden = visible === 0;
      count.textContent = visible;
      total += visible;
    });
    empty.hidden = total > 0;
    empty.querySelector(".empty-text").textContent = `Tidak ada contekan untuk “${search.value.trim()}”. Coba kata lain, misalnya nama fungsi.`;
    status.textContent = term ? `${total} hasil` : "";
  }

  function clear() {
    search.value = "";
    filter();
    search.focus();
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast("Kode disalin");
    } catch {
      toast("Browser ini tidak mengizinkan salin otomatis. Pilih kodenya lalu salin manual.");
    }
  }

  root.replaceChildren(h("div", { class: "page page-wide" },
    head(),
    h("div", { class: "search-field" },
      h("label", { class: "field-label", for: "cheat-search" }, "Cari"),
      h("div", { class: "search-box" },
        h("span", { class: "search-icon", "aria-hidden": "true", html: icon("search") }),
        search,
        clearBtn)),
    status,
    h("div", { class: "doc-layout" },
      h("nav", { class: "toc", "aria-label": "Bagian contekan" }, h("p", { class: "toc-title" }, "Bagian"), h("div", { class: "toc-list" }, navButtons)),
      h("div", { class: "doc-body", id: "cheat-sections" }, empty, sections.map((s) => s.el)))));
}
