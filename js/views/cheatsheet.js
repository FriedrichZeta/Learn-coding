// Python cheat sheet with search and a copy button per snippet.
import { h, highlight } from "../util.js";
import { icon } from "../icons.js";
import { toast } from "../ui.js";
import { loadCheatsheet } from "../content.js";

export async function renderCheatsheet(root) {
  root.replaceChildren(h("section", { class: "page" }, h("h1", { class: "page-title" }, "Contekan Python"), h("p", { class: "muted" }, "Memuat…")));
  let data;
  try {
    data = await loadCheatsheet();
  } catch {
    root.replaceChildren(h("section", { class: "page" }, h("h1", { class: "page-title" }, "Contekan Python"),
      h("p", {}, "Contekan belum bisa dimuat. Muat ulang halaman untuk mencoba lagi.")));
    return;
  }

  const search = h("input", {
    class: "search",
    type: "search",
    id: "cheat-search",
    placeholder: "contoh: list, f-string, range",
    autocomplete: "off",
    oninput: () => filter(search.value),
  });
  const empty = h("p", { class: "muted", hidden: true }, "Tidak ada yang cocok. Coba kata lain.");
  const sections = data.sections.map((sec) => {
    const items = sec.items.map((item) => {
      const card = h("div", { class: "cheat-item", dataset: { text: `${sec.title} ${item.code} ${item.note}`.toLowerCase() } },
        h("div", { class: "cheat-code" },
          h("pre", { class: "code" }, h("code", { html: highlight(item.code) })),
          h("button", { class: "icon-btn copy-btn", type: "button", "aria-label": "Salin kode", title: "Salin", onclick: () => copy(item.code), html: icon("copy") })),
        h("p", { class: "cheat-note" }, item.note));
      return card;
    });
    const el = h("section", { class: "cheat-section" }, h("h2", {}, sec.title), items);
    return { el, items };
  });

  function filter(q) {
    const term = q.trim().toLowerCase();
    let any = false;
    sections.forEach(({ el, items }) => {
      let visible = 0;
      items.forEach((it) => {
        const show = !term || it.dataset.text.includes(term);
        it.hidden = !show;
        if (show) visible++;
      });
      el.hidden = visible === 0;
      if (visible) any = true;
    });
    empty.hidden = any;
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast("Kode disalin");
    } catch {
      toast("Tidak bisa menyalin di browser ini");
    }
  }

  root.replaceChildren(h("section", { class: "page" },
    h("h1", { class: "page-title" }, "Contekan Python"),
    h("p", { class: "page-lead" }, "Ringkasan sintaks yang sering dipakai. Penjelasan dalam Bahasa Indonesia, kode tetap dalam bahasa Inggris."),
    h("label", { class: "field-label", for: "cheat-search" }, "Cari"),
    search,
    empty,
    sections.map((s) => s.el)));
}
