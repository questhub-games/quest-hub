// Quest Hub data layer. Two implementations with the same interface:
//   MockBackend     – everything in localStorage (demo + automated tests)
//   FirebaseBackend – Firebase Auth + Firestore + Cloud Functions (production)
(function () {
  const C = window.QH_CONFIG, S = window.QHShared;
  const now = () => Date.now();
  const clone = o => JSON.parse(JSON.stringify(o));

  // ---------------------------------------------------------------- MOCK
  function MockBackend() {
    const KEY = 'qh_db', UKEY = 'qh_user';
    const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
    let db = load();
    ['users', 'teachers', 'classes', 'priv', 'students', 'progress', 'helpLogs', 'joinCodes', 'rl'].forEach(k => db[k] = db[k] || {});
    const persist = () => localStorage.setItem(KEY, JSON.stringify(db));
    let user = null; try { user = JSON.parse(localStorage.getItem(UKEY)); } catch (e) {}
    const listeners = [];
    const need = () => { if (!user) throw new Error('Please sign in first.'); return user; };
    const owner = cid => { const c = db.classes[cid]; if (!c || c.ownerUid !== need().uid) throw new Error('Not your class.'); return c; };
    const enrolled = cid => { const u = need(); if (!(db.students[cid] || {})[u.uid]) throw new Error('You are not in this class.'); return u; };
    const pub = (cid) => { const c = db.classes[cid]; return { id: cid, name: c.name, period: c.period, teacherName: S.teacherDisplay(c), teacherTitle: c.teacherTitle || '', teacherLastName: c.teacherLastName || '', town: c.town, school: c.school, state: c.state || C.DEFAULTS.state, games: c.games || {} }; };

    const api = {
      mode: 'mock',
      async ready() {},
      onChange(cb) { listeners.push(cb); setTimeout(() => cb(user), 0); },
      user: () => user,
      // In mock mode the sign-in page asks for a name + email instead of Google/Microsoft.
      async signIn(provider, mockIdentity) {
        const id = mockIdentity || { email: 'teacher@example.org', name: 'Test Teacher' };
        user = { uid: 'u_' + id.email.toLowerCase().replace(/[^a-z0-9]/g, '_'), email: id.email.toLowerCase(), name: id.name, provider };
        localStorage.setItem(UKEY, JSON.stringify(user));
        db.users[user.uid] = db.users[user.uid] || { email: user.email, name: user.name, classes: [] };
        persist(); listeners.forEach(f => f(user)); return user;
      },
      async signOut() { user = null; localStorage.removeItem(UKEY); listeners.forEach(f => f(null)); },

      // ---- teacher
      async getTeacher() { return clone(db.teachers[need().uid] || null); },
      async saveTeacher(p) {
        const u = need();
        db.teachers[u.uid] = Object.assign(db.teachers[u.uid] || { email: u.email, createdAt: now() }, p); persist();
        return clone(db.teachers[u.uid]);
      },
      async listClasses() {
        const u = need();
        return Object.entries(db.classes).filter(([, c]) => c.ownerUid === u.uid && !c.archived)
          .map(([id, c]) => Object.assign({ id, studentCount: Object.keys(db.students[id] || {}).length }, clone(c)));
      },
      async createClass(data) {
        const u = need(); const t = db.teachers[u.uid] || {};
        let code; do { code = S.makeJoinCode(); } while (db.joinCodes[code]);
        const cid = 'c' + now().toString(36) + Math.floor(Math.random() * 1e4);
        db.classes[cid] = {
          ownerUid: u.uid, name: data.name, period: data.period || '', joinCode: code, createdAt: now(),
          teacherTitle: t.teacherTitle, teacherLastName: t.teacherLastName, town: t.town, school: t.school, state: t.state || C.DEFAULTS.state,
          games: {}, archived: false
        };
        db.joinCodes[code] = cid; persist();
        return Object.assign({ id: cid }, clone(db.classes[cid]));
      },
      async updateClass(cid, patch) {
        const c = owner(cid);
        ['ownerUid', 'joinCode', 'createdAt'].forEach(k => delete patch[k]);
        Object.assign(c, patch); persist(); return Object.assign({ id: cid }, clone(c));
      },
      async newJoinCode(cid) {
        const c = owner(cid); delete db.joinCodes[c.joinCode];
        let code; do { code = S.makeJoinCode(); } while (db.joinCodes[code]);
        c.joinCode = code; db.joinCodes[code] = cid; persist(); return code;
      },
      async listStudents(cid) { owner(cid); return Object.entries(db.students[cid] || {}).map(([uid, s]) => Object.assign({ uid }, clone(s))); },
      async removeStudent(cid, uid) {
        owner(cid); delete (db.students[cid] || {})[uid];
        const ue = db.users[uid]; if (ue) ue.classes = (ue.classes || []).filter(x => x !== cid); persist();
      },
      async listProgress(cid) { owner(cid); return Object.values(db.progress[cid] || {}).map(p => { const o = clone(p); delete o.save; return o; }); },
      async getCodes(cid) { owner(cid); return clone(db.priv[cid] || {}); },
      async setCodes(cid, gameId, codes) { owner(cid); db.priv[cid] = db.priv[cid] || {}; db.priv[cid][gameId] = codes; persist(); },
      async listHelpLogs(cid) { owner(cid); return clone((db.helpLogs[cid] || []).slice().reverse()); },

      // ---- student
      async joinClass(code) {
        const u = need(); const cid = db.joinCodes[S.normCode(code)];
        if (!cid || db.classes[cid].archived) throw new Error('That class code was not found. Check it with your teacher.');
        db.students[cid] = db.students[cid] || {};
        db.students[cid][u.uid] = db.students[cid][u.uid] || { name: u.name, email: u.email, joinedAt: now() };
        const ue = db.users[u.uid]; if (ue.classes.indexOf(cid) < 0) ue.classes.push(cid); persist();
        return pub(cid);
      },
      async myClasses() { const u = need(); return (db.users[u.uid].classes || []).filter(cid => db.classes[cid] && (db.students[cid] || {})[u.uid]).map(pub); },
      async getClassPublic(cid) {
        const u = need(); const c = db.classes[cid];
        if (!c) throw new Error('Class not found.');
        if (c.ownerUid !== u.uid) enrolled(cid);
        return pub(cid);
      },
      async loadProgress(cid, gameId) {
        const u = need(); const c = db.classes[cid];
        if (c && c.ownerUid === u.uid) return clone(((db.progress[cid] || {})[u.uid + '_' + gameId]) || null); // teacher preview
        enrolled(cid); return clone(((db.progress[cid] || {})[u.uid + '_' + gameId]) || null);
      },
      async saveProgress(cid, gameId, data) {
        const u = need(); const c = db.classes[cid];
        if (!(c && c.ownerUid === u.uid)) enrolled(cid);
        db.progress[cid] = db.progress[cid] || {};
        const key = u.uid + '_' + gameId;
        const prev = db.progress[cid][key] || {};
        db.progress[cid][key] = { uid: u.uid, name: u.name, email: u.email, gameId, save: data.save === undefined ? prev.save : data.save,
          grades: Object.assign({}, prev.grades || {}, data.grades || {}), extra: Object.assign({}, prev.extra || {}, data.extra || {}),
          summary: data.summary || prev.summary || {}, updatedAt: now() };
        persist(); return true;
      },
      async checkCode(cid, gameId, kind, code) {
        enrolled(cid);
        const codes = ((db.priv[cid] || {})[gameId]) || {};
        const want = codes[kind];
        return !!want && S.normCode(want) === S.normCode(code);
      },
      // Mirrors functions/core.js GAME_CALLS. In demo mode the private bank comes from localStorage (tests only).
      async gameCall(cid, gid, name, args) {
        const u = need(); const c = db.classes[cid]; const owner = c && c.ownerUid === u.uid; if (!owner) enrolled(cid);
        let bank = null; try { bank = JSON.parse(localStorage.getItem('qh_bank_' + gid)); } catch (e) {}
        if (!bank && name !== 'setOption' && name !== 'classBoard') throw new Error('This game\'s tests run on the real server (not in the demo).');
        const key = cid + '/' + u.uid + '_' + gid + '_' + args[0]; db.boss = db.boss || {};
        const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
        if (name === 'classBoard') {
          return { rows: Object.values(db.progress[cid] || {}).filter(p => p.gameId === gid && p.summary && p.summary.company).map(p => { const m = p.summary;
            return { company: m.company, market: m.market || 1, won: m.won || 0, share: m.share || 0, cash: m.cash || 0, acc: m.acc == null ? null : m.acc, week: m.week || 0, me: p.uid === u.uid }; }) };
        }
        if (name === 'setOption') {
          if (!owner) throw new Error('Only the teacher can change this.');
          const g = c.games[gid] = c.games[gid] || {}; g.options = Object.assign({}, g.options || {}, { [args[0]]: args[1] }); persist(); return { ok: true };
        }
        if (name === 'checkBriefing') { const want = (bank.briefCodes || {})[args[0]]; return { ok: !!want && S.normCode(want) === S.normCode(args[1]) }; }
        if (name === 'startBoss') {
          const [day, code] = args; const pools = (bank.bank || {})[day], meta = (bank.meta || {})[day] || {};
          if (!pools) throw new Error('No boss battle on that day.');
          const st = db.boss[key] || { attempts: [] }, n = st.attempts.length;
          if (n >= 1 && !owner) {
            if (n >= 2) return { error: 'You have used your one retake. Your best score counts.' };
            const want = (((db.priv[cid] || {})[gid]) || {}).retake;
            if (!code) return { error: 'A retake needs your teacher\'s code.', needCode: true };
            if (!want || S.normCode(want) !== S.normCode(code)) return { error: 'That retake code is not right.', needCode: true };
          }
          const all = Array.isArray(pools) ? pools : [].concat(pools.review || [], pools.gates || [], pools.extra || []);
          const qs = shuffle(all).slice(0, meta.count || 30).map(q => { const o = shuffle(q[1].map((_, i) => i)); return { q: q[0], opts: o.map(i => q[1][i]), c: o.indexOf(q[2]) }; });
          const id = 'A' + now(); db.boss[key] = { attempts: st.attempts, current: { id, c: qs.map(q => q.c) } }; persist();
          return { attemptId: id, attempt: n + 1, cap: n ? 90 : 100, questions: qs.map(q => ({ q: q.q, opts: q.opts })) };
        }
        if (name === 'submitBoss') {
          const [day, id, answers] = args; const st = db.boss[key];
          if (!st || !st.current || st.current.id !== id) throw new Error('That battle already ended. Start it again.');
          const correct = st.current.c.map((x, i) => (answers || [])[i] === x);
          const raw = Math.round(100 * correct.filter(Boolean).length / correct.length), score = Math.min(raw, st.attempts.length ? 90 : 100);
          const attempts = st.attempts.concat([{ raw, score, t: now() }]), final = Math.max(...attempts.map(a => a.score));
          db.boss[key] = { attempts, current: null };
          db.progress[cid] = db.progress[cid] || {}; const pk = u.uid + '_' + gid; const p = db.progress[cid][pk] || { uid: u.uid, name: u.name, email: u.email, gameId: gid, grades: {} };
          p.grades = Object.assign({}, p.grades, { [day]: { raw: final, pct: final, type: 'test', attempts: attempts.length } }); p.updatedAt = now(); db.progress[cid][pk] = p;
          persist(); return { raw, score, final, correct, attempts: attempts.length };
        }
        throw new Error('Unknown game request.');
      },
      async askHelper(cid, gameId, ctx, question, history) {
        const u = need(); const c = db.classes[cid];
        const isOwner = c && c.ownerUid === u.uid; if (!isOwner) enrolled(cid);
        const g = (c.games || {})[gameId] || {};
        if (!isOwner && g.helper === false) return { reply: 'The study helper is turned off for this class.', off: true };
        const rlKey = cid + '_' + u.uid; const r = S.rateLimit(db.rl[rlKey], now(), 30);
        if (!r.ok) return { reply: 'You have asked a lot of questions this hour. Try again in ' + r.retryMin + ' minutes, or ask ' + S.teacherDisplay(c) + '.', limited: true };
        db.rl[rlKey] = r.state;
        const flagged = S.safetyCheck(question);
        const msgs = S.buildHelperMessages(Object.assign({ teacherName: S.teacherDisplay(c) }, ctx), question, history);
        const reply = flagged ? S.SAFETY_REPLY
          : 'Hint (demo mode): think about what the question is really asking' + (ctx && ctx.activity ? ' in "' + ctx.activity + '"' : '') + '. Look back at the reading for the key word, then try again. (The real Grok helper answers here once the server is set up.)';
        db.helpLogs[cid] = db.helpLogs[cid] || [];
        db.helpLogs[cid].push({ uid: u.uid, name: u.name, gameId, day: ctx && ctx.day || null, activity: ctx && ctx.activity || '', question: String(question).slice(0, 600), reply, flagged, at: now(), promptChars: JSON.stringify(msgs).length });
        persist(); return { reply, flagged };
      },
      _reset() { localStorage.removeItem(KEY); localStorage.removeItem(UKEY); }
    };
    return api;
  }

  // ---------------------------------------------------------------- FIREBASE
  function FirebaseBackend() {
    let fb = {}, auth, fs, fns, user = null; const listeners = [];
    const need = () => { if (!user) throw new Error('Please sign in first.'); return user; };
    const call = async (name, data) => (await fb.httpsCallable(fns, name)(data)).data;
    const api = {
      mode: 'firebase',
      async ready() {
        const base = C.FIREBASE_SDK;
        const [app, a, f, fn] = await Promise.all([
          import(base + '/firebase-app.js'), import(base + '/firebase-auth.js'),
          import(base + '/firebase-firestore.js'), import(base + '/firebase-functions.js')]);
        fb = Object.assign({}, app, a, f, fn);
        const inst = fb.initializeApp(C.FIREBASE);
        auth = fb.getAuth(inst); fs = fb.getFirestore(inst); fns = fb.getFunctions(inst, 'us-central1');
        fb.onAuthStateChanged(auth, u => {
          user = u ? { uid: u.uid, email: (u.email || '').toLowerCase(), name: u.displayName || u.email } : null;
          listeners.forEach(f => f(user));
        });
      },
      onChange(cb) { listeners.push(cb); },
      user: () => user,
      async signIn(provider) {
        const p = provider === 'microsoft' ? new fb.OAuthProvider('microsoft.com') : new fb.GoogleAuthProvider();
        if (provider !== 'microsoft') p.setCustomParameters({ prompt: 'select_account' });
        await fb.signInWithPopup(auth, p);
        return user;
      },
      async signOut() { await fb.signOut(auth); },

      async getTeacher() { const s = await fb.getDoc(fb.doc(fs, 'teachers', need().uid)); return s.exists() ? s.data() : null; },
      async saveTeacher(p) {
        const u = need(); const ref = fb.doc(fs, 'teachers', u.uid);
        await fb.setDoc(ref, Object.assign({ email: u.email, updatedAt: fb.serverTimestamp() }, p), { merge: true });
        return (await fb.getDoc(ref)).data();
      },
      async listClasses() {
        const q = fb.query(fb.collection(fs, 'classes'), fb.where('ownerUid', '==', need().uid), fb.where('archived', '==', false));
        const snap = await fb.getDocs(q);
        return Promise.all(snap.docs.map(async d => {
          const cnt = await fb.getCountFromServer(fb.collection(fs, 'classes', d.id, 'students'));
          return Object.assign({ id: d.id, studentCount: cnt.data().count }, d.data());
        }));
      },
      async createClass(data) { return call('createClass', data); },
      async updateClass(cid, patch) {
        ['ownerUid', 'joinCode', 'createdAt'].forEach(k => delete patch[k]);
        await fb.updateDoc(fb.doc(fs, 'classes', cid), patch);
        return Object.assign({ id: cid }, (await fb.getDoc(fb.doc(fs, 'classes', cid))).data());
      },
      async newJoinCode(cid) { return (await call('newJoinCode', { classId: cid })).joinCode; },
      async listStudents(cid) { const s = await fb.getDocs(fb.collection(fs, 'classes', cid, 'students')); return s.docs.map(d => Object.assign({ uid: d.id }, d.data())); },
      async removeStudent(cid, uid) { await call('removeStudent', { classId: cid, uid }); },
      async listProgress(cid) {
        const s = await fb.getDocs(fb.collection(fs, 'classes', cid, 'progress'));
        return s.docs.map(d => { const o = d.data(); delete o.save; return o; });
      },
      async getCodes(cid) { const s = await fb.getDoc(fb.doc(fs, 'classes', cid, 'private', 'codes')); return s.exists() ? s.data() : {}; },
      async setCodes(cid, gameId, codes) { await fb.setDoc(fb.doc(fs, 'classes', cid, 'private', 'codes'), { [gameId]: codes }, { merge: true }); },
      async listHelpLogs(cid) {
        const q = fb.query(fb.collection(fs, 'classes', cid, 'helpLogs'), fb.orderBy('at', 'desc'), fb.limit(200));
        return (await fb.getDocs(q)).docs.map(d => d.data());
      },

      async joinClass(code) { return call('joinClass', { code }); },
      async myClasses() { return call('myClasses', {}); },
      async getClassPublic(cid) { return call('getClassPublic', { classId: cid }); },
      async loadProgress(cid, gameId) {
        const s = await fb.getDoc(fb.doc(fs, 'classes', cid, 'progress', need().uid + '_' + gameId));
        return s.exists() ? s.data() : null;
      },
      async saveProgress(cid, gameId, data) {
        const u = need();
        const body = { uid: u.uid, name: u.name, email: u.email, gameId, updatedAt: Date.now() };
        if (data.save !== undefined) body.save = data.save;
        if (data.grades) body.grades = data.grades;
        if (data.summary) body.summary = data.summary;
        if (data.extra) body.extra = data.extra;
        await fb.setDoc(fb.doc(fs, 'classes', cid, 'progress', u.uid + '_' + gameId), body, { merge: true });
        return true;
      },
      async checkCode(cid, gameId, kind, code) { return (await call('checkCode', { classId: cid, gameId, kind, code })).ok; },
      async askHelper(cid, gameId, ctx, question, history) { return call('askHelper', { classId: cid, gameId, ctx, question, history }); },
      async gameCall(cid, gameId, name, args) { return call('gameCall', { classId: cid, gameId, name, args }); }
    };
    return api;
  }

  window.QH = C.MODE === 'firebase' ? FirebaseBackend() : MockBackend();
})();
