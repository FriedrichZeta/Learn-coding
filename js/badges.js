// Milestone badges. Each check receives the state and the session context.
import { state, currentStreak, levelInfo, todayXP } from "./store.js";
import { units, unitProgress } from "./content.js";

const STATIC_BADGES = [
  { id: "first", title: "Langkah Pertama", desc: "Selesaikan pelajaran pertamamu", icon: "footprints", color: "blue",
    check: (s) => s.stats.lessons >= 1 },
  { id: "perfect", title: "Tanpa Cela", desc: "Selesaikan pelajaran tanpa satu pun kesalahan", icon: "sparkles", color: "amber",
    check: (s) => s.stats.perfect >= 1 },
  { id: "fast", title: "Kilat", desc: "Selesaikan pelajaran dalam waktu di bawah 2 menit", icon: "rocket", color: "violet",
    check: (s) => s.stats.fastest != null && s.stats.fastest < 120000 },
  { id: "goal", title: "Tepat Sasaran", desc: "Capai target XP harian", icon: "target", color: "green",
    check: (s) => todayXP() >= s.settings.dailyGoal },
  { id: "practice", title: "Rajin Berlatih", desc: "Selesaikan satu sesi latihan", icon: "dumbbell", color: "teal",
    check: (s) => s.stats.practice >= 1 },
  { id: "streak3", title: "Mulai Panas", desc: "Belajar 3 hari berturut-turut", icon: "flame", color: "orange",
    check: () => currentStreak() >= 3 },
  { id: "streak7", title: "Seminggu Penuh", desc: "Belajar 7 hari berturut-turut", icon: "calendar-check", color: "orange",
    check: () => currentStreak() >= 7 },
  { id: "streak30", title: "Konsisten", desc: "Belajar 30 hari berturut-turut", icon: "crown", color: "orange",
    check: () => currentStreak() >= 30 },
  { id: "xp100", title: "100 XP", desc: "Kumpulkan total 100 XP", icon: "zap", color: "amber",
    check: (s) => s.xp >= 100 },
  { id: "xp500", title: "500 XP", desc: "Kumpulkan total 500 XP", icon: "trophy", color: "amber",
    check: (s) => s.xp >= 500 },
  { id: "level5", title: "Level 5", desc: "Capai level 5", icon: "medal", color: "violet",
    check: () => levelInfo().level >= 5 },
  { id: "bugs", title: "Pemburu Bug", desc: "Perbaiki 10 bug dengan benar", icon: "bug", color: "red",
    check: (s) => s.stats.bugsFixed >= 10 },
  { id: "coder", title: "Ngoding Langsung", desc: "Jawab 5 soal menulis kode dengan benar", icon: "code-xml", color: "teal",
    check: (s) => s.stats.codeRuns >= 5 },
  { id: "night", title: "Kalong", desc: "Selesaikan pelajaran setelah pukul 22.00", icon: "moon", color: "violet",
    check: (s, ctx) => ctx?.finishedAt && new Date(ctx.finishedAt).getHours() >= 22 },
  { id: "early", title: "Pagi Sekali", desc: "Selesaikan pelajaran sebelum pukul 07.00", icon: "sunrise", color: "amber",
    check: (s, ctx) => ctx?.finishedAt && new Date(ctx.finishedAt).getHours() < 7 },
];

/** Static badges plus one per unit that has lessons. */
export function allBadges() {
  const unitBadges = units()
    .filter((u) => (u.lessons || []).length)
    .map((u, i) => ({
      id: `unit-${u.id}`,
      title: `Lulus ${u.level}`,
      desc: `Selesaikan semua pelajaran Unit ${i + 1}`,
      icon: "graduation-cap",
      color: u.color || "blue",
      check: () => unitProgress(u).complete,
    }));
  return [...STATIC_BADGES.slice(0, 2), ...unitBadges, ...STATIC_BADGES.slice(2)];
}

/** Award any badges now earned. Returns the newly earned badges. */
export function evaluateBadges(ctx = {}) {
  const earned = [];
  for (const b of allBadges()) {
    if (state.badges[b.id]) continue;
    try {
      if (b.check(state, ctx)) {
        state.badges[b.id] = new Date().toISOString();
        earned.push(b);
      }
    } catch { /* ignore a broken check */ }
  }
  return earned;
}
