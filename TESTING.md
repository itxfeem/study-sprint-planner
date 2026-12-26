# Testing — Study Sprint Planner

Tested 2026-12-24 on Node v24.22.1 (Linux). No dependencies to install.

## Automated tests

```bash
npm test        # node --test tests/logic.test.js
```

**Result: 8 tests, 8 pass, 0 fail** (~266 ms).

| # | Test | What it proves |
|---|---|---|
| 1 | daysUntil / addDays | Date maths, invalid-date rejection |
| 2 | SM-2-lite good recall | Intervals grow 1 → 6 → 15 days (ease-scaled), status reaches `mastered` |
| 3 | SM-2-lite lapse | Quality 1 resets reps, relearn tomorrow, ease 2.5 → 2.3, ease floor 1.3 holds |
| 4 | Daily plan | Respects 120-min budget, overdue weak-subject topic first with reason, per-subject 60% cap, zero hours → empty plan |
| 5 | GPA calculator | Semester GPA from % bands, letter grades, projected CGPA, needed-GPA > 4 flagged infeasible, feasible target exact |
| 6 | Streak & heatmap | 3-day streak, streak survives before today's first session, 84 heatmap cells, level bucketing |
| 7 | Validation & import | Empty name / bad date / missing subject rejected; junk imports return `null`; colours, credits, minutes clamped; orphan topics and bad sessions dropped |
| 8 | Sample data | 6 subjects, 16 topics all linked, nearest exam = Computational Physics in 11 days, 7-day streak, weakness ordering sane |

## Smoke checks (manual, same session)

- `node --check` on `js/logic.js`, `js/app.js`, `tests/logic.test.js` — syntax OK.
- Cross-checked every `$(id)` used in `app.js` against `index.html` ids — **0 missing** (57 used / 66 defined); all local `href`/`src` targets exist.
- Served with `python3 -m http.server` and fetched `/`, `/css/styles.css`,
  `/js/logic.js`, `/js/app.js` — all **HTTP 200** with expected sizes.
- End-to-end logic run on the sample semester (4 available hours):
  plan filled **230/240 min in 5 blocks**, led by the overdue Quantum
  Mechanics perturbation-theory review; GPA projection for the sample
  (90 credits done @ 3.10, target 3.30, 34 remaining) → semester GPA 3.14,
  projected CGPA 3.11, needed GPA 3.83 (feasible).

## Not covered

- No browser-automation run: Pomodoro timing, print layout and theme toggle
  were verified by code inspection and the id/asset checks above, not by a
  headless browser. Open `index.html` (or `npm start`) to try them.
- `localStorage` persistence is standard Web Storage; private-mode browsers
  may clear it on exit — use Export JSON for backups.
