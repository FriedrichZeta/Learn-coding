# Sanca — Belajar Python

A gamified, mobile-first website for learning Python in short lessons.
All explanations are in Bahasa Indonesia; code stays in English.
It is plain HTML, CSS and JavaScript with no build step and no backend,
so it runs on GitHub Pages. Progress is saved in the browser (localStorage).

## Features

- **Learning path**: units (Dasar, Menengah, Lanjutan) made of lessons that unlock one by one.
- **7 quiz types**, mixed in every lesson: multiple choice, fill in the blank, arrange code
  (drag and drop with mouse, finger or arrow keys), true/false, matching, find-and-fix the bug,
  and write-and-run code (real Python in the browser via [Pyodide](https://pyodide.org)).
- **Game loop**: instant feedback with explanations, progress bar, 5 hearts (refill 1 per
  30 minutes, or +1 per practice session), XP with a no-mistake bonus, daily XP goal, streak,
  levels, 16+ badges, practice mode for questions you got wrong, lesson summary screen
  (XP, accuracy, time), small animations and optional sound effects.
- **Pages**: path, practice, profile (stats, streak calendar, badges, settings), Python cheat sheet.
- **Light and dark mode** (follows the system, or choose in Profile).

## Run locally

The app loads JSON with `fetch`, so open it through a web server, not as a file:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Running code needs an internet connection the first time (Pyodide, about 10 MB, is loaded
from the jsDelivr CDN and then cached by the browser).

## Publish on GitHub Pages

1. Push this repository to GitHub.
2. In the repository: **Settings → Pages → Build and deployment → Source: Deploy from a branch**.
3. Choose the branch (for example `main`) and the `/ (root)` folder, then **Save**.
4. After a minute the site is live at `https://<user>.github.io/<repo>/`.

## Adding lessons

All content lives in `data/lessons.json`. Add a lesson object to a unit's `lessons` array
(units 2 and 3 are already there with empty lists). Lessons unlock in the order they appear.

```jsonc
{
  "id": "u2l1",                 // unique
  "title": "Kondisi if",
  "description": "Membuat keputusan dengan if/else",
  "icon": "code-xml",           // any name in js/icons.js
  "intro": [                    // optional concept cards shown before the questions
    { "title": "if", "text": "Gunakan `if` untuk ...", "code": "if x > 0:\n    print(\"positif\")" }
  ],
  "questions": [ /* 8-10 questions, see below */ ]
}
```

In text fields, `` `code` `` and `**bold**` are formatted. Every question has a unique `id`
(used to remember mistakes for practice), a `type`, and an `explain` shown after a wrong answer.

| type | fields |
| --- | --- |
| `mc` | `prompt`, optional `code`, `options` (list), `answer` (index of the right option; options are shuffled on screen) |
| `tf` | `statement`, optional `code`, `answer` (`true` / `false`) |
| `fill` | `prompt`, `code` with `___` for each blank, `answers` (one list of accepted answers per blank), optional `options` (word bank; without it the learner types) |
| `order` | `prompt`, `lines` (in the correct order), optional `output` to show |
| `match` | `prompt`, `pairs` (list of `[term, meaning]`) |
| `bug` | `prompt`, `code`, `bugLine` (1 = first line), `fixes` (list of replacement lines), `answer` (index of the right fix) |
| `code` | `prompt`, `expectedOutput`, optional `mustInclude` (strings the code must contain), `hint`, `solution`, `starter`, `stdin` |

Before publishing, check the content with:

```bash
python3 tools/validate.py
```

It checks the fields and runs the Python in each question with your local Python 3
(for example, that each `code` solution prints its `expectedOutput`, and that each
`mc` snippet really prints the option marked as the answer).

The cheat sheet is in `data/cheatsheet.json` (`sections` → `items` with `code` and `note`).

## Project layout

```
index.html            app shell
css/style.css         all styles (design tokens at the top, light and dark)
fonts/                self-hosted woff2 fonts (no requests to Google Fonts)
data/lessons.json     units, lessons and questions
data/cheatsheet.json  cheat sheet content
js/main.js            boot and routing (#/, #/lesson/<id>, #/practice, #/profile[/stats|badges|settings], #/cheatsheet)
js/ui.js              dialogs, popovers, toasts, top bar stat chips
js/store.js           saved state: XP, hearts, streak, levels, settings (tune values in CONFIG)
js/content.js         loading lessons and unlock rules
js/badges.js          badge list and rules
js/python.js          runs Python in a Web Worker (js/py-worker.js) with a timeout
js/quiz/*.js          one file per question type
js/views/*.js         path, lesson session and summary, practice, profile, cheat sheet
tools/validate.py     content checker
```

Game numbers (hearts, refill time, XP per lesson, bonus, practice size, daily goal choices)
are in `CONFIG` at the top of `js/store.js`. To self-host Pyodide, set
`window.SANCA_CONFIG = { pyodideUrl: "path/to/pyodide/" }` in `index.html` before the app script.

## Design

- Type: Bricolage Grotesque for headings, Inter for interface text, JetBrains Mono for code
  (all SIL Open Font License, see `fonts/LICENSE.md`). Weights stop at 600.
- Colour: warm paper background, white panels with 1px borders, one accent colour (iris).
  Green, red, orange and gold are kept for meaning only: correct, wrong, streak, hearts and XP.
- Code is always shown on a dark surface, in both light and dark mode.
- Layout: bottom tab bar on phones, sidebar from 768px. Every page is one fixed pattern:
  home is a dashboard, a lesson is a step-by-step wizard, Latihan is a feed of missed
  questions, Profil is a record with tabs, Contekan is a document with a section nav.
- Motion: 100–300 ms, only opacity and transform, off when the system asks for reduced motion.

Icons are from [Lucide](https://lucide.dev) (ISC license).
