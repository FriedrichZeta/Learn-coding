// Profile (page pattern: Detail / Record). Header with the learner, then
// tabs: Statistik | Lencana | Pengaturan. Each tab has its own URL.
import { h, dateKey, formatDuration } from "../util.js";
import { icon } from "../icons.js";
import { state, save, levelInfo, currentStreak, setSetting, resetAll, CONFIG } from "../store.js";
import { allBadges } from "../badges.js";
import { confirmDialog, toast } from "../ui.js";
import { applyTheme } from "../theme.js";

const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const TABS = [
  ["stats", "Statistik"],
  ["badges", "Lencana"],
  ["settings", "Pengaturan"],
];

export function renderProfile(root, tab = "stats") {
  const lvl = levelInfo();
  const name = state.settings.name?.trim() || "Pelajar Python";
  const initial = name[0]?.toUpperCase() || "P";
  const earned = Object.keys(state.badges).length;

  const head = h("header", { class: "record-head" },
    h("div", { class: "avatar", "aria-hidden": "true" }, initial),
    h("div", { class: "record-text" },
      h("h1", { class: "page-title" }, name),
      h("p", { class: "record-meta" }, `Level ${lvl.level} · ${state.xp} XP · ${earned} lencana`)));

  const tabs = h("nav", { class: "tabs", "aria-label": "Bagian profil" },
    TABS.map(([id, label]) => h("a", {
      class: `tab ${id === tab ? "is-active" : ""}`,
      href: id === "stats" ? "#/profile" : `#/profile/${id}`,
      "aria-current": id === tab ? "page" : null,
    }, label)));

  const panel = tab === "badges" ? badgesTab() : tab === "settings" ? settingsTab() : statsTab();
  root.replaceChildren(h("div", { class: "page" }, head, tabs, h("div", { class: "tab-panel" }, panel)));
}

/* ---------- Statistik ---------- */

function statsTab() {
  const lvl = levelInfo();
  const s = state.stats;
  const accuracy = s.answered ? `${Math.round((s.correct / s.answered) * 100)}%` : "–";
  const cells = [
    ["Streak", `${currentStreak()} hari`],
    ["Streak terpanjang", `${state.longestStreak} hari`],
    ["Total XP", String(state.xp)],
    ["Pelajaran selesai", String(s.lessons)],
    ["Akurasi", accuracy],
    ["Waktu belajar", formatDuration(s.timeMs)],
  ];
  return h("div", { class: "stack" },
    h("section", { class: "frame level-row", "aria-label": "Level" },
      h("div", { class: "level-top" },
        h("span", { class: "level-name" }, `Level ${lvl.level}`),
        h("span", { class: "level-xp" }, `${lvl.into} / ${lvl.need} XP ke level ${lvl.level + 1}`)),
      h("div", { class: "meter" }, h("div", { class: "meter-fill", style: { transform: `scaleX(${lvl.progress})` } }))),
    h("dl", { class: "frame stat-grid is-six" }, cells.map(([label, value]) =>
      h("div", { class: "stat" }, h("dt", { class: "stat-label" }, label), h("dd", { class: "stat-dd" }, h("span", { class: "stat-value" }, value))))),
    h("section", { class: "section", "aria-labelledby": "cal-title" },
      h("div", { class: "section-head" }, h("h2", { class: "section-title", id: "cal-title" }, "Kalender streak")),
      calendar()));
}

function calendar() {
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth();
  const wrap = h("div", { class: "frame calendar" });

  function draw() {
    const first = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const offset = (first.getDay() + 6) % 7; // Monday first
    const today = dateKey();
    const goal = state.settings.dailyGoal;
    let activeDays = 0;
    const cells = [];
    for (let i = 0; i < offset; i++) cells.push(h("span", { class: "cal-cell is-empty", "aria-hidden": "true" }));
    for (let d = 1; d <= daysInMonth; d++) {
      const key = dateKey(new Date(year, month, d));
      const log = state.dayLog[key];
      if (log) activeDays++;
      const cls = ["cal-cell", log ? "is-active" : "", log && log.xp >= goal ? "is-goal" : "", key === today ? "is-today" : ""].join(" ");
      const label = log ? `${d} ${MONTHS[month]}: ${log.xp} XP` : `${d} ${MONTHS[month]}`;
      cells.push(h("span", { class: cls, "aria-label": label }, String(d)));
    }
    const isCurrentMonth = year === now.getFullYear() && month === now.getMonth();
    wrap.replaceChildren(
      h("div", { class: "cal-head" },
        h("button", { class: "icon-btn", type: "button", "aria-label": "Bulan sebelumnya", "data-tip": "Bulan sebelumnya", "data-tip-align": "start", onclick: () => shift(-1), html: icon("chevron-left") }),
        h("span", { class: "cal-month", "aria-live": "polite" }, `${MONTHS[month]} ${year}`),
        h("button", { class: "icon-btn", type: "button", "aria-label": "Bulan berikutnya", "data-tip": "Bulan berikutnya", disabled: isCurrentMonth, onclick: () => shift(1), html: icon("chevron-right") })),
      h("div", { class: "cal-grid cal-days", "aria-hidden": "true" }, DAYS.map((d) => h("span", {}, d))),
      h("div", { class: "cal-grid" }, cells),
      h("div", { class: "cal-legend" },
        h("span", {}, h("i", { class: "dot is-active" }), "Belajar"),
        h("span", {}, h("i", { class: "dot is-goal" }), "Target tercapai"),
        h("span", { class: "cal-count" }, `${activeDays} hari aktif`)));
  }
  function shift(n) {
    month += n;
    if (month < 0) { month = 11; year--; }
    if (month > 11) { month = 0; year++; }
    draw();
  }
  draw();
  return wrap;
}

/* ---------- Lencana ---------- */

function badgesTab() {
  const list = allBadges();
  const earned = list.filter((b) => state.badges[b.id]).length;
  const items = list.map((b) => {
    const got = state.badges[b.id];
    return h("li", { class: `badge ${got ? "is-earned" : "is-locked"}` },
      h("span", { class: "badge-icon", "aria-hidden": "true", html: icon(got ? b.icon : "lock") }),
      h("span", { class: "badge-text" },
        h("span", { class: "badge-title" }, b.title, got ? null : h("span", { class: "sr-only" }, " (belum didapat)")),
        h("span", { class: "badge-desc" }, b.desc),
        got ? h("span", { class: "badge-date" }, `Didapat ${new Date(got).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}`) : null));
  });
  return h("section", { class: "section", "aria-labelledby": "badge-title" },
    h("div", { class: "section-head" },
      h("h2", { class: "section-title", id: "badge-title" }, "Lencana"),
      h("span", { class: "count" }, `${earned} dari ${list.length}`)),
    h("ul", { class: "badge-grid" }, items));
}

/* ---------- Pengaturan ---------- */

function segmented(labelId, options, value, onChange) {
  const group = h("div", { class: "segmented", role: "radiogroup", "aria-labelledby": labelId });
  const buttons = options.map(([val, label]) => h("button", {
    type: "button",
    role: "radio",
    class: `seg ${val === value ? "is-on" : ""}`,
    "aria-checked": String(val === value),
    tabindex: val === value ? "0" : "-1",
    onclick: () => select(val),
  }, label));
  function select(val, focus = false) {
    options.forEach(([v], i) => {
      const on = v === val;
      buttons[i].classList.toggle("is-on", on);
      buttons[i].setAttribute("aria-checked", String(on));
      buttons[i].tabIndex = on ? 0 : -1;
      if (on && focus) buttons[i].focus();
    });
    onChange(val);
  }
  group.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const i = buttons.findIndex((b) => b.getAttribute("aria-checked") === "true");
    const d = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1;
    select(options[(i + d + options.length) % options.length][0], true);
  });
  group.append(...buttons);
  return group;
}

function settingRow(label, control, hint, { stack = false } = {}) {
  return h("div", { class: `setting ${stack ? "is-stacked" : ""}` },
    h("div", { class: "setting-text" }, label, hint ? h("p", { class: "setting-hint" }, hint) : null),
    h("div", { class: "setting-control" }, control));
}

function settingsTab() {
  const nameInput = h("input", {
    id: "set-name",
    class: "input",
    type: "text",
    maxlength: "24",
    autocomplete: "nickname",
    value: state.settings.name || "",
    "aria-describedby": "set-name-hint",
    onchange: (e) => {
      const v = e.target.value.trim();
      if (v === (state.settings.name || "")) return;
      setSetting("name", v);
      toast(v ? "Nama disimpan" : "Nama dihapus");
    },
  });

  const soundToggle = h("button", {
    type: "button",
    class: "switch",
    role: "switch",
    id: "set-sound",
    "aria-labelledby": "set-sound-label",
    "aria-checked": String(state.settings.sound),
    onclick: (e) => {
      const on = !state.settings.sound;
      setSetting("sound", on);
      e.currentTarget.setAttribute("aria-checked", String(on));
    },
  }, h("span", { class: "switch-knob" }));

  return h("div", { class: "stack" },
    h("section", { class: "frame settings", "aria-label": "Pengaturan" },
      h("div", { class: "setting is-stacked" },
        h("label", { class: "field-label", for: "set-name" }, "Nama panggilan"),
        nameInput,
        h("p", { class: "setting-hint", id: "set-name-hint" }, "Dipakai untuk menyapamu di halaman Belajar. Boleh dikosongkan.")),
      settingRow(h("span", { class: "field-label", id: "set-goal-label" }, "Target XP harian"),
        segmented("set-goal-label", CONFIG.DAILY_GOALS.map((g) => [g, `${g} XP`]), state.settings.dailyGoal, (v) => {
          if (v === state.settings.dailyGoal) return;
          setSetting("dailyGoal", v);
          toast(`Target harian: ${v} XP`);
        }),
        `Satu pelajaran memberi ${CONFIG.LESSON_XP}–${CONFIG.LESSON_XP + CONFIG.PERFECT_BONUS} XP.`, { stack: true }),
      settingRow(h("span", { class: "field-label", id: "set-theme-label" }, "Tema"),
        segmented("set-theme-label", [["auto", "Ikuti sistem"], ["light", "Terang"], ["dark", "Gelap"]], state.settings.theme, (v) => {
          setSetting("theme", v);
          applyTheme();
        }), null, { stack: true }),
      settingRow(h("span", { class: "field-label", id: "set-sound-label" }, "Efek suara"), soundToggle, "Bunyi singkat saat menjawab dan menyelesaikan pelajaran.")),
    h("section", { class: "frame settings", "aria-labelledby": "danger-title" },
      settingRow(h("span", { class: "field-label", id: "danger-title" }, "Hapus progres"),
        h("button", { class: "btn btn-danger-ghost", type: "button", onclick: reset }, "Hapus progres"),
        "XP, streak, lencana, dan pelajaran selesai di browser ini. Pengaturan tetap disimpan.")));
}

async function reset() {
  const ok = await confirmDialog({
    title: "Hapus semua progres belajar?",
    text: `${state.xp} XP, streak, ${Object.keys(state.badges).length} lencana, dan ${Object.keys(state.completed).length} pelajaran selesai akan dihapus dari browser ini. Tindakan ini tidak bisa dibatalkan.`,
    confirmLabel: "Hapus progres",
    cancelLabel: "Batal",
    danger: true,
  });
  if (!ok) return;
  resetAll();
  save();
  toast("Progres dihapus");
  location.hash = "#/";
}
