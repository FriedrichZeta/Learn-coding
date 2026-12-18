// Profile: level, stats, streak calendar, badges, and settings.
import { h, dateKey, formatDuration } from "../util.js";
import { icon } from "../icons.js";
import { state, save, levelInfo, currentStreak, setSetting, resetAll, CONFIG } from "../store.js";
import { allBadges } from "../badges.js";
import { confirmDialog, toast } from "../ui.js";
import { applyTheme } from "../theme.js";

const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export function renderProfile(root) {
  const lvl = levelInfo();
  const s = state.stats;
  const accuracy = s.answered ? Math.round((s.correct / s.answered) * 100) : 0;
  const name = state.settings.name || "Pelajar Python";
  const initial = name.trim()[0]?.toUpperCase() || "P";

  const statTiles = [
    ["flame", "orange", currentStreak(), "Streak (hari)"],
    ["crown", "amber", state.longestStreak, "Streak terpanjang"],
    ["zap", "amber", state.xp, "Total XP"],
    ["book-open", "blue", s.lessons, "Pelajaran selesai"],
    ["target", "green", `${accuracy}%`, "Akurasi"],
    ["clock", "violet", formatDuration(s.timeMs), "Waktu belajar"],
  ].map(([ic, tone, value, label]) =>
    h("div", { class: `tile tone-${tone}` }, h("span", { class: "tile-icon", html: icon(ic) }), h("b", { class: "tile-value" }, String(value)), h("span", { class: "tile-label" }, label)));

  const earnedCount = Object.keys(state.badges).length;
  const badges = allBadges().map((b) => {
    const got = state.badges[b.id];
    return h("li", { class: `badge tone-${b.color} ${got ? "is-earned" : "is-locked"}`, title: b.desc },
      h("span", { class: "badge-icon", html: icon(got ? b.icon : "lock") }),
      h("strong", {}, b.title),
      h("small", {}, got ? `Didapat ${new Date(got).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}` : b.desc));
  });

  root.replaceChildren(h("section", { class: "page profile" },
    h("div", { class: "profile-head" },
      h("div", { class: "avatar", "aria-hidden": "true" }, initial),
      h("div", {},
        h("h1", { class: "page-title" }, name),
        h("p", { class: "muted" }, `Level ${lvl.level} · ${state.xp} XP`))),
    h("div", { class: "level-card" },
      h("div", { class: "level-row" }, h("strong", {}, `Level ${lvl.level}`), h("span", { class: "muted" }, `${lvl.into} / ${lvl.need} XP ke level ${lvl.level + 1}`)),
      h("div", { class: "meter meter-lg" }, h("div", { class: "meter-fill", style: { width: `${Math.round(lvl.progress * 100)}%` } }))),
    h("h2", { class: "section-title" }, "Statistik"),
    h("div", { class: "tiles" }, statTiles),
    h("h2", { class: "section-title" }, "Kalender streak"),
    calendar(),
    h("h2", { class: "section-title" }, `Lencana `, h("span", { class: "count" }, `${earnedCount}/${allBadges().length}`)),
    h("ul", { class: "badges" }, badges),
    h("h2", { class: "section-title" }, "Pengaturan"),
    settings()));
}

/* ---------- Streak calendar ---------- */

function calendar() {
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth();
  const wrap = h("div", { class: "calendar" });

  function draw() {
    const first = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const offset = (first.getDay() + 6) % 7; // Monday first
    const today = dateKey();
    const goal = state.settings.dailyGoal;
    let activeDays = 0;
    const cells = [];
    for (let i = 0; i < offset; i++) cells.push(h("span", { class: "cal-cell is-empty" }));
    for (let d = 1; d <= daysInMonth; d++) {
      const key = dateKey(new Date(year, month, d));
      const log = state.dayLog[key];
      if (log) activeDays++;
      const cls = ["cal-cell", log ? "is-active" : "", log && log.xp >= goal ? "is-goal" : "", key === today ? "is-today" : ""].join(" ");
      cells.push(h("span", { class: cls, title: log ? `${log.xp} XP` : "" }, String(d)));
    }
    const isCurrentMonth = year === now.getFullYear() && month === now.getMonth();
    wrap.replaceChildren(
      h("div", { class: "cal-head" },
        h("button", { class: "icon-btn", type: "button", "aria-label": "Bulan sebelumnya", onclick: () => shift(-1), html: icon("chevron-left") }),
        h("strong", {}, `${MONTHS[month]} ${year}`),
        h("button", { class: "icon-btn", type: "button", "aria-label": "Bulan berikutnya", disabled: isCurrentMonth, onclick: () => shift(1), html: icon("chevron-right") })),
      h("div", { class: "cal-grid cal-days" }, DAYS.map((d) => h("span", {}, d))),
      h("div", { class: "cal-grid" }, cells),
      h("div", { class: "cal-legend" },
        h("span", {}, h("i", { class: "dot is-active" }), "Belajar"),
        h("span", {}, h("i", { class: "dot is-goal" }), "Target tercapai"),
        h("span", { class: "muted" }, `${activeDays} hari aktif`)));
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

/* ---------- Settings ---------- */

function segmented(name, options, value, onChange) {
  const group = h("div", { class: "segmented", role: "radiogroup", "aria-label": name });
  options.forEach(([val, label]) => {
    const btn = h("button", {
      type: "button",
      role: "radio",
      class: val === value ? "is-on" : "",
      "aria-checked": String(val === value),
      onclick: () => {
        group.querySelectorAll("button").forEach((b) => { b.classList.remove("is-on"); b.setAttribute("aria-checked", "false"); });
        btn.classList.add("is-on");
        btn.setAttribute("aria-checked", "true");
        onChange(val);
      },
    }, label);
    group.append(btn);
  });
  return group;
}

function settings() {
  const nameInput = h("input", {
    id: "set-name",
    class: "input",
    type: "text",
    maxlength: "24",
    value: state.settings.name,
    placeholder: "Pelajar Python",
    onchange: (e) => {
      setSetting("name", e.target.value.trim());
      toast("Nama disimpan");
    },
  });

  const soundToggle = h("button", {
    type: "button",
    class: `switch ${state.settings.sound ? "is-on" : ""}`,
    role: "switch",
    id: "set-sound",
    "aria-checked": String(state.settings.sound),
    onclick: (e) => {
      const on = !state.settings.sound;
      setSetting("sound", on);
      e.currentTarget.classList.toggle("is-on", on);
      e.currentTarget.setAttribute("aria-checked", String(on));
    },
  }, h("span", { class: "switch-knob" }));

  return h("div", { class: "settings" },
    h("div", { class: "setting" },
      h("label", { class: "field-label", for: "set-name" }, "Nama"),
      nameInput),
    h("div", { class: "setting" },
      h("span", { class: "field-label" }, "Target XP harian"),
      segmented("Target XP harian", CONFIG.DAILY_GOALS.map((g) => [g, `${g} XP`]), state.settings.dailyGoal, (v) => {
        setSetting("dailyGoal", v);
        toast(`Target harian: ${v} XP`);
      })),
    h("div", { class: "setting" },
      h("span", { class: "field-label" }, "Tema"),
      segmented("Tema", [["auto", "Otomatis"], ["light", "Terang"], ["dark", "Gelap"]], state.settings.theme, (v) => {
        setSetting("theme", v);
        applyTheme();
      })),
    h("div", { class: "setting setting-row" },
      h("label", { class: "field-label", for: "set-sound" }, h("span", { html: icon("volume-2") }), "Efek suara"),
      soundToggle),
    h("div", { class: "setting danger-zone" },
      h("span", { class: "field-label" }, "Data"),
      h("p", { class: "muted small" }, "Progres tersimpan di browser ini (localStorage). Menghapus data browser juga menghapus progres."),
      h("button", { class: "btn btn-danger-ghost", type: "button", onclick: reset }, h("span", { html: icon("trash-2") }), "Hapus semua progres")));
}

async function reset() {
  const ok = await confirmDialog({
    title: "Hapus semua progres?",
    text: "XP, streak, lencana, dan pelajaran yang selesai akan hilang. Pengaturan tetap disimpan. Tindakan ini tidak bisa dibatalkan.",
    confirmLabel: "Hapus semua progres",
    danger: true,
  });
  if (!ok) return;
  resetAll();
  save();
  toast("Progres dihapus");
  location.hash = "#/";
}
