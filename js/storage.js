/* Storage adapter.
   claude mode: private per-user documents in the Claude artifact database (syncs phone <-> desktop).
   local mode:  this browser's localStorage (used when the page is opened outside Claude, e.g. from GitHub).
   memory mode: nothing persists (storage blocked). The UI warns about it. */
(function (root) {
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

  const Store = { mode: 'memory', db: null, base: null, mem: {} };

  Store.init = async function () {
    const c = root.claude;
    if (c && typeof c.use === 'function') {
      try {
        const db = await withTimeout(c.use('db'), 12000);
        const user = await withTimeout(c.use('user'), 12000);
        const id = db && user ? await withTimeout(user.id(), 12000) : null;
        if (db && id) { Store.db = db; Store.base = 'data/users/' + id; Store.mode = 'claude'; return Store.mode; }
      } catch (e) { /* fall through to local */ }
    }
    try {
      localStorage.setItem('hc:probe', '1');
      localStorage.removeItem('hc:probe');
      Store.mode = 'local';
    } catch (e) { Store.mode = 'memory'; }
    return Store.mode;
  };

  const lsGet = (k) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } };
  const lsSet = (k, v) => { localStorage.setItem(k, JSON.stringify(v)); };

  Store.loadSettings = async function () {
    if (Store.mode === 'claude') {
      const snap = await withTimeout(Store.db.collection(Store.base).doc('settings').get(), 15000);
      return snap.exists ? clone(snap.data()) : null;
    }
    return Store.mode === 'local' ? lsGet('hc:settings') : Store.mem.settings || null;
  };
  Store.saveSettings = async function (s) {
    if (Store.mode === 'claude') return Store.db.collection(Store.base).doc('settings').set(clone(s));
    if (Store.mode === 'local') return lsSet('hc:settings', s);
    Store.mem.settings = clone(s);
  };

  Store.loadDays = async function () {
    const out = {};
    if (Store.mode === 'claude') {
      const snap = await withTimeout(Store.db.collection(Store.base + '/lists/days').get(), 20000);
      snap.docs.forEach((d) => { const v = clone(d.data()); if (v && v.date) out[v.date] = v; });
      return out;
    }
    if (Store.mode === 'local') {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('hc:day:')) { const v = lsGet(k); if (v) out[v.date] = v; }
      }
      return out;
    }
    return clone(Store.mem.days || {});
  };
  Store.saveDay = async function (date, doc) {
    if (Store.mode === 'claude') return Store.db.collection(Store.base + '/lists/days').doc(date).set(clone(doc));
    if (Store.mode === 'local') return lsSet('hc:day:' + date, doc);
    (Store.mem.days = Store.mem.days || {})[date] = clone(doc);
  };

  Store.loadReviews = async function () {
    const out = {};
    if (Store.mode === 'claude') {
      const snap = await withTimeout(Store.db.collection(Store.base + '/lists/reviews').get(), 15000);
      snap.docs.forEach((d) => { const v = clone(d.data()); if (v && v.ws) out[v.ws] = v; });
      return out;
    }
    if (Store.mode === 'local') {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('hc:review:')) { const v = lsGet(k); if (v) out[v.ws] = v; }
      }
      return out;
    }
    return clone(Store.mem.reviews || {});
  };
  Store.saveReview = async function (ws, rec) {
    if (Store.mode === 'claude') return Store.db.collection(Store.base + '/lists/reviews').doc(ws).set(clone(rec));
    if (Store.mode === 'local') return lsSet('hc:review:' + ws, rec);
    (Store.mem.reviews = Store.mem.reviews || {})[ws] = clone(rec);
  };

  root.Store = Store;
})(typeof window !== 'undefined' ? window : globalThis);
