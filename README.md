# Hybrid Coach

A personal training log for people who **lift, swim and run**. It shows what is scheduled today, takes your meals one at a time as you eat them, tracks sleep, weight and niggles in a 2-minute morning check-in, and produces a **weekly review** that applies your plan's progression and pain rules, with an optional written summary from Claude.

No build step, no server, no account, no API key. Plain HTML, CSS and JavaScript.

## What it does

| Screen | What you do |
|---|---|
| **Today** | See the day's gym, run and swim sessions from your plan. Log each one (sets, kg, reps, effort, talk test, pain) and mark it done, modified or skipped. Add meals as you eat. Do the morning check-in. |
| **Food** | Log each meal with calories and protein (carbs and fat optional). Live "left today" counter. Re-add a repeat meal with one tap. Mark the day's food as complete. |
| **Week** | Seven-day grid, weekly totals, and trend charts: weight, easy-run speed at a passed talk test, squat and deadlift loads, sleep, resting heart rate. |
| **Review** | The plan's rules applied to your logged week: add load or hold, advance or repeat the run week, pain and Achilles flags, resting-HR creep, sleep, nutrition adherence, time-trial speeds. Then a written review from Claude. |
| **More** | Plan choice, daily targets, export and import your data. |

Rules are computed in code first (`js/engine.js`). The written review only narrates them, and it is told to say "not enough data" instead of guessing.

## Use it

### 1. Open the file (quickest)
Download or clone the repo and open `index.html` in a browser. Your data is saved in that browser (localStorage). Use **More > Download export** to back it up.

### 2. Host it (to use on your phone)
Enable GitHub Pages for this repo (Settings > Pages > deploy from the `main` branch, root folder). Open the Pages URL on your phone and use "Add to Home Screen". Data stays on each device; export and import move it between devices.

### 3. Inside Claude (sync + AI review, no API key)
Publish the folder as a Claude page. Data then syncs privately per signed-in user across devices, and **Review > Generate review with Claude** runs on your own Claude plan. Outside Claude, use **Copy prompt for Claude** and paste it into any Claude chat.

## First run

1. Open the app. It starts on the **Starter** plan (8 weeks: 2 full-body lifts, 3 run/walk sessions, 2 swims).
2. Go to **More**. Choose the plan start date (a Monday) and set your daily calorie, protein, sleep and step targets.
3. Each day: **Today**, check in, tick off sessions, add meals.
4. At the end of the week open **Review**.

## Make it your own plan

A plan is one JavaScript file in `plans/` that registers itself on `window.PLANS`. Copy `plans/starter-plan.js` and edit:

- `sessions`: your gym sessions and exercises. Add `lift: true` to track kg and reps, and `inc` for the progression step.
- `weekTemplate`: which session falls on which weekday and at what time.
- `runSchedule`: a dated list of runs (`quality`, `easy`, `long`, `tt` for time trial, `attempt`).
- `targets`, `milestones`, `cutbackWeeks`, `rules`, and an optional `reEntry` block for coming back after a break.

Load it by adding a `<script>` tag in `index.html`, and it shows up in **More > Active plan**. Files named `plans/*.private.js` are git-ignored so personal plans stay out of the repo.

## Data and privacy

- Standalone: everything is stored in your browser, nothing is sent anywhere.
- Inside Claude: stored in your private per-user area of the page database.
- Day documents are plain JSON. Export gives you the lot.

## Project layout

```
index.html          app shell
css/app.css         styles (light + dark)
js/engine.js        pure logic: dates, totals, weekly rules, prompt builder
js/storage.js       Claude database or localStorage, same interface
js/app.js           screens and events
plans/starter-plan.js   generic beginner plan
```

## Disclaimer

A tracking tool, not medical advice. Pain that persists or changes how you move is a reason to see a physio or doctor. Training and nutrition targets in any plan are examples; set what suits you.

## License

MIT
