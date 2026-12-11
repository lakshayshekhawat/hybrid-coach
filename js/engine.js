/* Engine: pure functions. No DOM, no storage. Dates are 'YYYY-MM-DD' strings in local time. */
(function (root) {
  const E = {};
  const pad = (n) => String(n).padStart(2, '0');

  /* ---------- dates ---------- */
  E.DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  E.ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  E.parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  E.addDays = (s, n) => { const d = E.parse(s); d.setDate(d.getDate() + n); return E.ymd(d); };
  E.dow = (s) => (E.parse(s).getDay() + 6) % 7; // Mon = 0
  E.weekStart = (s) => E.addDays(s, -E.dow(s));
  E.today = () => E.ymd(new Date());
  E.nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  E.fmt = (s, o) => E.parse(s).toLocaleDateString(undefined, o || { weekday: 'short', day: 'numeric', month: 'short' });
  E.range = (from, n) => Array.from({ length: n }, (_, i) => E.addDays(from, i));

  /* ---------- numbers ---------- */
  E.num = (v) => {
    if (v === '' || v == null) return null;
    const n = Number(String(v).replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  };
  E.r1 = (n) => (n == null ? null : Math.round(n * 10) / 10);
  E.r0 = (n) => (n == null ? null : Math.round(n));
  E.avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  /* "31:20" or "31.5" -> minutes */
  E.mins = (v) => {
    if (v == null || v === '') return null;
    const s = String(v).trim();
    if (s.includes(':')) {
      const [m, sec] = s.split(':').map(Number);
      return Number.isFinite(m) && Number.isFinite(sec) ? m + sec / 60 : null;
    }
    return E.num(s);
  };
  E.fmtMins = (m) => {
    if (m == null) return '-';
    const t = Math.round(m * 60);
    return `${Math.floor(t / 60)}:${pad(t % 60)}`;
  };
  E.sleepHours = (bed, wake) => {
    if (!bed || !wake) return null;
    const [bh, bm] = bed.split(':').map(Number);
    const [wh, wm] = wake.split(':').map(Number);
    let d = wh * 60 + wm - (bh * 60 + bm);
    if (d <= 0) d += 1440;
    return Math.round(d / 6) / 10;
  };
  E.speed = (dist, durMin) => (dist > 0 && durMin > 0 ? E.r1((dist / durMin) * 60) : null);
  /* "5,5,5,4" | "5 5 5" | "4x5" -> [5,5,5,4] */
  E.parseReps = (s) => {
    if (s == null) return [];
    const t = String(s).trim().toLowerCase();
    const m = t.match(/^(\d+)\s*[x*]\s*(\d+)$/);
    if (m) return Array(Number(m[1])).fill(Number(m[2]));
    return t.split(/[\s,/]+/).map(Number).filter((n) => Number.isFinite(n) && n >= 0 && t !== '');
  };

  /* ---------- plan lookups ---------- */
  E.runOn = (plan, date) => plan.runSchedule.find((r) => r.date === date) || null;

  E.planInfo = (plan, date) => {
    const ws = E.weekStart(date);
    const entry = plan.runSchedule.find((r) => E.weekStart(r.date) === ws);
    const wk = entry ? entry.wk : null;
    return {
      week: wk,
      cutback: wk != null && (plan.cutbackWeeks || []).includes(wk),
      reEntry: !!(plan.reEntry && date >= plan.reEntry.from && date <= plan.reEntry.to),
      before: date < plan.start,
      after: date > plan.end,
      progression: date >= (plan.progressionFrom || plan.start)
    };
  };

  E.nextMilestone = (plan, date) => (plan.milestones || []).find((m) => m.date >= date) || null;

  /* Sessions scheduled on a date: [{key, kind, at, when, title, ref?, run?, notes[]}] sorted by time. */
  E.sessionsFor = (plan, date) => {
    const k = E.DAYS[E.dow(date)];
    const out = [];
    const run = E.runOn(plan, date);
    (plan.weekTemplate[k] || []).forEach((t) => {
      const s = Object.assign({ notes: [] }, t);
      if (s.kind === 'lift') {
        if (run && run.gymRef) s.ref = run.gymRef;
        s.title = plan.sessions[s.ref].title;
        if (run && run.gymNote) s.notes.push(run.gymNote);
      }
      out.push(s);
    });
    if (run) {
      const slot = (plan.runSlots || {})[k] || {};
      out.push({ key: 'run', kind: 'run', at: slot.at || '07:00', when: slot.when || '', title: run.title, run, place: slot.place, notes: [] });
    }
    out.sort((a, b) => a.at.localeCompare(b.at));
    return out;
  };

  /* ---------- day totals ---------- */
  E.dayTotals = (day) => {
    const t = { kcal: 0, p: 0, c: 0, f: 0, n: 0 };
    ((day && day.meals) || []).forEach((m) => {
      t.kcal += E.num(m.kcal) || 0;
      t.p += E.num(m.p) || 0;
      t.c += E.num(m.c) || 0;
      t.f += E.num(m.f) || 0;
      t.n++;
    });
    return t;
  };

  /* ---------- series over many days ---------- */
  E.weightsBetween = (days, from, to) => {
    const out = [];
    for (let d = from; d <= to; d = E.addDays(d, 1)) {
      const w = E.num(days[d] && days[d].checkin && days[d].checkin.weight);
      if (w != null) out.push(w);
    }
    return out;
  };
  /* 7-day average ending on `end`; needs 4 weigh-ins (else null, never a guess). */
  E.avgWeightEnding = (days, end, n) => {
    const w = E.weightsBetween(days, E.addDays(end, -((n || 7) - 1)), end);
    return w.length >= 4 ? E.r1(E.avg(w)) : null;
  };
  E.weightSeries = (days, from, to) => {
    const pts = [];
    for (let d = from; d <= to; d = E.addDays(d, 1)) {
      const w = E.num(days[d] && days[d].checkin && days[d].checkin.weight);
      if (w != null) pts.push({ date: d, v: w });
    }
    return pts;
  };
  E.sleepSeries = (days, from, to) => {
    const pts = [];
    for (let d = from; d <= to; d = E.addDays(d, 1)) {
      const c = days[d] && days[d].checkin;
      const h = c ? E.sleepHours(c.bed, c.wake) : null;
      if (h != null) pts.push({ date: d, v: h });
    }
    return pts;
  };
  E.rhrSeries = (days, from, to) => {
    const pts = [];
    for (let d = from; d <= to; d = E.addDays(d, 1)) {
      const v = E.num(days[d] && days[d].checkin && days[d].checkin.rhr);
      if (v != null) pts.push({ date: d, v });
    }
    return pts;
  };
  /* Average speed of runs that passed the talk test (the "is the base working" signal). */
  E.runSpeedSeries = (days, from, to) => {
    const pts = [];
    for (let d = from; d <= to; d = E.addDays(d, 1)) {
      const day = days[d];
      const s = day && day.sessions && day.sessions.run;
      if (!s || !s.log || (s.status !== 'done' && s.status !== 'modified')) continue;
      const kind = s.log.kind;
      if (kind !== 'easy' && kind !== 'long') continue;
      if (s.log.talk === 'fail') continue;
      const v = E.speed(E.num(s.log.dist), E.mins(s.log.dur));
      if (v != null) pts.push({ date: d, v });
    }
    return pts;
  };
  E.liftSeries = (days, from, to, id) => {
    const pts = [];
    for (let d = from; d <= to; d = E.addDays(d, 1)) {
      const g = days[d] && days[d].sessions && days[d].sessions.gym;
      const it = g && g.log && g.log.items && g.log.items[id];
      const kg = it ? E.num(it.kg) : null;
      if (kg != null && kg > 0) pts.push({ date: d, v: kg });
    }
    return pts;
  };
  E.lastLift = (days, id, before) => {
    const dates = Object.keys(days).filter((d) => d < before).sort().reverse();
    for (const d of dates) {
      const g = days[d].sessions && days[d].sessions.gym;
      const it = g && g.log && g.log.items && g.log.items[id];
      if (it && E.num(it.kg) > 0) return { date: d, kg: E.num(it.kg), reps: it.reps || '' };
    }
    return null;
  };
  /* Latest logged 5K trial/attempt -> speed + the plan's speed formula. */
  E.latestTrial = (days) => {
    const dates = Object.keys(days).sort().reverse();
    for (const d of dates) {
      const s = days[d].sessions && days[d].sessions.run;
      if (s && s.log && (s.log.kind === 'tt' || s.log.kind === 'attempt')) {
        const m = E.mins(s.log.dur);
        if (m && E.num(s.log.dist) >= 4.9) {
          const sp = E.r1(300 / m);
          return { date: d, minutes: m, speed: sp, reps1: E.r1(sp + 1), reps34: E.r1(sp + 0.5), blocks: E.r1(sp - 0.3) };
        }
      }
    }
    return null;
  };

  /* ---------- weekly report: metrics + the plan's own rules ---------- */
  E.weekReport = (plan, days, ws, today, settings) => {
    const dates = E.range(ws, 7);
    const we = dates[6];
    const prevWs = E.addDays(ws, -7);
    const prevDates = E.range(prevWs, 7);
    const D = (d) => days[d] || {};
    const targets = Object.assign({}, plan.targets, (settings && settings.targets) || {});
    const info = E.planInfo(plan, ws);
    const complete = today >= we; // Sunday night counts as complete

    const pick = (ds, fn) => ds.map((d) => fn(D(d))).filter((v) => v != null);
    const sleepOf = (day) => (day.checkin ? E.sleepHours(day.checkin.bed, day.checkin.wake) : null);

    const weights = pick(dates, (d) => E.num(d.checkin && d.checkin.weight));
    const prevWeights = pick(prevDates, (d) => E.num(d.checkin && d.checkin.weight));
    const avgW = weights.length >= 4 ? E.r1(E.avg(weights)) : null;
    const prevAvgW = prevWeights.length >= 4 ? E.r1(E.avg(prevWeights)) : null;

    const sleeps = pick(dates, sleepOf);
    const rhrs = pick(dates, (d) => E.num(d.checkin && d.checkin.rhr));
    const prevRhrs = pick(prevDates, (d) => E.num(d.checkin && d.checkin.rhr));
    const steps = pick(dates, (d) => E.num(d.checkin && d.checkin.steps));

    /* nutrition: only days the user marked complete count */
    const foodDays = dates.filter((d) => (D(d).meals || []).length);
    const foodTotals = foodDays.map((d) => E.dayTotals(D(d)));
    const kcalRange = targets.kcal, pRange = targets.protein;
    let inRange = null;
    if (kcalRange && pRange) {
      inRange = foodTotals.filter((t) => t.kcal >= kcalRange[0] - 100 && t.kcal <= kcalRange[1] + 100 && t.p >= pRange[0] - 10).length;
    }

    /* sessions */
    const sess = [];
    dates.forEach((d) => {
      E.sessionsFor(plan, d).forEach((s) => {
        const rec = D(d).sessions && D(d).sessions[s.key];
        let status = rec && rec.status ? rec.status : (d < today ? 'unlogged' : 'pending');
        sess.push({ date: d, key: s.key, kind: s.kind, title: s.title, status, reason: rec && rec.reason });
      });
    });
    const count = (f) => sess.filter(f).length;

    /* rules */
    const rules = [];
    const R = (level, id, title, text) => rules.push({ level, id, title, text });

    const unlogged = sess.filter((s) => s.status === 'unlogged');
    if (unlogged.length) {
      R('warn', 'unlogged', `${unlogged.length} past session${unlogged.length > 1 ? 's' : ''} not logged`,
        unlogged.map((s) => `${E.fmt(s.date)} ${s.title}`).join('; ') + '. Mark each done, modified or skipped so the review is accurate.');
    }

    if (info.reEntry) R('info', 'reentry', 'Re-entry week', plan.reEntry.note);
    if (info.cutback) R('info', 'cutback', `Cutback week (run plan week ${info.week})`, 'Cut lifting volume by about a third. Do not add to the running volume.');

    /* run advance / repeat */
    const runs = sess.filter((s) => s.kind === 'run');
    if (runs.length) {
      const logs = runs.map((r) => ({ r, s: D(r.date).sessions && D(r.date).sessions.run }));
      const missed = logs.filter((x) => !x.s || x.s.status === 'skipped' || (!x.s.status && x.r.date < today));
      const fails = [];
      logs.forEach(({ r, s }) => {
        if (!s || !s.log) return;
        const L = s.log;
        if ((L.kind === 'easy' || L.kind === 'long') && L.talk === 'fail') fails.push(`${E.fmt(r.date)}: failed the talk test on an easy/long run`);
        if (L.kind === 'quality' && E.num(L.drops) > 1) fails.push(`${E.fmt(r.date)}: needed ${L.drops} speed drops on the quality set`);
        if (E.num(L.pain) > 3) fails.push(`${E.fmt(r.date)}: pain ${L.pain}/10${L.painWhere ? ' (' + L.painWhere + ')' : ''}`);
      });
      if (!complete) {
        R('info', 'runweek', 'Run week in progress', `${runs.length - missed.length} of ${runs.length} runs logged so far. The advance/repeat call is made once the week ends.`);
      } else if (missed.length === runs.length) {
        R('act', 'runweek', 'Repeat the last completed run week', 'No run was done this week. Repeat the last week you completed; do not skip ahead.');
      } else if (fails.length) {
        R('act', 'runweek', `Repeat run week ${info.week}`, 'The plan says repeat when a quality set needed more than one speed drop, the long run turned into a fight, or pain showed up. Found: ' + fails.join('; ') + '.');
      } else {
        R('ok', 'runweek', `Advance to run week ${info.week != null ? info.week + 1 : ''}`.trim(),
          missed.length ? `All logged runs at intended effort. ${missed.length} run${missed.length > 1 ? 's' : ''} missed: do not make them up, carry on with the next scheduled run.` : 'All runs done at intended effort. Move on, but never add extra running.');
      }
    }

    /* lift progression */
    const prog = [];
    const baseline = [];
    dates.forEach((d) => {
      const g = D(d).sessions && D(d).sessions.gym;
      if (!g || !g.log || !g.log.items) return;
      const tpl = E.sessionsFor(plan, d).find((s) => s.key === 'gym');
      if (!tpl) return;
      plan.sessions[tpl.ref].items.filter((i) => i.lift).forEach((i) => {
        const L = g.log.items[i.id];
        if (!L || !E.num(L.kg)) return;
        const kg = E.num(L.kg);
        const reps = E.parseReps(L.reps);
        const full = reps.length >= i.sets && reps.slice(0, i.sets).every((r) => r >= i.lo);
        if (d < (plan.progressionFrom || plan.start) || E.planInfo(plan, d).reEntry) { baseline.push(`${i.name} ${kg} kg`); return; }
        if (!i.inc) { prog.push({ lift: i.name, kg, next: kg, why: 'No load progression for this movement.' }); return; }
        if (full && L.clean) prog.push({ lift: i.name, kg, next: kg + i.inc, why: `All ${i.sets} sets at ${i.lo}+ reps with clean form.` });
        else prog.push({ lift: i.name, kg, next: kg, why: full ? 'Form not marked clean: hold the load.' : 'Not every set reached the target reps: hold the load.' });
      });
    });
    if (baseline.length) R('info', 'baseline', 'Baseline loads recorded', baseline.join(', ') + `. Progression rules start ${E.fmt(plan.progressionFrom)}.`);
    const up = prog.filter((p) => p.next > p.kg);
    if (up.length) R('ok', 'progress', 'Add load next week', up.map((p) => `${p.lift}: ${p.kg} to ${p.next} kg`).join('; ') + '.');
    const hold = prog.filter((p) => p.next === p.kg && (p.why.startsWith('Not') || p.why.startsWith('Form')));
    if (hold.length) R('info', 'hold', 'Hold the load', hold.map((p) => `${p.lift} at ${p.kg} kg (${p.why})`).join('; '));

    /* plyometric gate */
    if (plan.plyoUnlockKg) {
      const w = E.avgWeightEnding(days, today < we ? today : we, 7);
      if (w == null) R('info', 'plyo', 'Plyometric gate: not enough weigh-ins', 'Need 4 weigh-ins in 7 days to compute the average. High-impact jumps stay locked until it is under ' + plan.plyoUnlockKg + ' kg.');
      else if (w < plan.plyoUnlockKg) R('ok', 'plyo', 'High-impact plyometrics unlocked', `7-day average ${w} kg is under ${plan.plyoUnlockKg} kg. Add new jump types one at a time, only in a cutback week.`);
      else R('info', 'plyo', 'High-impact plyometrics still locked', `7-day average ${w} kg; unlock under ${plan.plyoUnlockKg} kg (${E.r1(w - plan.plyoUnlockKg)} kg to go). Low-amplitude jumps are fine.`);
    }

    /* pain and niggles */
    const pains = [];
    dates.forEach((d) => {
      const c = D(d).checkin;
      (c && c.niggles || []).forEach((n) => { if (E.num(n.score) > 3) pains.push(`${E.fmt(d)}: ${n.part} ${n.score}/10`); });
      ['run', 'gym'].forEach((k) => {
        const s = D(d).sessions && D(d).sessions[k];
        if (s && s.log && E.num(s.log.pain) > 3) pains.push(`${E.fmt(d)} ${k}: ${s.log.painWhere || 'pain'} ${s.log.pain}/10`);
      });
    });
    if (pains.length) R('act', 'pain', 'Pain above 3/10', pains.join('; ') + '. That body part is out for that session. Same spot hurting for more than a week: see a physio.');
    const parts = {};
    dates.forEach((d) => { ((D(d).checkin && D(d).checkin.niggles) || []).forEach((n) => { if (E.num(n.score) >= 1) (parts[n.part.toLowerCase()] = parts[n.part.toLowerCase()] || []).push(d); }); });
    Object.keys(parts).forEach((p) => {
      const ds = parts[p].sort();
      let run = 1, best = 1;
      for (let i = 1; i < ds.length; i++) { run = E.addDays(ds[i - 1], 1) === ds[i] ? run + 1 : 1; best = Math.max(best, run); }
      if (best >= 3) R('warn', 'niggle-' + p, `Niggle lasting ${best} days: ${p}`, 'The plan\'s check is "no niggle lasting more than 3 days". Ease the load on that area and watch it.');
    });
    const stiff = dates.filter((d) => D(d).checkin && D(d).checkin.achilles);
    if (stiff.length) R('act', 'achilles', 'Achilles stiff in the morning', stiff.map((d) => E.fmt(d)).join(', ') + '. Skip the next run and the next plyometric session.');

    /* resting heart rate */
    if (rhrs.length >= 3 && prevRhrs.length >= 3) {
      const d = E.r1(E.avg(rhrs) - E.avg(prevRhrs));
      if (d >= 3) R('warn', 'rhr', 'Resting heart rate creeping up', `Average ${E.r1(E.avg(rhrs))} bpm vs ${E.r1(E.avg(prevRhrs))} last week (+${d}). The plan says cut volume if this keeps rising. (Threshold of +3 bpm is this app's choice.)`);
    }

    /* sleep */
    const sleepAvg = sleeps.length >= 3 ? E.r1(E.avg(sleeps)) : null;
    if (sleepAvg != null && targets.sleepH && sleepAvg < targets.sleepH - 0.5) R('warn', 'sleep', `Sleep averaged ${sleepAvg} h`, `Target ${targets.sleepH} h. The schedule doc calls sleep the thing to protect above everything else.`);

    /* nutrition */
    if (kcalRange && pRange) {
      if (foodDays.length < 4) R('info', 'food-data', 'Not enough food days logged', `${foodDays.length} of 7 days have meals logged. No nutrition conclusion and no target change until at least 4 days are logged.`);
      else R('info', 'food', `${inRange} of ${foodDays.length} complete days on target`, `Average ${E.r0(E.avg(foodTotals.map((t) => t.kcal)))} kcal and ${E.r0(E.avg(foodTotals.map((t) => t.p)))} g protein (target ${kcalRange[0]}-${kcalRange[1]} kcal, ${pRange[0]}-${pRange[1]} g). On target = within 100 kcal of range and protein within 10 g of the lower bound.`);
    }

    /* time trial */
    const trial = E.latestTrial(days);
    if (trial) R('ok', 'trial', `Trial speed ${trial.speed} km/h (${E.fmtMins(trial.minutes)} for 5K)`, `Speeds from week 4: 1-min reps ${trial.reps1} km/h, 3-4 min reps ${trial.reps34} km/h, blocks and continuous runs ${trial.blocks} km/h.`);

    return {
      ws, we, week: info.week, complete, targets,
      metrics: {
        weightAvg7: avgW, weightPrevAvg7: prevAvgW,
        weightChange: avgW != null && prevAvgW != null ? E.r1(avgW - prevAvgW) : null,
        weighIns: weights.length,
        sleepAvgH: sleepAvg, sleepNights: sleeps.length,
        rhrAvg: rhrs.length ? E.r1(E.avg(rhrs)) : null, rhrPrevAvg: prevRhrs.length ? E.r1(E.avg(prevRhrs)) : null,
        stepsAvg: steps.length ? E.r0(E.avg(steps)) : null,
        foodDaysComplete: foodDays.length,
        kcalAvg: foodTotals.length ? E.r0(E.avg(foodTotals.map((t) => t.kcal))) : null,
        proteinAvg: foodTotals.length ? E.r0(E.avg(foodTotals.map((t) => t.p))) : null,
        sessionsPlanned: sess.length,
        sessionsDone: count((s) => s.status === 'done'),
        sessionsModified: count((s) => s.status === 'modified'),
        sessionsSkipped: count((s) => s.status === 'skipped'),
        sessionsUnlogged: count((s) => s.status === 'unlogged'),
        sessionsPending: count((s) => s.status === 'pending')
      },
      sessions: sess,
      progression: prog,
      rules
    };
  };

  /* Everything Claude needs for the narrative, as plain text. */
  E.buildPrompt = (plan, report, history) => {
    const slim = {
      week: report.week, from: report.ws, to: report.we, metrics: report.metrics, targets: report.targets,
      sessions: report.sessions.map((s) => `${s.date} ${s.title}: ${s.status}${s.reason ? ' (' + s.reason + ')' : ''}`),
      ruleOutputs: report.rules.map((r) => `[${r.level}] ${r.title}: ${r.text}`),
      liftProgression: report.progression
    };
    return [
      'You are my training coach. Write my weekly review from the data below.',
      'Rules for the review:',
      '- Direct and specific. Name dates and numbers. No praise padding, no generic tips.',
      '- The "ruleOutputs" are already computed from my plan; use them, do not contradict them.',
      '- If data is missing, say exactly what is missing and make no adjustment based on it. Never invent numbers.',
      '- Do not diagnose injuries. Pain or illness patterns: follow the plan\'s pain rule and say when to see a physio.',
      '- Sections: 1) Verdict (one paragraph). 2) What went well / what did not, tied to logged data. 3) Sleep and food effects on training (only if enough data). 4) Next week: concrete changes (loads per lift, run speeds, advance or repeat, one thing to fix). 5) Watch list.',
      '- Keep it under 450 words.',
      '',
      'Plan: ' + plan.name + '. ' + (plan.summary || ''),
      'Plan rules:\n' + (plan.rules || []).map((r) => '- ' + r).join('\n'),
      '',
      'This week (JSON):\n' + JSON.stringify(slim, null, 1),
      history && history.length ? '\nPrevious reviews (newest first):\n' + history.map((h) => `Week of ${h.ws}: ${h.text.slice(0, 700)}`).join('\n---\n') : ''
    ].join('\n');
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = E;
  else root.E = E;
})(typeof window !== 'undefined' ? window : globalThis);
