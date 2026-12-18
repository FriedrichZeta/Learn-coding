// Loads lesson content from data/lessons.json and answers questions about it.
import { state } from "./store.js";

let data = null;
let flat = []; // every lesson in path order, with unit info
const questionIndex = new Map(); // question id -> { q, lesson }

export async function loadContent() {
  const res = await fetch("data/lessons.json", { cache: "no-cache" });
  if (!res.ok) throw new Error(`lessons.json: HTTP ${res.status}`);
  data = await res.json();
  flat = [];
  questionIndex.clear();
  data.units.forEach((unit, ui) => {
    (unit.lessons || []).forEach((lesson, li) => {
      flat.push({ ...lesson, unit, unitIndex: ui, lessonIndex: li });
      lesson.questions.forEach((q, qi) => {
        q.id ||= `${lesson.id}:${qi}`;
        questionIndex.set(q.id, { q, lesson });
      });
    });
  });
  return data;
}

export const units = () => data.units;
export const allLessons = () => flat;
export const getLesson = (id) => flat.find((l) => l.id === id) || null;
export const getQuestion = (qid) => questionIndex.get(qid) || null;

export const isDone = (lessonId) => Boolean(state.completed[lessonId]);

/** A lesson unlocks when the one before it (across units) is complete. */
export function isUnlocked(lessonId) {
  const i = flat.findIndex((l) => l.id === lessonId);
  if (i <= 0) return i === 0;
  return isDone(flat[i - 1].id);
}

/** The next lesson to play: the first one not completed. */
export function currentLesson() {
  return flat.find((l) => !isDone(l.id)) || null;
}

export function unitProgress(unit) {
  const lessons = unit.lessons || [];
  const done = lessons.filter((l) => isDone(l.id)).length;
  return { done, total: lessons.length, complete: lessons.length > 0 && done === lessons.length };
}

/** A unit is open once every lesson in earlier units is complete. */
export function isUnitUnlocked(unitIndex) {
  return data.units.slice(0, unitIndex).every((u) => unitProgress(u).complete);
}

/** Questions from completed lessons, for practice when there are no mistakes to review. */
export function reviewPool() {
  return flat.filter((l) => isDone(l.id)).flatMap((l) => l.questions);
}

let cheatsheet = null;
export async function loadCheatsheet() {
  if (cheatsheet) return cheatsheet;
  const res = await fetch("data/cheatsheet.json", { cache: "no-cache" });
  if (!res.ok) throw new Error(`cheatsheet.json: HTTP ${res.status}`);
  cheatsheet = await res.json();
  return cheatsheet;
}
