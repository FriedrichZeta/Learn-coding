// Game state persisted in localStorage: XP, hearts, streak, progress, badges, settings.
import { dateKey, daysBetween } from "./util.js";

const KEY = "sanca:v1";

export const CONFIG = {
  HEART_MAX: 5,
  HEART_REFILL_MS: 30 * 60 * 1000, // one heart every 30 minutes
  LESSON_XP: 10,
  PERFECT_BONUS: 5,
  PRACTICE_XP: 5,
  PRACTICE_HEARTS: 1,
  PRACTICE_SIZE: 8,
  DAILY_GOALS: [10, 20, 30, 50],
};

function defaults() {
  return {
    xp: 0,
    hearts: CONFIG.HEART_MAX,
    heartsUpdatedAt: Date.now(),
    completed: {}, // lessonId -> { times, bestAccuracy, perfect, lastAt }
    mistakes: [], // question ids answered wrong, most recent last
    dayLog: {}, // "YYYY-MM-DD" -> { xp, lessons }
    streak: { count: 0, last: null },
    longestStreak: 0,
    badges: {}, // badgeId -> ISO date earned
    stats: {
      lessons: 0,
      perfect: 0,
      practice: 0,
      answered: 0,
      correct: 0,
      timeMs: 0,
      bugsFixed: 0,
      codeRuns: 0,
      fastest: null,
    },
    settings: { sound: true, theme: "auto", dailyGoal: 20, name: "" },
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const saved = JSON.parse(raw);
    const d = defaults();
    return {
      ...d,
      ...saved,
      stats: { ...d.stats, ...saved.stats },
      settings: { ...d.settings, ...saved.settings },
      streak: { ...d.streak, ...saved.streak },
    };
  } catch {
    return defaults();
  }
}

export const state = load();
const listeners = new Set();

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
  listeners.forEach((fn) => fn(state));
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function resetAll() {
  const fresh = defaults();
  fresh.settings = { ...state.settings };
  Object.keys(state).forEach((k) => delete state[k]);
  Object.assign(state, fresh);
  save();
}

/* ---------- Hearts ---------- */

export function regenHearts() {
  const { HEART_MAX, HEART_REFILL_MS } = CONFIG;
  if (state.hearts >= HEART_MAX) {
    state.hearts = HEART_MAX;
    return false;
  }
  const now = Date.now();
  const gained = Math.floor((now - state.heartsUpdatedAt) / HEART_REFILL_MS);
  if (gained <= 0) return false;
  state.hearts = Math.min(HEART_MAX, state.hearts + gained);
  state.heartsUpdatedAt = state.hearts >= HEART_MAX ? now : state.heartsUpdatedAt + gained * HEART_REFILL_MS;
  save();
  return true;
}

/** Milliseconds until the next heart, or 0 when full. */
export function nextHeartIn() {
  if (state.hearts >= CONFIG.HEART_MAX) return 0;
  return Math.max(0, CONFIG.HEART_REFILL_MS - (Date.now() - state.heartsUpdatedAt));
}

export function loseHeart() {
  regenHearts();
  if (state.hearts >= CONFIG.HEART_MAX) state.heartsUpdatedAt = Date.now();
  state.hearts = Math.max(0, state.hearts - 1);
  save();
  return state.hearts;
}

export function gainHearts(n) {
  state.hearts = Math.min(CONFIG.HEART_MAX, state.hearts + n);
  if (state.hearts >= CONFIG.HEART_MAX) state.heartsUpdatedAt = Date.now();
  save();
}

/* ---------- XP, levels, daily goal, streak ---------- */

/** Total XP needed to reach a level: L2 = 30, L3 = 90, L4 = 180, ... */
export const xpForLevel = (level) => 15 * (level - 1) * level;

export function levelInfo(xp = state.xp) {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  const base = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, base, next, into: xp - base, need: next - base, progress: (xp - base) / (next - base) };
}

export function todayXP() {
  return state.dayLog[dateKey()]?.xp || 0;
}

/** Streak to display: still alive if last activity was today or yesterday. */
export function currentStreak() {
  const { count, last } = state.streak;
  if (!last) return 0;
  return daysBetween(last, dateKey()) <= 1 ? count : 0;
}

export function practicedToday() {
  return state.streak.last === dateKey();
}

/**
 * Record a finished session. Returns what changed so the summary can celebrate it.
 */
export function recordSession({ xp, lessonId = null, accuracy, perfect, timeMs, practice = false, answered, correct }) {
  const today = dateKey();
  const levelBefore = levelInfo().level;
  const goalBefore = todayXP() >= state.settings.dailyGoal;

  state.xp += xp;
  const day = (state.dayLog[today] ||= { xp: 0, lessons: 0 });
  day.xp += xp;
  day.lessons += 1;

  // Streak: one completed session per day keeps it alive.
  let streakExtended = false;
  if (state.streak.last !== today) {
    const gap = state.streak.last ? daysBetween(state.streak.last, today) : Infinity;
    state.streak.count = gap === 1 ? state.streak.count + 1 : 1;
    state.streak.last = today;
    streakExtended = true;
  }
  state.longestStreak = Math.max(state.longestStreak, state.streak.count);

  const s = state.stats;
  s.answered += answered;
  s.correct += correct;
  s.timeMs += timeMs;
  if (practice) {
    s.practice += 1;
  } else {
    s.lessons += 1;
    if (perfect) s.perfect += 1;
    if (s.fastest == null || timeMs < s.fastest) s.fastest = timeMs;
    const prev = state.completed[lessonId];
    state.completed[lessonId] = {
      times: (prev?.times || 0) + 1,
      bestAccuracy: Math.max(prev?.bestAccuracy || 0, accuracy),
      perfect: Boolean(prev?.perfect || perfect),
      lastAt: Date.now(),
    };
  }
  save();

  return {
    levelUp: levelInfo().level > levelBefore ? levelInfo().level : null,
    goalReached: !goalBefore && todayXP() >= state.settings.dailyGoal,
    streakExtended,
    streak: state.streak.count,
  };
}

/* ---------- Mistakes for practice ---------- */

export function addMistake(qid) {
  if (!qid) return;
  state.mistakes = state.mistakes.filter((id) => id !== qid);
  state.mistakes.push(qid);
  save();
}

export function clearMistake(qid) {
  const before = state.mistakes.length;
  state.mistakes = state.mistakes.filter((id) => id !== qid);
  if (state.mistakes.length !== before) save();
}

export function setSetting(key, value) {
  state.settings[key] = value;
  save();
}
