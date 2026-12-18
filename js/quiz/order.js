// Arrange code lines in the right order. Drag with mouse or finger (pointer
// events), or focus a line and use the arrow keys.
import { h, fmt, esc, shuffle, highlight } from "../util.js";
import { icon } from "../icons.js";
import { play } from "../sound.js";

function shuffledNotSolved(lines) {
  if (lines.length < 2) return [...lines];
  for (let tries = 0; tries < 20; tries++) {
    const s = shuffle(lines);
    if (s.some((l, i) => l !== lines[i])) return s;
  }
  return [...lines].reverse();
}

export function createOrder(q, ctx) {
  const list = h("ol", { class: "sortable", "aria-label": "Baris kode, urutkan dari atas ke bawah" });
  const items = shuffledNotSolved(q.lines).map((line) =>
    h("li", { class: "sort-item", tabindex: "0", dataset: { line } },
      h("span", { class: "grip", html: icon("grip-vertical") }),
      h("code", { class: "sort-code", html: highlight(line) })));
  list.append(...items);

  let moved = false;
  const markMoved = () => {
    if (!moved) { moved = true; ctx.setReady(true); }
  };

  /* ----- pointer drag ----- */
  let drag = null;

  list.addEventListener("pointerdown", (e) => {
    const item = e.target.closest(".sort-item");
    if (!item || list.classList.contains("locked")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    const all = [...list.children];
    const rects = all.map((el) => el.getBoundingClientRect());
    const from = all.indexOf(item);
    const gap = rects.length > 1 ? rects[1].top - rects[0].bottom : 8;
    drag = { item, all, rects, from, to: from, startY: e.clientY, shift: rects[from].height + gap, id: e.pointerId };
    item.setPointerCapture(e.pointerId);
    item.classList.add("dragging");
    list.classList.add("is-sorting");
    item.focus({ preventScroll: true });
  });

  list.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { item, all, rects, from } = drag;
    // Keep the dragged item inside the list.
    const min = rects[0].top - rects[from].top;
    const max = rects[rects.length - 1].bottom - rects[from].bottom;
    const dy = Math.max(min, Math.min(max, e.clientY - drag.startY));
    item.style.transform = `translateY(${dy}px)`;
    const center = rects[from].top + rects[from].height / 2 + dy;
    let to = 0;
    all.forEach((el, i) => {
      if (i === from) return;
      if (rects[i].top + rects[i].height / 2 < center) to++;
    });
    if (to !== drag.to) play("tap");
    drag.to = to;
    all.forEach((el, i) => {
      if (i === from) return;
      let shift = 0;
      if (from < to && i > from && i <= to) shift = -drag.shift;
      if (from > to && i >= to && i < from) shift = drag.shift;
      el.style.transform = shift ? `translateY(${shift}px)` : "";
    });
  });

  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { item, all, from, to } = drag;
    drag = null;
    list.classList.add("no-anim");
    all.forEach((el) => (el.style.transform = ""));
    item.classList.remove("dragging");
    list.classList.remove("is-sorting");
    if (to !== from) {
      const rest = all.filter((el) => el !== item);
      rest.splice(to, 0, item);
      list.append(...rest);
      markMoved();
    }
    requestAnimationFrame(() => list.classList.remove("no-anim"));
  };
  list.addEventListener("pointerup", endDrag);
  list.addEventListener("pointercancel", endDrag);

  /* ----- keyboard ----- */
  list.addEventListener("keydown", (e) => {
    const item = e.target.closest(".sort-item");
    if (!item || list.classList.contains("locked")) return;
    if (e.key === "ArrowUp" && item.previousElementSibling) {
      e.preventDefault();
      list.insertBefore(item, item.previousElementSibling);
    } else if (e.key === "ArrowDown" && item.nextElementSibling) {
      e.preventDefault();
      list.insertBefore(item.nextElementSibling, item);
    } else return;
    item.focus();
    play("tap");
    markMoved();
  });

  const el = h("div", { class: "q q-order" },
    h("h2", { class: "q-prompt", html: fmt(q.prompt || "Susun kode dengan urutan yang benar") }),
    q.output ? h("div", { class: "expected" }, h("span", { class: "expected-label" }, "Output"), h("pre", { class: "console" }, q.output)) : null,
    h("p", { class: "q-help" }, "Seret baris kode ke urutan yang benar. Dengan keyboard: pilih baris, lalu tekan ↑ atau ↓."),
    list);

  return {
    el,
    lock() { list.classList.add("locked"); },
    check() {
      const current = [...list.children].map((li) => li.dataset.line);
      [...list.children].forEach((li, i) => li.classList.add(li.dataset.line === q.lines[i] ? "is-right" : "is-wrong"));
      const correct = current.every((l, i) => l === q.lines[i]);
      return { correct, solutionHtml: correct ? null : `<pre class="code code-mini"><code>${esc(q.lines.join("\n"))}</code></pre>` };
    },
  };
}
