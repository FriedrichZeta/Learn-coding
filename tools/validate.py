#!/usr/bin/env python3
"""Check data/lessons.json before publishing.

Usage:  python3 tools/validate.py

* Checks every question has the fields its type needs.
* Runs the Python in each question with your local python3 to catch mistakes:
  - code:  the solution must print expectedOutput
  - order: the lines in the given order must print "output" (if given)
  - bug:   the fixed code must run without error
  - fill:  the code with the first accepted answers must run
  - mc:    if the snippet runs, its output should be the option marked as answer
Exit code is 1 when there are errors (warnings don't fail).
"""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TYPES = {
    "mc": ["prompt", "options", "answer"],
    "tf": ["statement", "answer"],
    "fill": ["code", "answers"],
    "order": ["lines"],
    "match": ["pairs"],
    "bug": ["code", "bugLine", "fixes", "answer"],
    "code": ["prompt", "expectedOutput"],
}

errors, warnings = [], []


def run(code, stdin=None):
    try:
        p = subprocess.run([sys.executable, "-I", "-c", code], input=stdin or "",
                           capture_output=True, text=True, timeout=5)
    except subprocess.TimeoutExpired:
        return None, "timeout"
    return p.stdout, (p.stderr.strip().splitlines() or [""])[-1] if p.returncode else None


def norm(s):
    return "\n".join(line.rstrip() for line in s.replace("\r", "").split("\n")).strip()


def check_question(where, q):
    t = q.get("type")
    if t not in TYPES:
        errors.append(f"{where}: unknown type {t!r}")
        return
    for field in TYPES[t]:
        if field not in q:
            errors.append(f"{where}: '{t}' question is missing '{field}'")
    if not q.get("explain"):
        warnings.append(f"{where}: no 'explain' (shown when the answer is wrong)")

    if t == "mc":
        if not 0 <= q["answer"] < len(q["options"]):
            errors.append(f"{where}: answer index out of range")
        elif q.get("code"):
            out, err = run(q["code"])
            expected = q["options"][q["answer"]]
            if err and "error" not in expected.lower():
                warnings.append(f"{where}: snippet raises {err!r} but the answer is {expected!r}")
            elif not err and norm(out) != norm(expected) and norm(out) in map(norm, q["options"]):
                errors.append(f"{where}: snippet prints {out.strip()!r}, but the answer is {expected!r}")
    elif t == "fill":
        blanks = q["code"].count("___")
        if blanks != len(q["answers"]):
            errors.append(f"{where}: {blanks} blanks but {len(q['answers'])} answer lists")
        else:
            code = q["code"]
            for ans in q["answers"]:
                code = code.replace("___", ans[0], 1)
            _, err = run(code)
            if err:
                errors.append(f"{where}: filled-in code fails: {err}")
            for i, ans in enumerate(q["answers"]):
                if q.get("options") and ans[0] not in q["options"]:
                    errors.append(f"{where}: blank {i + 1} answer {ans[0]!r} is not in options")
    elif t == "order":
        if len(set(q["lines"])) != len(q["lines"]):
            warnings.append(f"{where}: duplicate lines make the order ambiguous")
        out, err = run("\n".join(q["lines"]))
        if err:
            errors.append(f"{where}: ordered code fails: {err}")
        elif "output" in q and norm(out) != norm(q["output"]):
            errors.append(f"{where}: ordered code prints {out.strip()!r}, expected {q['output']!r}")
    elif t == "match":
        if len(q["pairs"]) < 2:
            errors.append(f"{where}: needs at least 2 pairs")
        rights = [p[1] for p in q["pairs"]]
        if len(set(rights)) != len(rights) or len({p[0] for p in q["pairs"]}) != len(q["pairs"]):
            errors.append(f"{where}: terms and meanings must be unique")
    elif t == "bug":
        lines = q["code"].split("\n")
        if not 1 <= q["bugLine"] <= len(lines):
            errors.append(f"{where}: bugLine {q['bugLine']} is outside the code (1-{len(lines)})")
        else:
            fixed = lines[:]
            fixed[q["bugLine"] - 1] = q["fixes"][q["answer"]]
            _, err = run("\n".join(fixed))
            if err:
                errors.append(f"{where}: fixed code still fails: {err}")
    elif t == "code":
        if not q.get("solution"):
            warnings.append(f"{where}: no 'solution' to show after a wrong answer")
        else:
            out, err = run(q["solution"], q.get("stdin"))
            if err:
                errors.append(f"{where}: solution fails: {err}")
            elif norm(out) != norm(q["expectedOutput"]):
                errors.append(f"{where}: solution prints {out.strip()!r}, expected {q['expectedOutput']!r}")
            for token in q.get("mustInclude", []):
                if token not in q["solution"]:
                    errors.append(f"{where}: solution does not contain required {token!r}")


def main():
    data = json.loads((ROOT / "data" / "lessons.json").read_text(encoding="utf-8"))
    seen_lessons, seen_questions = set(), set()
    for unit in data["units"]:
        for lesson in unit.get("lessons", []):
            lid = lesson["id"]
            if lid in seen_lessons:
                errors.append(f"duplicate lesson id {lid}")
            seen_lessons.add(lid)
            qs = lesson.get("questions", [])
            if not 8 <= len(qs) <= 10:
                warnings.append(f"{lid}: has {len(qs)} questions (aim for 8-10)")
            types = {q.get("type") for q in qs}
            missing = set(TYPES) - types
            if missing:
                warnings.append(f"{lid}: no {', '.join(sorted(missing))} question")
            for i, q in enumerate(qs):
                qid = q.get("id", f"{lid}:{i}")
                if qid in seen_questions:
                    errors.append(f"duplicate question id {qid}")
                seen_questions.add(qid)
                check_question(f"{lid} q{i + 1} ({qid})", q)
            for card in lesson.get("intro", []):
                if card.get("code"):
                    _, err = run(card["code"])
                    if err:
                        warnings.append(f"{lid} intro '{card.get('title')}': code fails: {err}")

    for w in warnings:
        print("warning:", w)
    for e in errors:
        print("ERROR:  ", e)
    print(f"\n{len(seen_lessons)} lessons, {len(seen_questions)} questions, "
          f"{len(errors)} errors, {len(warnings)} warnings")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
