# 🎓 Study Sprint Planner

A free, **offline-first study planner** for university students — subjects and
topics, spaced repetition, a Pomodoro timer, an automatic daily plan, and a
GPA target calculator in one page. No account, no server, no build step:
your data lives in your browser's `localStorage` and never leaves your device.

Built by **Faheem**, a BS Physics student at GC University Lahore, after one
too many exam weeks planned by panic instead of by system. The bundled sample
data is a realistic final-year Physics semester (Quantum Mechanics II,
Electrodynamics, Statistical Mechanics, …) — load it, poke around, then
replace it with your own subjects.

## Features

- **Subjects & topics** — exam dates with live countdown badges, credit hours,
  confidence rating (1–5), colour coding, and a computed *weakness score*.
- **Spaced repetition (SM-2-lite)** — grade each review *Again / Hard / Good /
  Easy*. Intervals grow 1 → 6 → ease-scaled days; a lapse resets the topic to
  relearn tomorrow and lowers its ease factor (floored at 1.3).
- **Daily plan generator** — tell it how many hours you actually have; it
  scores every topic (overdue reviews, exams within a week, weak subjects,
  difficulty, not-started) and fills 25–50 minute blocks, capping any single
  subject at 60% of the day so weak subjects get time without starving the
  rest. Every block explains *why* it was picked. **Printable** (print styles
  show just the plan + checklist).
- **Pomodoro focus timer** — configurable focus/break lengths, subject
  tagging, drift-free countdown, completion beep, automatic session logging,
  plus manual logging for library/offline study.
- **Revision checklist** — quick add / tick off / delete.
- **Streaks & consistency stats** — current streak (survives until end of
  today), minutes today vs daily goal, a 12-week GitHub-style heatmap and a
  7-day bar chart, all from your session log.
- **GPA / grade target calculator** — expected percentage per subject →
  letter grade and grade points (A ≥ 85 = 4.0 … D ≥ 50 = 1.0), expected
  semester GPA, projected CGPA, and the GPA you *need* across remaining
  credits to hit a target CGPA — with an honest warning when that target is
  mathematically impossible (> 4.00).
- **Export / import JSON** — backup or move devices; imports are validated
  and sanitised (unknown shapes are rejected, out-of-range values clamped).
- **Accessible & responsive** — semantic HTML, labelled controls, keyboard
  focus styles, `aria-live` status updates, `prefers-reduced-motion`
  support, light/dark themes, works on a phone.

## Quick start

```bash
git clone https://github.com/<your-username>/study-sprint-planner.git
cd study-sprint-planner
npm start          # serves on http://localhost:8000 (python3 http.server)
# …or just open index.html in any modern browser — it works from file:// too.
```

### Deploy free on GitHub Pages

Push this repo, then **Settings → Pages → Deploy from branch → `main` / root**.
The app is plain static files (`index.html`, `css/`, `js/`), so it is
Pages-ready as-is.

## How the scheduler works

`js/logic.js` is pure, dependency-free logic shared by the browser and the
Node test suite:

| Piece | Rule |
|---|---|
| SM-2-lite | Quality < 3 → relearn in 1 day, ease − 0.2. Quality ≥ 3 → intervals 1, 6, then `round(prev × ease)`; ease follows the classic SM-2 update, clamped to 1.3–2.8. |
| Topic score | Overdue review +40…, due today +35, exam ≤ 7 days up to +30, weak subject up to +20, difficulty and not-started bonuses, mastered −25. |
| Daily plan | Greedy fill by score, 25–50 min blocks, per-subject cap 60% of budget. |
| GPA needed | `(target × (done + remaining) − current × done) / remaining`, flagged infeasible if > 4.00. |

## Project structure

```
index.html          page structure & forms
css/styles.css      light/dark themes, responsive layout, print styles
js/logic.js         pure logic: SM-2, planner, GPA, streaks, validation (UMD)
js/app.js           UI wiring, Pomodoro timer, localStorage persistence
tests/logic.test.js Node built-in test runner — no dependencies
TESTING.md          what was tested and the actual results
```

## Tests

```bash
npm test   # node --test tests/logic.test.js  (Node ≥ 18, zero installs)
```

## Honest limitations

- Data is per-browser: clearing site data erases it — export a JSON backup.
- No sync, accounts, notifications or cloud backup (by design: offline-first).
- Grade bands follow a common Pakistani university scale; yours may differ —
  the bands live in one array (`GRADE_BANDS` in `js/logic.js`) if you fork it.
- The daily plan is a greedy heuristic, not an optimiser — it explains its
  reasoning so you can override it with judgement.

## License

[MIT](LICENSE) © 2026 Faheem. Fork it, adapt it to your degree, and good luck
in your exams. 🍀
