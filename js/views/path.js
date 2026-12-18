// Home screen: the vertical learning path of units and lessons.
import { h, fmt } from "../util.js";
import { icon } from "../icons.js";
import { play } from "../sound.js";
import { toast, showHeartsSheet } from "../ui.js";
import { state, todayXP, regenHearts } from "../store.js";
import { units, isDone, isUnlocked, currentLesson, unitProgress, isUnitUnlocked } from "../content.js";

export function renderPath(root) {
  const current = currentLesson();
  let openId = current?.id || null;

  const goal = state.settings.dailyGoal;
  const xp = todayXP();
  const goalPct = Math.min(100, Math.round((xp / goal) * 100));

  const intro = h("section", { class: "home-head" },
    h("div", { class: "goal-card" },
      h("div", { class: "goal-text" },
        h("span", { class: "eyebrow" }, "Target harian"),
        h("strong", {}, xp >= goal ? "Tercapai! Keren." : `${xp} / ${goal} XP`)),
      h("div", { class: "goal-meter", "aria-hidden": "true" }, h("div", { class: "goal-fill", style: { width: `${goalPct}%` } }))),
    state.mistakes.length
      ? h("a", { class: "practice-cta", href: "#/practice" },
          h("span", { class: "cta-icon", html: icon("dumbbell") }),
          h("span", {}, h("strong", {}, "Ulangi soal yang salah"), h("small", {}, `${state.mistakes.length} soal menunggu · +1 hati`)),
          h("span", { html: icon("chevron-right") }))
      : null);

  let pathEl = buildPath();

  function buildPath() {
    const el = h("div", { class: "path" });
    units().forEach((unit, ui) => el.append(renderUnit(unit, ui)));
    return el;
  }

  function renderUnit(unit, ui) {
    const prog = unitProgress(unit);
    const unitOpen = isUnitUnlocked(ui) && prog.total > 0;
    const lessons = unit.lessons || [];
    const section = h("section", { class: `unit tone-${unit.color || "blue"} ${unitOpen ? "" : "is-locked"} ${prog.complete ? "is-complete" : ""}`, "aria-labelledby": `unit-${unit.id}` },
      h("header", { class: "unit-banner" },
        h("p", { class: "unit-kicker" }, `Unit ${ui + 1} · ${unit.level}`),
        h("h2", { id: `unit-${unit.id}` }, unit.title),
        h("p", { class: "unit-desc" }, unit.description),
        prog.total
          ? h("div", { class: "unit-progress" },
              h("div", { class: "meter" }, h("div", { class: "meter-fill", style: { width: `${(prog.done / prog.total) * 100}%` } })),
              h("span", {}, prog.complete ? "Selesai" : `${prog.done}/${prog.total}`))
          : null,
        prog.complete ? h("span", { class: "unit-medal", html: icon("graduation-cap"), title: "Unit selesai" }) : null));

    if (!lessons.length) {
      section.append(h("div", { class: "unit-soon" }, h("span", { html: icon("lock") }), "Segera hadir"));
      return section;
    }

    const track = h("ol", { class: "track" });
    lessons.forEach((lesson, li) => track.append(renderNode(lesson, li)));
    section.append(track);
    return section;
  }

  function renderNode(lesson, li) {
    const done = isDone(lesson.id);
    const unlocked = isUnlocked(lesson.id);
    const isCurrent = current?.id === lesson.id;
    const status = done ? "is-done" : isCurrent ? "is-current" : unlocked ? "is-open" : "is-locked";
    const info = state.completed[lesson.id];
    const open = openId === lesson.id && unlocked;

    const startLabel = done ? "Ulangi" : "Mulai";
    const detail = h("div", { class: "node-detail" },
      h("div", { class: "node-meta" },
        h("span", {}, h("span", { html: icon("list-ordered") }), `${lesson.questions.length} soal`),
        h("span", {}, h("span", { html: icon("clock") }), `±${Math.max(3, Math.round(lesson.questions.length * 0.4))} menit`),
        info ? h("span", {}, h("span", { html: icon("target") }), `Terbaik ${info.bestAccuracy}%`) : null),
      h("a", { class: `btn btn-block ${done ? "btn-ghost" : "btn-primary"}`, href: `#/lesson/${lesson.id}`, onclick: startLesson }, startLabel, h("span", { html: icon(done ? "refresh-cw" : "play") })));

    const node = h("li", { class: `node ${status} ${open ? "is-open-card" : ""}` },
      h("span", { class: "node-dot", "aria-hidden": "true", html: icon(done ? "check" : unlocked ? (lesson.icon || "code-xml") : "lock") }),
      h("div", { class: "node-body" },
        h("button", {
          class: "node-card",
          type: "button",
          "aria-expanded": String(open),
          onclick: () => toggle(lesson, unlocked),
        },
          h("span", { class: "node-num" }, done ? `Pelajaran ${li + 1} · selesai` : isCurrent ? `Pelajaran ${li + 1} · sekarang` : `Pelajaran ${li + 1}`),
          h("strong", { class: "node-title" }, lesson.title),
          h("span", { class: "node-desc", html: fmt(lesson.description || "") }),
          info?.perfect ? h("span", { class: "node-perfect", title: "Pernah tanpa salah", html: icon("star") }) : null),
        open ? detail : null));
    return node;
  }

  function toggle(lesson, unlocked) {
    if (!unlocked) {
      play("tap");
      toast("Selesaikan pelajaran sebelumnya untuk membuka ini.");
      return;
    }
    play("tap");
    openId = openId === lesson.id ? null : lesson.id;
    rerender();
  }

  function startLesson(e) {
    regenHearts();
    if (state.hearts <= 0) {
      e.preventDefault();
      showHeartsSheet();
    }
  }

  function rerender() {
    const y = window.scrollY;
    const fresh = buildPath();
    pathEl.replaceWith(fresh);
    pathEl = fresh;
    window.scrollTo(0, y);
  }

  root.replaceChildren(intro, pathEl);

  // Bring the current lesson into view.
  requestAnimationFrame(() => {
    const cur = root.querySelector(".node.is-current");
    if (cur && cur.getBoundingClientRect().top > window.innerHeight * 0.7) {
      cur.scrollIntoView({ block: "center" });
    }
  });
}
