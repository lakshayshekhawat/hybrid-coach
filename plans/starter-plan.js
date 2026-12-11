/* Starter plan: a generic beginner week (3 runs, 2 lifts, 2 swims). An example to edit or replace,
   not medical advice. build(startMonday) returns a concrete plan with dated runs. */
(function () {
  window.PLANS = window.PLANS || {};

  const lift = (id, name, dose, o) => Object.assign({ id, name, dose, lift: true, sets: 3, lo: 8, inc: 0 }, o || {});
  const it = (id, name, dose, note) => ({ id, name, dose, note: note || '' });

  const sessions = {
    fullA: {
      title: 'Full body A',
      intro: 'Pick weights you can move with clean form and 2-3 reps left in the tank.',
      items: [
        lift('goblet', 'Goblet squat', '3 x 8', { inc: 5 }),
        lift('bench', 'Bench press or push-up', '3 x 8', { inc: 2.5 }),
        lift('row', 'Seated cable row', '3 x 10', { lo: 10, inc: 2.5 }),
        lift('rdl', 'Romanian deadlift', '3 x 10', { lo: 10, inc: 5 }),
        it('plank', 'Plank', '3 x 30 s')
      ]
    },
    fullB: {
      title: 'Full body B',
      intro: 'Same rule: clean form, 2-3 reps in reserve.',
      items: [
        lift('legpress', 'Leg press', '3 x 10', { lo: 10, inc: 5 }),
        lift('ohp', 'Overhead press', '3 x 8', { inc: 2.5 }),
        lift('latpd', 'Lat pulldown', '3 x 10', { lo: 10, inc: 2.5 }),
        lift('hipthrust', 'Hip thrust', '3 x 10', { lo: 10, inc: 5 }),
        it('deadbug', 'Dead bug', '3 x 10')
      ]
    }
  };

  // Run/walk progression: [quality title, easy minutes, long minutes]
  const PROG = [
    ['8 x 1 min run, 2 min walk', 20, 25],
    ['8 x 90 s run, 90 s walk', 20, 28],
    ['6 x 2 min run, 2 min walk', 22, 30],
    ['5 x 3 min run, 2 min walk', 20, 25],
    ['4 x 5 min run, 2 min walk', 25, 35],
    ['3 x 8 min run, 2 min walk', 25, 38],
    ['2 x 12 min run, 3 min walk', 28, 42],
    ['25 min continuous easy run', 22, 30]
  ];

  function build(start) {
    const E = window.E;
    const monday = E.weekStart(start);
    const runSchedule = [];
    PROG.forEach((p, i) => {
      const wk = i + 1;
      const base = E.addDays(monday, i * 7);
      runSchedule.push({ date: base, wk, type: 'quality', title: p[0], detail: 'Run at a pace where you can still talk in short sentences.' });
      runSchedule.push({ date: E.addDays(base, 3), wk, type: 'easy', title: p[1] + ' min easy', detail: 'Full sentences. Walk when you need to.', mins: p[1] });
      runSchedule.push({ date: E.addDays(base, 5), wk, type: 'long', title: p[2] + ' min easy', detail: 'Easy the whole way.', mins: p[2] });
    });
    return {
      id: 'starter',
      name: 'Starter: Gym, Swim, Run (8 weeks)',
      summary: 'A generic beginner week: 2 full-body lifts, 3 run/walk sessions, 2 swims, 1 rest day.',
      start: monday,
      end: E.addDays(monday, 8 * 7 - 1),
      targets: { kcal: null, protein: null, sleepH: 7.5, steps: null, lightsOut: null, wake: null },
      reEntry: null,
      progressionFrom: monday,
      cutbackWeeks: [4, 8],
      plyoUnlockKg: null,
      milestones: [{ date: E.addDays(monday, 7 * 7 + 5), label: 'Finish week 8 long run' }],
      runSlots: {
        mon: { at: '07:00', when: 'Morning', place: 'road' },
        thu: { at: '07:00', when: 'Morning', place: 'road' },
        sat: { at: '08:00', when: 'Morning', place: 'road' }
      },
      weekTemplate: {
        mon: [],
        tue: [{ key: 'gym', kind: 'lift', at: '18:00', when: 'Evening', ref: 'fullA' }],
        wed: [{ key: 'swim-am', kind: 'swim', at: '07:00', when: 'Morning', title: 'Swim' }],
        thu: [],
        fri: [{ key: 'gym', kind: 'lift', at: '18:00', when: 'Evening', ref: 'fullB' }],
        sat: [],
        sun: [{ key: 'swim-am', kind: 'swim', at: '09:00', when: 'Morning', title: 'Easy swim' }]
      },
      dayNotes: {},
      sessions,
      runSchedule,
      rules: [
        'Progression: add 2.5 kg (upper) or 5 kg (lower) only when every set is done with clean form.',
        'Pain above 3/10, or anything that changes how you move, ends that session for that body part.',
        'Missed a run: do not make it up. Missed a whole week: repeat the last completed week.',
        'Weeks 4 and 8 are lighter on purpose. Do not add to them.'
      ]
    };
  }

  window.PLANS.starter = { id: 'starter', name: 'Starter: Gym, Swim, Run (8 weeks)', summary: 'A generic beginner week. Choose a start date in Settings.', build };
})();
