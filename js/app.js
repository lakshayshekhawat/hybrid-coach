/* Hybrid Coach: UI. Screens: Today, Food, Week, Review, More. */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const S = {
    plan: null, settings: {}, days: {}, reviews: {},
    date: E.today(), weekStart: E.weekStart(E.today()),
    tab: 'today', open: {}, ready: false, loadError: '',
    sync: 'idle', timers: {}, gen: { busy: false, text: '', err: '' }, canSample: false, notice: ''
  };

  /* ---------- plan + settings ---------- */
  function resolvePlan() {
    const reg = window.PLANS || {};
    let id = S.settings.planId || (reg.lakshay ? 'lakshay' : 'starter');
    let p = reg[id];
    if (!p) { id = 'starter'; p = reg.starter; }
    if (p.build) p = p.build(S.settings.planStart || E.weekStart(E.today()));
    S.plan = p;
  }
  const targets = () => Object.assign({}, S.plan.targets, S.settings.targets || {});

  /* ---------- day documents ---------- */
  function dayDoc(date) {
    if (!S.days[date]) S.days[date] = { date, checkin: {}, meals: [], sessions: {} };
    const d = S.days[date];
    d.checkin = d.checkin || {}; d.meals = d.meals || []; d.sessions = d.sessions || {};
    return d;
  }
  const getPath = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  function setPath(o, path, val) {
    const ks = path.split('.');
    let cur = o;
    for (let i = 0; i < ks.length - 1; i++) { if (cur[ks[i]] == null || typeof cur[ks[i]] !== 'object') cur[ks[i]] = {}; cur = cur[ks[i]]; }
    if (val === null || val === '' || val === undefined) delete cur[ks[ks.length - 1]];
    else cur[ks[ks.length - 1]] = val;
  }
  function ensureSession(day, key) {
    const s = E.sessionsFor(S.plan, day.date).find((x) => x.key === key);
    const rec = (day.sessions[key] = day.sessions[key] || {});
    if (s) { rec.title = s.title; rec.kind = s.kind; if (s.kind === 'run') { rec.log = rec.log || {}; rec.log.kind = s.run.type; } }
    return rec;
  }
  function dirty(date) {
    S.sync = 'saving'; paintSync();
    clearTimeout(S.timers[date]);
    S.timers[date] = setTimeout(async () => {
      try { await Store.saveDay(date, S.days[date]); S.sync = 'saved'; }
      catch (e) { S.sync = 'error'; }
      paintSync();
    }, 500);
  }
  function paintSync() {
    const el = $('#sync'); if (!el) return;
    const m = { idle: '', saving: 'Saving…', saved: 'Saved', error: 'Not saved. Check your connection; changes are kept on this page until you reload.' };
    el.textContent = m[S.sync] || '';
    el.dataset.state = S.sync;
  }

  /* ---------- small view helpers ---------- */
  const fld = (label, html, cls) => `<label class="fld ${cls || ''}"><span>${label}</span>${html}</label>`;
  function inp(f, o) {
    o = o || {};
    const day = dayDoc(S.date);
    const v = getPath(day, f);
    const t = o.t || 's';
    const val = t === 'b' ? '' : esc(v == null ? '' : v);
    if (t === 'b') return `<input type="checkbox" data-f="${f}" data-t="b" ${v ? 'checked' : ''}>`;
    return `<input type="${o.type || 'text'}" ${o.type === 'time' ? '' : 'inputmode="' + (o.mode || (t === 'n' ? 'decimal' : 'text')) + '"'} data-f="${f}" data-t="${t}" value="${val}" placeholder="${esc(o.ph || '')}" ${o.id ? 'id="' + o.id + '"' : ''} autocomplete="off">`;
  }
  function sel(f, opts, o) {
    const v = getPath(dayDoc(S.date), f);
    return `<select data-f="${f}" data-t="s">${['<option value=""></option>'].concat(opts.map((x) => { const [val, lab] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(val)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(lab)}</option>`; })).join('')}</select>`;
  }
  const num = (n, d) => (n == null ? '-' : (Math.round(n * Math.pow(10, d || 0)) / Math.pow(10, d || 0)).toString());
  const pct = (v, lo) => Math.max(0, Math.min(100, lo ? (v / lo) * 100 : 0));
  function md(text) {
    const lines = esc(text).split('\n');
    let out = '', list = false;
    lines.forEach((ln) => {
      const b = ln.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      if (/^\s*[-*] /.test(ln)) { if (!list) { out += '<ul>'; list = true; } out += '<li>' + b.replace(/^\s*[-*] /, '') + '</li>'; return; }
      if (list) { out += '</ul>'; list = false; }
      if (/^#{1,4} /.test(ln)) out += '<h4>' + b.replace(/^#{1,4} /, '') + '</h4>';
      else if (ln.trim()) out += '<p>' + b + '</p>';
    });
    return out + (list ? '</ul>' : '');
  }

  /* ---------- date bar ---------- */
  function dateBar() {
    const d = S.date, info = E.planInfo(S.plan, d), isToday = d === E.today();
    const chips = [];
    if (info.week != null) chips.push(`<span class="chip">Run plan week ${info.week}</span>`);
    if (info.reEntry) chips.push('<span class="chip chip-warn">Re-entry: 70% loads</span>');
    if (info.cutback) chips.push('<span class="chip chip-warn">Cutback week</span>');
    if (info.before) chips.push('<span class="chip">Before plan start</span>');
    const ms = E.nextMilestone(S.plan, E.today());
    let msTxt = '';
    if (ms) { const n = Math.round((E.parse(ms.date) - E.parse(E.today())) / 864e5); msTxt = `<p class="ms">${esc(ms.label)} · ${E.fmt(ms.date, { day: 'numeric', month: 'short' })} · ${n === 0 ? 'today' : n + ' days'}</p>`; }
    return `<div class="datebar">
      <button class="icon-btn" data-act="day" data-d="-1" aria-label="Previous day">‹</button>
      <div class="dt"><h1>${E.fmt(d, { weekday: 'long' })}</h1><p>${E.fmt(d, { day: 'numeric', month: 'long', year: 'numeric' })}${isToday ? '' : ' <button class="link" data-act="today">Back to today</button>'}</p></div>
      <button class="icon-btn" data-act="day" data-d="1" aria-label="Next day">›</button>
    </div><div class="chips">${chips.join('')}</div>${msTxt}`;
  }

  /* ---------- nutrition ---------- */
  function totalsCard() {
    const day = dayDoc(S.date), t = E.dayTotals(day), tg = targets();
    const bar = (label, v, rng, unit) => {
      if (!rng) return `<div class="bar"><div class="bar-h"><span>${label}</span><b>${num(v)} ${unit}</b></div><div class="track"><i style="width:0"></i></div><small>Set a target in More</small></div>`;
      const left = rng[0] - v;
      const over = v > rng[1];
      const state = over ? 'over' : v >= rng[0] ? 'ok' : '';
      const note = over ? `${num(v - rng[1])} ${unit} over` : left > 0 ? `${num(left)} ${unit} to reach ${rng[0]}` : 'In range';
      return `<div class="bar ${state}"><div class="bar-h"><span>${label}</span><b>${num(v)} <em>/ ${rng[0]}-${rng[1]} ${unit}</em></b></div><div class="track"><i style="width:${pct(v, rng[1])}%"></i></div><small>${note}</small></div>`;
    };
    return `<section class="card"><h2>Food today</h2>${bar('Calories', t.kcal, tg.kcal, 'kcal')}${bar('Protein', t.p, tg.protein, 'g')}
      <p class="sub">${t.n} meal${t.n === 1 ? '' : 's'} · carbs ${num(t.c)} g · fat ${num(t.f)} g</p></section>`;
  }
  function recentMeals() {
    const seen = new Map();
    Object.keys(S.days).sort().reverse().slice(0, 30).forEach((d) => (S.days[d].meals || []).slice().reverse().forEach((m) => {
      const k = [m.label, m.kcal, m.p].join('|');
      if (!seen.has(k) && seen.size < 8) seen.set(k, m);
    }));
    return [...seen.values()];
  }
  function mealForm() {
    const rec = recentMeals();
    return `<section class="card"><h2>Add a meal</h2>
      <form data-form="meal" class="grid g2">
        ${fld('Meal', '<input type="text" id="m-label" placeholder="e.g. Chicken rice bowl" autocomplete="off">', 'span2')}
        ${fld('Calories', '<input type="text" inputmode="decimal" id="m-kcal" placeholder="kcal" autocomplete="off">')}
        ${fld('Protein (g)', '<input type="text" inputmode="decimal" id="m-p" placeholder="g" autocomplete="off">')}
        ${fld('Carbs (g, optional)', '<input type="text" inputmode="decimal" id="m-c" autocomplete="off">')}
        ${fld('Fat (g, optional)', '<input type="text" inputmode="decimal" id="m-f" autocomplete="off">')}
        ${fld('Time (blank = now)', '<input type="time" id="m-t">')}
        <div class="end"><button class="btn primary" type="submit">Add meal</button></div>
      </form>
      ${rec.length ? `<p class="sub">Eat it again? Tap to add now:</p><div class="chips">${rec.map((m, i) => `<button class="chip chip-btn" data-act="recent" data-i="${i}">${esc(m.label || 'Meal')} · ${num(E.num(m.kcal))} kcal · ${num(E.num(m.p))} g</button>`).join('')}</div>` : ''}
    </section>`;
  }
  function mealList() {
    const day = dayDoc(S.date);
    const rows = day.meals.map((m, i) => `<li><span class="mt">${esc(m.t || '')}</span><span class="ml">${esc(m.label || 'Meal')}</span><span class="mv">${num(E.num(m.kcal))} kcal · ${num(E.num(m.p))} g P${m.c ? ' · ' + num(E.num(m.c)) + ' C' : ''}${m.f ? ' · ' + num(E.num(m.f)) + ' F' : ''}</span><button class="icon-btn sm" data-act="delmeal" data-i="${i}" aria-label="Delete meal">×</button></li>`).join('');
    return `<section class="card"><h2>Meals</h2>${rows ? `<ul class="meals">${rows}</ul>` : '<p class="sub">Nothing logged for this day yet.</p>'}
      </section>`;
  }
  function addMeal(m) {
    const day = dayDoc(S.date);
    day.meals.push(Object.assign({ id: Date.now().toString(36) }, m));
    dirty(S.date); render();
  }

  /* ---------- check-in ---------- */
  function checkinCard() {
    const day = dayDoc(S.date), c = day.checkin;
    const h = E.sleepHours(c.bed, c.wake);
    const tg = targets();
    const niggles = (c.niggles || []).map((n, i) => `<li><span>${esc(n.part)}</span><b>${esc(n.score)}/10</b><button class="icon-btn sm" data-act="delniggle" data-i="${i}" aria-label="Remove niggle">×</button></li>`).join('');
    return `<section class="card"><h2>Morning check-in</h2>
      <div class="grid g3">
        ${fld('Weight (kg)', inp('checkin.weight', { t: 'n', ph: 'kg' }))}
        ${fld('Resting HR', inp('checkin.rhr', { t: 'n', ph: 'bpm', mode: 'numeric' }))}
        ${fld('Steps yesterday', inp('checkin.steps', { t: 'n', ph: tg.steps ? 'goal ' + tg.steps : '', mode: 'numeric' }))}
        ${fld('Lights out', inp('checkin.bed', { t: 's', type: 'time' }))}
        ${fld('Woke up', inp('checkin.wake', { t: 's', type: 'time' }))}
        <div class="fld"><span>Sleep</span><b class="big" id="live-sleep">${h != null ? h + ' h' : '-'}</b></div>
      </div>
      <label class="check"><input type="checkbox" data-f="checkin.achilles" data-t="b" ${c.achilles ? 'checked' : ''}><span>Achilles stiff this morning</span></label>
      ${niggles ? `<ul class="niggles">${niggles}</ul>` : ''}
      <form data-form="niggle" class="row">
        <input type="text" id="n-part" placeholder="Niggle: body part (small ache)" autocomplete="off" aria-label="Niggle body part">
        <select id="n-score" aria-label="Niggle pain score, 1 mild to 10 worst" title="Pain 1 (mild) to 10 (worst)">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<option>${n}</option>`).join('')}</select>
        <button class="btn" type="submit">Add</button>
      </form>
      <details><summary>More: energy, waist</summary><div class="grid g2">
        ${fld('Energy / stress (1-5)', sel('checkin.energy', ['1', '2', '3', '4', '5']))}
        ${fld('Waist (cm, weekly)', inp('checkin.waist', { t: 'n', ph: 'cm' }))}
      </div></details>
    </section>`;
  }

  /* ---------- sessions ---------- */
  const KIND = { run: 'Run', lift: 'Gym', swim: 'Swim' };
  const STAT = { done: 'Done', modified: 'Modified', skipped: 'Skipped' };
  function statusRow(key, rec) {
    const btn = (s) => `<button class="seg ${rec.status === s ? 'on' : ''}" data-act="status" data-k="${key}" data-s="${s}" aria-pressed="${rec.status === s}">${STAT[s]}</button>`;
    const reason = rec.status === 'skipped' || rec.status === 'modified'
      ? `<div class="reason">${fld('Why', sel('sessions.' + key + '.reason', ['tired', 'pain', 'time', 'sick', 'travel', 'other']))}</div>` : '';
    return `<div class="segs" role="group" aria-label="Session status">${btn('done')}${btn('modified')}${btn('skipped')}</div>${reason}`;
  }
  function runBody(s, rec) {
    const r = s.run, L = (rec.log) || {};
    const pre = `sessions.run.log.`;
    const isTrial = r.type === 'tt' || r.type === 'attempt';
    const sp = E.speed(E.num(L.dist), E.mins(L.dur));
    const trial = isTrial && E.mins(L.dur) ? E.r1(300 / E.mins(L.dur)) : null;
    return `<p class="detail">${esc(r.detail)}</p>
      <div class="grid g3">
        ${fld('Duration (mm:ss or min)', inp(pre + 'dur', { t: 's', ph: isTrial ? '32:10' : r.mins ? String(r.mins) : '' }))}
        ${fld('Distance (km)', inp(pre + 'dist', { t: 'n', ph: isTrial ? '5' : '' }))}
        <div class="fld"><span>Avg speed</span><b class="big" id="live-speed">${sp != null ? sp + ' km/h' : '-'}</b></div>
        ${fld('Effort (RPE 1-10)', sel(pre + 'rpe', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(String)))}
        ${fld('Talk test', sel(pre + 'talk', [['pass', 'Passed'], ['fail', 'Failed']]))}
        ${fld('Walk breaks', inp(pre + 'walks', { t: 'n', mode: 'numeric' }))}
        ${r.type === 'quality' ? fld('Speed drops', inp(pre + 'drops', { t: 'n', mode: 'numeric' })) : ''}
        ${fld('Where', sel(pre + 'place', ['treadmill', 'road', 'track']))}
        ${fld('Pain (0 = none, 10 = worst)', inp(pre + 'pain', { t: 'n', mode: 'numeric' }))}
        ${fld('Pain where', inp(pre + 'painWhere', { t: 's', ph: 'e.g. left Achilles' }))}
      </div>
      ${isTrial ? `<p class="callout" id="live-trial">${trial ? `Trial speed: <b>${trial} km/h</b> (300 ÷ minutes). Monday speeds will be reset from this.` : 'Enter the 5K time to get the trial speed (300 ÷ minutes).'}</p>` : ''}
      ${fld('Notes (legs, heat, route)', inp(pre + 'note', { t: 's' }), 'span')}`;
  }
  function swimBody(s, rec) {
    const pre = 'sessions.' + s.key + '.log.';
    return `<div class="grid g3">
      ${fld('Duration (min)', inp(pre + 'dur', { t: 'n', mode: 'numeric' }))}
      ${fld('Distance (m)', inp(pre + 'dist', { t: 'n', mode: 'numeric' }))}
      ${fld('Shoulder pain (0 = none, 10 = worst)', inp(pre + 'shoulder', { t: 'n', mode: 'numeric' }))}
    </div>${fld('Technique note', inp(pre + 'note', { t: 's', ph: 'what felt off or good' }), 'span')}`;
  }
  function liftBody(s, rec) {
    const def = S.plan.sessions[s.ref];
    const pre = 'sessions.gym.log.';
    const info = E.planInfo(S.plan, S.date);
    const rows = def.items.map((i) => {
      const base = pre + 'items.' + i.id + '.';
      const it = getPath(dayDoc(S.date), 'sessions.gym.log.items.' + i.id) || {};
      if (!i.lift) {
        return `<li class="ex"><label class="check"><input type="checkbox" data-f="${base}done" data-t="b" ${it.done ? 'checked' : ''}><span><b>${esc(i.name)}</b> <em>${esc(i.dose)}</em>${i.note ? '<small>' + esc(i.note) + '</small>' : ''}</span></label></li>`;
      }
      const last = E.lastLift(S.days, i.id, S.date);
      const ph = Array(i.sets).fill(i.lo).join(',');
      return `<li class="ex lifted"><label class="check"><input type="checkbox" data-f="${base}done" data-t="b" ${it.done ? 'checked' : ''}><span><b>${esc(i.name)}</b> <em>${esc(i.dose)}</em>${i.note ? '<small>' + esc(i.note) + '</small>' : ''}</span></label>
        <div class="grid g4">
          ${fld('kg', inp(base + 'kg', { t: 'n', ph: last ? String(last.kg) : 'kg' }))}
          <div class="fld span2"><span>Reps per set</span><div class="inrow"><input type="text" inputmode="text" data-f="${base}reps" data-t="s" value="${esc(it.reps || '')}" placeholder="${ph}" autocomplete="off"><button type="button" class="chip chip-btn" data-act="fillreps" data-f="${base}reps" data-ph="${ph}">As planned</button></div></div>
          ${fld('Reps in reserve', sel(base + 'rir', ['0', '1', '2', '3', '4']))}
        </div>
        <div class="liftmeta"><label class="check"><input type="checkbox" data-f="${base}clean" data-t="b" ${it.clean ? 'checked' : ''}><span>Clean form on every set</span></label>${last ? `<small>Last: ${last.kg} kg${last.reps ? ' · ' + esc(last.reps) : ''} (${E.fmt(last.date, { day: 'numeric', month: 'short' })})</small>` : ''}</div>
      </li>`;
    }).join('');
    const reNote = info.reEntry ? '<p class="callout">Re-entry: pick about 70% of your last working weights, stop each set with 3 or more reps in reserve. Half the power sets. These first weights become your baseline.</p>' : '';
    return `<p class="detail">${esc(def.intro)}</p>${reNote}<ul class="exs">${rows}</ul>
      <div class="grid g2">${fld('Pain (0 = none, 10 = worst)', inp(pre + 'pain', { t: 'n', mode: 'numeric' }))}${fld('Pain where', inp(pre + 'painWhere', { t: 's' }))}</div>
      ${fld('Notes', inp(pre + 'note', { t: 's' }), 'span')}`;
  }
  function sessionCard(s) {
    const day = dayDoc(S.date), rec = day.sessions[s.key] || {};
    const open = S.open[S.date + s.key] !== undefined ? S.open[S.date + s.key] : false;
    const st = rec.status;
    const notes = (s.notes || []).map((n) => `<p class="callout">${esc(n)}</p>`).join('');
    const body = s.kind === 'run' ? runBody(s, rec) : s.kind === 'swim' ? swimBody(s, rec) : liftBody(s, rec);
    return `<section class="card sess k-${s.kind} ${st ? 's-' + st : ''}">
      <button class="sess-h" data-act="toggle" data-k="${s.key}" aria-expanded="${open}">
        <span class="kind">${KIND[s.kind]}</span>
        <span class="st"><b>${esc(s.title)}</b><small>${esc(s.when)}</small></span>
        <span class="pill ${st ? 'p-' + st : ''}">${st ? STAT[st] : 'To do'}</span>
      </button>
      ${open ? `<div class="sess-b">${notes}${body}${statusRow(s.key, rec)}</div>` : ''}
    </section>`;
  }
  function sessionsBlock() {
    const sess = E.sessionsFor(S.plan, S.date);
    const k = E.DAYS[E.dow(S.date)];
    const note = (S.plan.dayNotes || {})[k];
    if (!sess.length) return `<section class="card"><h2>Today's sessions</h2><p class="sub">Nothing scheduled${S.plan.runSchedule.length && (S.date < S.plan.start || S.date > S.plan.end) ? ' (outside the plan dates)' : ''}. ${note ? esc(note) : 'Rest day.'}</p></section>`;
    return `<h2 class="sec">Today's sessions</h2>${note ? `<p class="callout">${esc(note)}</p>` : ''}${sess.map(sessionCard).join('')}`;
  }

  /* ---------- views ---------- */
  function viewToday() { return dateBar() + sessionsBlock() + totalsCard() + mealForm() + checkinCard(); }
  function viewFood() { return dateBar() + totalsCard() + mealForm() + mealList(); }

  const DOT = { run: 'var(--run)', lift: 'var(--lift)', swim: 'var(--swim)' };
  function viewWeek() {
    const ws = S.weekStart, dates = E.range(ws, 7), today = E.today();
    const rep = E.weekReport(S.plan, S.days, ws, today, S.settings), m = rep.metrics;
    const cells = dates.map((d) => {
      const day = S.days[d] || {}, t = E.dayTotals(day);
      const dots = E.sessionsFor(S.plan, d).map((s) => {
        const st = day.sessions && day.sessions[s.key] && day.sessions[s.key].status;
        const fill = st === 'done' || st === 'modified';
        return `<i class="dot ${fill ? 'fill' : ''} ${st === 'skipped' ? 'skip' : ''}" style="--c:${DOT[s.kind]}" title="${esc(s.title)}${st ? ': ' + st : ''}"></i>`;
      }).join('');
      const w = E.num(day.checkin && day.checkin.weight);
      return `<button class="wd ${d === today ? 'today' : ''}" data-act="goday" data-d="${d}"><small>${E.fmt(d, { weekday: 'short' })}</small><b>${E.parse(d).getDate()}</b><span class="dots">${dots}</span><small>${t.kcal ? num(t.kcal) : '·'}</small><small>${w != null ? w : '·'}</small></button>`;
    }).join('');
    const tile = (l, v, s) => `<div class="tile"><small>${l}</small><b>${v}</b>${s ? '<em>' + s + '</em>' : ''}</div>`;
    const info = E.planInfo(S.plan, ws);
    const from = (() => { const a = E.addDays(today, -55); return a < S.plan.start ? S.plan.start : a; })();
    const to = today;
    return `<div class="datebar"><button class="icon-btn" data-act="week" data-d="-7" aria-label="Previous week">‹</button><div class="dt"><h1>${E.fmt(ws, { day: 'numeric', month: 'short' })} to ${E.fmt(E.addDays(ws, 6), { day: 'numeric', month: 'short' })}</h1><p>${info.week != null ? 'Run plan week ' + info.week : 'Outside the run plan'} ${rep.week == null ? '' : ''}<button class="link" data-act="thisweek">This week</button></p></div><button class="icon-btn" data-act="week" data-d="7" aria-label="Next week">›</button></div>
      <div class="weekgrid">${cells}</div>
      <p class="sub legend"><i class="dot fill" style="--c:var(--lift)"></i>Gym <i class="dot fill" style="--c:var(--run)"></i>Run <i class="dot fill" style="--c:var(--swim)"></i>Swim · filled = done, hollow = to do, struck = skipped. Under each day: kcal, weight.</p>
      <div class="tiles">
        ${tile('Sessions done', `${m.sessionsDone + m.sessionsModified}/${m.sessionsPlanned}`, m.sessionsSkipped ? m.sessionsSkipped + ' skipped' : '')}
        ${tile('Weight (7-day avg)', m.weightAvg7 != null ? m.weightAvg7 + ' kg' : 'n/a', m.weightChange != null ? (m.weightChange > 0 ? '+' : '') + m.weightChange + ' vs last week' : m.weighIns + ' weigh-ins (need 4)')}
        ${tile('Sleep (avg)', m.sleepAvgH != null ? m.sleepAvgH + ' h' : 'n/a', m.sleepNights + ' nights')}
        ${tile('Food (avg, logged days)', m.kcalAvg != null ? m.kcalAvg + ' kcal' : 'n/a', m.proteinAvg != null ? m.proteinAvg + ' g protein' : m.foodDaysComplete + ' days logged')}
        ${tile('Resting HR', m.rhrAvg != null ? m.rhrAvg + ' bpm' : 'n/a', m.rhrPrevAvg != null ? 'last week ' + m.rhrPrevAvg : '')}
        ${tile('Steps (avg)', m.stepsAvg != null ? m.stepsAvg : 'n/a', '')}
      </div>
      <h2 class="sec">Trends <small>${E.fmt(from, { day: 'numeric', month: 'short' })} to ${E.fmt(to, { day: 'numeric', month: 'short' })}</small></h2>
      <div class="charts">
        ${chart(E.weightSeries(S.days, from, to), { title: 'Weight', unit: 'kg', from, to, note: E.avgWeightEnding(S.days, to, 7) != null ? '7-day avg ' + E.avgWeightEnding(S.days, to, 7) + ' kg' : '7-day avg needs 4 weigh-ins' })}
        ${chart(E.runSpeedSeries(S.days, from, to), { title: 'Easy and long run speed (talk test passed)', unit: 'km/h', from, to, note: 'Rising at the same effort means the base is working' })}
        ${chart(E.liftSeries(S.days, from, to, 'squat'), { title: 'Back squat load', unit: 'kg', from, to })}
        ${chart(E.liftSeries(S.days, from, to, 'rdl'), { title: 'Heavy RDL load', unit: 'kg', from, to })}
        ${chart(E.sleepSeries(S.days, from, to), { title: 'Sleep', unit: 'h', from, to })}
        ${chart(E.rhrSeries(S.days, from, to), { title: 'Resting heart rate', unit: 'bpm', from, to })}
      </div>`;
  }

  function chart(pts, o) {
    const head = `<h4>${esc(o.title)}</h4>`;
    if (pts.length < 2) return `<div class="chart empty">${head}<p>Needs at least 2 entries (${pts.length} so far).</p></div>`;
    const W = 600, H = 150, L = 38, Rr = 14, T = 14, B = 22;
    const vs = pts.map((p) => p.v);
    let lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs);
    if (hi - lo < 1) { lo -= 0.5; hi += 0.5; }
    const padv = (hi - lo) * 0.15; lo -= padv; hi += padv;
    const t0 = E.parse(o.from).getTime(), t1 = Math.max(E.parse(o.to).getTime(), t0 + 864e5);
    const X = (d) => L + ((E.parse(d).getTime() - t0) / (t1 - t0)) * (W - L - Rr);
    const Y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    const path = pts.map((p, i) => (i ? 'L' : 'M') + X(p.date).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join(' ');
    const grid = [0, 0.5, 1].map((f) => { const v = lo + (hi - lo) * f; return `<line x1="${L}" x2="${W - Rr}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="gl"/><text x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end" class="gt">${(Math.round(v * 10) / 10)}</text>`; }).join('');
    const last = pts[pts.length - 1];
    const dots = pts.map((p) => `<g><circle cx="${X(p.date).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="14" fill="transparent"><title>${E.fmt(p.date, { day: 'numeric', month: 'short' })}: ${p.v} ${o.unit}</title></circle><circle cx="${X(p.date).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="3.5" class="pt" pointer-events="none"/></g>`).join('');
    return `<div class="chart">${head}${o.note ? `<p class="sub">${esc(o.note)}</p>` : ''}
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title)} from ${pts[0].v} to ${last.v} ${o.unit}">
        ${grid}<path d="${path}" class="ln"/>${dots}
        <text x="${Math.min(W - 2, X(last.date) + 0).toFixed(1)}" y="${(Y(last.v) - 9).toFixed(1)}" text-anchor="end" class="gl-end">${last.v} ${o.unit}</text>
        <text x="${L}" y="${H - 5}" class="gt">${E.fmt(o.from, { day: 'numeric', month: 'short' })}</text><text x="${W - Rr}" y="${H - 5}" text-anchor="end" class="gt">${E.fmt(o.to, { day: 'numeric', month: 'short' })}</text>
      </svg></div>`;
  }

  /* ---------- review ---------- */
  const LVL = { act: ['Action', 'lv-act'], warn: ['Watch', 'lv-warn'], ok: ['Good', 'lv-ok'], info: ['Note', 'lv-info'] };
  function viewReview() {
    const ws = S.weekStart, today = E.today();
    const rep = E.weekReport(S.plan, S.days, ws, today, S.settings);
    const saved = S.reviews[ws];
    const order = { act: 0, warn: 1, ok: 2, info: 3 };
    const rules = rep.rules.slice().sort((a, b) => order[a.level] - order[b.level]);
    const history = Object.keys(S.reviews).filter((k) => k < ws).sort().reverse().slice(0, 3).map((k) => ({ ws: k, text: S.reviews[k].text }));
    const prompt = E.buildPrompt(S.plan, rep, history);
    const isSun = E.dow(today) === 6 && today >= ws && today <= E.addDays(ws, 6);
    return `<div class="datebar"><button class="icon-btn" data-act="week" data-d="-7" aria-label="Previous week">‹</button><div class="dt"><h1>Weekly review</h1><p>${E.fmt(ws, { day: 'numeric', month: 'short' })} to ${E.fmt(E.addDays(ws, 6), { day: 'numeric', month: 'short' })} · <button class="link" data-act="thisweek">This week</button></p></div><button class="icon-btn" data-act="week" data-d="7" aria-label="Next week">›</button></div>
      ${isSun && !saved ? '<p class="callout">It\'s Sunday. After you log tonight\'s swim, generate the review below.</p>' : ''}
      ${!rep.complete ? '<p class="callout">This week is still running. The review below is a preview and updates as you log.</p>' : ''}
      <section class="card"><h2>What the plan\'s rules say</h2>
        ${rules.length ? rules.map((r) => `<div class="rule ${LVL[r.level][1]}"><span class="lv">${LVL[r.level][0]}</span><div><b>${esc(r.title)}</b><p>${esc(r.text)}</p></div></div>`).join('') : '<p class="sub">No rule fired yet. Log sessions and check-ins first.</p>'}
        <details><summary>This plan's rules</summary><ul class="plain">${(S.plan.rules || []).map((r) => '<li>' + esc(r) + '</li>').join('')}</ul></details>
      </section>
      <section class="card"><h2>Coach's read</h2>
        ${S.gen.busy ? '<p class="sub">Claude is writing…</p>' : ''}
        ${S.gen.err ? `<p class="callout warn">${esc(S.gen.err)}</p>` : ''}
        ${(S.gen.busy && S.gen.text) || saved ? `<div class="prose">${md(S.gen.busy ? S.gen.text : saved.text)}</div>${saved && !S.gen.busy ? `<p class="sub">Generated ${new Date(saved.at).toLocaleString()}</p>` : ''}` : (!S.gen.busy ? '<p class="sub">Not generated yet for this week.</p>' : '')}
        <div class="row wrap">
          ${S.canSample ? `<button class="btn primary" data-act="generate" ${S.gen.busy ? 'disabled' : ''}>${saved ? 'Regenerate' : 'Generate review with Claude'}</button>` : ''}
          <button class="btn" data-act="copyprompt">Copy prompt for Claude</button>
        </div>
        ${S.canSample ? '' : '<p class="sub">Generating inside this page needs Claude. Outside Claude, copy the prompt and paste it into any Claude chat.</p>'}
        <details><summary>Show the prompt</summary><textarea readonly rows="10" id="prompt-box">${esc(prompt)}</textarea></details>
      </section>`;
  }

  async function generate() {
    if (S.gen.busy) return;
    S.gen = { busy: true, text: '', err: '' }; render();
    try {
      const sample = await window.claude.use('sample');
      if (!sample) throw new Error('Claude is not available in this view.');
      const rep = E.weekReport(S.plan, S.days, S.weekStart, E.today(), S.settings);
      const history = Object.keys(S.reviews).filter((k) => k < S.weekStart).sort().reverse().slice(0, 3).map((k) => ({ ws: k, text: S.reviews[k].text }));
      const prompt = E.buildPrompt(S.plan, rep, history);
      let last = 0;
      const res = await sample(prompt, { modelTier: 'default', onText: ({ text }) => { S.gen.text = text; const now = Date.now(); if (now - last > 400) { last = now; const p = $('.prose'); if (p) p.innerHTML = md(text); } } });
      const text = (res && res.text) || S.gen.text;
      if (!text) throw new Error('Claude returned no text.');
      const rec = { ws: S.weekStart, text, at: Date.now() };
      S.reviews[S.weekStart] = rec;
      await Store.saveReview(S.weekStart, rec);
      S.gen = { busy: false, text: '', err: '' };
    } catch (e) {
      const msg = e && e.code === 'rate_limited' ? 'Claude is rate limited right now. Try again in a few minutes.' : e && e.code === 'not_granted' ? 'Claude access was not granted for this page.' : 'Could not generate the review: ' + (e && e.message ? e.message : 'unknown error') + '. You can still copy the prompt.';
      S.gen = { busy: false, text: '', err: msg };
    }
    render();
  }

  /* ---------- more: settings, export/import ---------- */
  function exportJSON() {
    return JSON.stringify({ app: 'hybrid-coach', version: 1, exportedAt: new Date().toISOString(), settings: S.settings, days: S.days, reviews: S.reviews }, null, 1);
  }
  function viewMore() {
    const tg = targets(), reg = window.PLANS || {};
    const modeTxt = { claude: 'Synced in your Claude account. Opens the same on phone and desktop.', local: 'Saved in this browser only. Export regularly. To sync devices, open the app inside Claude.', memory: 'Storage is blocked here, so nothing is saved. Allow site data or use another browser.' }[Store.mode];
    const planOpts = Object.keys(reg).map((id) => `<option value="${id}" ${S.plan.id === id ? 'selected' : ''}>${esc(reg[id].name)}</option>`).join('');
    const isStarter = S.plan.id === 'starter';
    const r2 = (a, i) => (a ? a[i] : '');
    return `<h2 class="sec">Settings</h2>
      <section class="card"><h2>Plan</h2>
        <label class="fld"><span>Active plan</span><select id="s-plan">${planOpts}</select></label>
        <p class="sub">${esc(S.plan.summary || '')}</p>
        ${isStarter ? fld('Plan starts on (a Monday)', `<input type="date" id="s-start" value="${esc(S.plan.start)}">`) : ''}
      </section>
      <section class="card"><h2>Daily targets</h2>
        <div class="grid g2">
          ${fld('Calories min', `<input type="text" inputmode="numeric" id="s-k0" value="${r2(tg.kcal, 0)}">`)}${fld('Calories max', `<input type="text" inputmode="numeric" id="s-k1" value="${r2(tg.kcal, 1)}">`)}
          ${fld('Protein min (g)', `<input type="text" inputmode="numeric" id="s-p0" value="${r2(tg.protein, 0)}">`)}${fld('Protein max (g)', `<input type="text" inputmode="numeric" id="s-p1" value="${r2(tg.protein, 1)}">`)}
          ${fld('Sleep target (h)', `<input type="text" inputmode="decimal" id="s-sl" value="${tg.sleepH || ''}">`)}${fld('Steps target', `<input type="text" inputmode="numeric" id="s-st" value="${tg.steps || ''}">`)}
        </div><div class="row"><button class="btn primary" data-act="savesettings">Save settings</button><span class="sub" id="settings-msg"></span></div>
      </section>
      <section class="card"><h2>Your data</h2>
        <p class="sub">${modeTxt}</p>
        <div class="row wrap"><button class="btn" data-act="export">Download export (JSON)</button><button class="btn" data-act="copyexport">Copy export</button></div>
        <details><summary>Import a backup</summary><textarea id="import-box" rows="5" placeholder="Paste exported JSON here"></textarea><div class="row"><button class="btn" data-act="import">Import</button><input type="file" id="import-file" accept="application/json,.json" aria-label="Import file"><span class="sub" id="import-msg"></span></div></details>
      </section>
      <section class="card"><h2>About</h2>
        <p class="sub">Hybrid Coach is a personal training log with a weekly review. It is a tool for tracking, not medical advice. Pain that persists, or anything that changes how you move, is a reason to see a physio or doctor.</p>
      </section>`;
  }
  async function saveSettings() {
    const g = (id) => { const v = E.num($('#' + id).value); return v; };
    const k0 = g('s-k0'), k1 = g('s-k1'), p0 = g('s-p0'), p1 = g('s-p1');
    const t = {};
    t.kcal = k0 != null && k1 != null ? [k0, k1] : null;
    t.protein = p0 != null && p1 != null ? [p0, p1] : null;
    t.sleepH = g('s-sl'); t.steps = g('s-st');
    S.settings.targets = t;
    try { await Store.saveSettings(S.settings); $('#settings-msg').textContent = 'Saved.'; }
    catch (e) { $('#settings-msg').textContent = 'Could not save. Try again.'; }
  }
  async function doImport(text) {
    const msg = $('#import-msg');
    try {
      const o = JSON.parse(text);
      if (!o || o.app !== 'hybrid-coach' || typeof o.days !== 'object') throw new Error('This is not a Hybrid Coach export.');
      let n = 0;
      for (const d of Object.keys(o.days)) { const doc = o.days[d]; if (doc && doc.date === d && /^\d{4}-\d{2}-\d{2}$/.test(d)) { S.days[d] = doc; await Store.saveDay(d, doc); n++; } }
      if (o.reviews) for (const k of Object.keys(o.reviews)) { S.reviews[k] = o.reviews[k]; await Store.saveReview(k, o.reviews[k]); }
      if (o.settings && typeof o.settings === 'object') { S.settings = Object.assign({}, S.settings, o.settings); await Store.saveSettings(S.settings); resolvePlan(); }
      msg.textContent = `Imported ${n} days.`; render();
    } catch (e) { msg.textContent = 'Import failed: ' + e.message; }
  }
  async function download() {
    const data = exportJSON(), name = 'hybrid-coach-' + E.today() + '.json';
    try {
      if (window.claude && window.claude.use) {
        const dl = await window.claude.use('downloads');
        if (dl) { await dl.save({ filename: name, data: new Blob([data], { type: 'application/json' }) }); return; }
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { copy(data, 'Download was blocked, so the export was copied instead. Paste it into a file.'); }
  }
  async function copy(text, okMsg) {
    try { await navigator.clipboard.writeText(text); toast(okMsg || 'Copied.'); }
    catch (e) { toast('Copy was blocked here. Use "Show the prompt" and select the text.'); }
  }
  function toast(t) { const el = $('#toast'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 3500); }

  /* ---------- shell + render ---------- */
  const TABS = [['today', 'Today'], ['food', 'Food'], ['week', 'Week'], ['review', 'Review'], ['more', 'More']];
  function render() {
    const y = window.scrollY;
    const app = $('#app');
    if (!S.ready) {
      app.innerHTML = S.loadError ? `<div class="card"><h2>Could not load your log</h2><p>${esc(S.loadError)}</p><button class="btn primary" data-act="retry">Try again</button></div>` : '<p class="loading">Loading your log…</p>';
      return;
    }
    const views = { today: viewToday, food: viewFood, week: viewWeek, review: viewReview, more: viewMore };
    const banner = Store.mode === 'local' ? '<p class="banner">Saved in this browser only. Export from More to keep a backup.</p>' : Store.mode === 'memory' ? '<p class="banner warn">Storage is blocked: nothing will be saved.</p>' : '';
    app.innerHTML = `<header class="top"><span class="brand">Hybrid Coach</span><span id="sync" class="sync"></span></header>${banner}<main>${views[S.tab]()}</main>
      <nav class="tabs" aria-label="Sections">${TABS.map(([k, l]) => `<button data-act="tab" data-t="${k}" class="${S.tab === k ? 'on' : ''}" ${S.tab === k ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav><div id="toast" class="toast" role="status"></div>`;
    paintSync();
    window.scrollTo(0, y);
  }
  function updateLive() {
    const day = dayDoc(S.date);
    const h = E.sleepHours(day.checkin.bed, day.checkin.wake);
    const a = $('#live-sleep'); if (a) a.textContent = h != null ? h + ' h' : '-';
    const L = (day.sessions.run && day.sessions.run.log) || {};
    const b = $('#live-speed'); if (b) { const sp = E.speed(E.num(L.dist), E.mins(L.dur)); b.textContent = sp != null ? sp + ' km/h' : '-'; }
    const c = $('#live-trial'); if (c) { const m = E.mins(L.dur); c.innerHTML = m ? `Trial speed: <b>${E.r1(300 / m)} km/h</b> (300 ÷ minutes). Monday speeds will be reset from this.` : 'Enter the 5K time to get the trial speed (300 ÷ minutes).'; }
  }

  /* ---------- events ---------- */
  // Reflect an auto-set status in place (a full render() would drop focus from the field being edited).
  function showStatus(key, st) {
    document.querySelectorAll(`[data-act="status"][data-k="${key}"]`).forEach((b) => {
      const on = b.dataset.s === st; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    });
    const head = document.querySelector(`[data-act="toggle"][data-k="${key}"]`);
    if (!head) return;
    const card = head.closest('.sess');
    if (card) { card.classList.remove('s-done', 's-modified', 's-skipped'); card.classList.add('s-' + st); }
    const pill = head.querySelector('.pill');
    if (pill) { pill.className = 'pill p-' + st; pill.textContent = STAT[st]; }
  }
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 's-plan') { S.settings.planId = t.value; Store.saveSettings(S.settings); resolvePlan(); S.date = E.today(); S.weekStart = E.weekStart(S.date); render(); return; }
    if (t.id === 's-start') { if (t.value) { S.settings.planStart = E.weekStart(t.value); Store.saveSettings(S.settings); resolvePlan(); render(); } return; }
    if (t.id === 'import-file') { const f = t.files[0]; if (f) f.text().then(doImport); return; }
    const f = t.dataset && t.dataset.f; if (!f) return;
    const day = dayDoc(S.date);
    let v = t.type === 'checkbox' ? t.checked : t.value;
    if (t.dataset.t === 'n') v = E.num(v);
    if (t.type === 'checkbox' && !v) v = null;
    if (f.startsWith('sessions.')) {
      const key = f.split('.')[1];
      const rec = ensureSession(day, key);
      if (f.includes('.log.') && !rec.status) { rec.status = 'done'; showStatus(key, 'done'); }
    }
    setPath(day, f, v);
    dirty(S.date);
    if (f === 'foodDone' || f.endsWith('.status') || (f.startsWith('sessions.') && f.includes('.log.') && t.type === 'checkbox')) { /* no re-render needed */ }
    updateLive();
  });

  document.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.target.dataset.form;
    if (form === 'meal') {
      const label = $('#m-label').value.trim(), kcal = E.num($('#m-kcal').value), p = E.num($('#m-p').value);
      if (kcal == null && p == null) { toast('Enter calories or protein for the meal.'); return; }
      addMeal({ t: $('#m-t').value || E.nowHM(), label: label || 'Meal', kcal, p, c: E.num($('#m-c').value), f: E.num($('#m-f').value) });
    }
    if (form === 'niggle') {
      const part = $('#n-part').value.trim(); if (!part) return;
      const day = dayDoc(S.date); day.checkin.niggles = (day.checkin.niggles || []).concat([{ part, score: Number($('#n-score').value) }]);
      dirty(S.date); render();
    }
  });

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act, day = () => dayDoc(S.date);
    if (a === 'tab') { S.tab = b.dataset.t; render(); window.scrollTo(0, 0); }
    else if (a === 'day') { S.date = E.addDays(S.date, Number(b.dataset.d)); render(); }
    else if (a === 'today') { S.date = E.today(); render(); }
    else if (a === 'goday') { S.date = b.dataset.d; S.tab = 'today'; render(); window.scrollTo(0, 0); }
    else if (a === 'week') { S.weekStart = E.addDays(S.weekStart, Number(b.dataset.d)); S.gen = { busy: false, text: '', err: '' }; render(); }
    else if (a === 'thisweek') { S.weekStart = E.weekStart(E.today()); render(); }
    else if (a === 'toggle') { const k = S.date + b.dataset.k; S.open[k] = !S.open[k]; render(); }
    else if (a === 'status') {
      const rec = ensureSession(day(), b.dataset.k);
      rec.status = rec.status === b.dataset.s ? null : b.dataset.s; if (!rec.status) delete rec.status;
      if (rec.status === 'done' || !rec.status) delete rec.reason;
      dirty(S.date); render();
    }
    else if (a === 'delmeal') { day().meals.splice(Number(b.dataset.i), 1); dirty(S.date); render(); }
    else if (a === 'recent') { const m = recentMeals()[Number(b.dataset.i)]; if (m) addMeal({ t: E.nowHM(), label: m.label, kcal: m.kcal, p: m.p, c: m.c, f: m.f }); }
    else if (a === 'delniggle') { (day().checkin.niggles || []).splice(Number(b.dataset.i), 1); dirty(S.date); render(); }
    else if (a === 'fillreps') { const inpEl = document.querySelector('input[data-f="' + b.dataset.f + '"]'); if (inpEl) { inpEl.value = b.dataset.ph; inpEl.dispatchEvent(new Event('change', { bubbles: true })); } }
    else if (a === 'generate') generate();
    else if (a === 'copyprompt') { const t = $('#prompt-box'); copy(t ? t.value : '', 'Prompt copied. Paste it into a Claude chat.'); }
    else if (a === 'export') download();
    else if (a === 'copyexport') copy(exportJSON(), 'Export copied.');
    else if (a === 'import') doImport($('#import-box').value);
    else if (a === 'savesettings') saveSettings();
    else if (a === 'retry') boot();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('[data-form="meal"] input')) { e.preventDefault(); e.target.form.requestSubmit(); }
  });

  /* ---------- boot ---------- */
  async function boot() {
    S.ready = false; S.loadError = ''; render();
    try {
      await Store.init();
      S.settings = (await Store.loadSettings()) || {};
      resolvePlan();
      S.days = await Store.loadDays();
      S.reviews = await Store.loadReviews();
      S.ready = true;
      render();
      if (window.claude && window.claude.use) {
        window.claude.use('sample').then((s) => { if (s) { S.canSample = true; if (S.tab === 'review') render(); } }).catch(() => {});
      }
    } catch (e) {
      S.loadError = 'Your saved data did not load (' + (e && e.message ? e.message : 'unknown error') + '). Nothing was changed.';
      render();
    }
  }
  boot();
})();
