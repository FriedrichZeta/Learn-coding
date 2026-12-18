// Maps question "type" in lessons.json to its component.
//
// Every component is created with create(question, ctx) where ctx has
//   setReady(bool)  enable or disable the Check button
//   submit()        check now (used by "match", which checks itself)
//   skip()          skip the question without penalty (used if Python can't load)
// and returns { el, check(), onKey?, focus?, lock?, destroy?, autoSubmit?, keepEnter? }.
// check() returns (or resolves to) { correct, note?, solutionHtml?, skipped? }.
import { createMC, createTF } from "./choice.js";
import { createFill } from "./fill.js";
import { createOrder } from "./order.js";
import { createMatch } from "./match.js";
import { createBug } from "./bug.js";
import { createCode } from "./code.js";

export const QUIZ_TYPES = {
  mc: createMC,
  tf: createTF,
  fill: createFill,
  order: createOrder,
  match: createMatch,
  bug: createBug,
  code: createCode,
};

export function createQuestion(q, ctx) {
  const make = QUIZ_TYPES[q.type];
  if (!make) throw new Error(`Unknown question type: ${q.type}`);
  return make(q, ctx);
}
