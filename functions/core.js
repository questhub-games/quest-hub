// Server logic for Quest Hub. Kept separate from Firebase wiring so it can be unit-tested.
const S = require('./shared');

class UserError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

function display(c) { return S.teacherDisplay(c); }
function pub(id, c) {
  return { id, name: c.name, period: c.period || '', teacherName: display(c), teacherTitle: c.teacherTitle || '', teacherLastName: c.teacherLastName || '',
    town: c.town || '', school: c.school || '', state: c.state || 'Iowa', games: c.games || {} };
}
function needAuth(auth) { if (!auth || !auth.uid) throw new UserError('unauthenticated', 'Please sign in first.'); return auth; }
function str(v, max) { return String(v == null ? '' : v).trim().slice(0, max || 200); }

function makeCore(db, opts) {
  opts = opts || {};
  const now = opts.now || (() => Date.now());
  const callModel = opts.callModel; // async (messages) => reply text
  const HELP_PER_HOUR = opts.helpPerHour || 30;

  async function classOf(cid) {
    const s = await db.doc('classes/' + str(cid, 80)).get();
    if (!s.exists) throw new UserError('not-found', 'Class not found.');
    return s.data();
  }
  async function isStudent(cid, uid) { return (await db.doc(`classes/${cid}/students/${uid}`).get()).exists; }
  async function freshCode() {
    for (let i = 0; i < 20; i++) {
      const code = S.makeJoinCode();
      if (!(await db.doc('joinCodes/' + code).get()).exists) return code;
    }
    throw new UserError('internal', 'Could not make a class code. Try again.');
  }

  // ---- Private game content (boss banks, briefing codes) lives in gameBanks/{gameId}.json,
  // which only the server can read. It is never in the public code.
  const bankCache = {};
  async function bankOf(gid) {
    if (bankCache[gid] && now() - bankCache[gid].t < 300000) return bankCache[gid].b;
    const s = await db.doc('gameBanks/' + gid).get();
    if (!s.exists) throw new UserError('failed-precondition', 'This game\'s tests are not installed yet. Tell your teacher.');
    const b = JSON.parse(s.data().json); bankCache[gid] = { b, t: now() }; return b;
  }
  function shuffle(a, rand) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor((rand || Math.random)() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  async function member(auth, cid) {
    const c = await classOf(cid);
    const owner = c.ownerUid === auth.uid;
    if (!owner && !(await isStudent(cid, auth.uid))) throw new UserError('permission-denied', 'You are not in this class.');
    return { c, owner };
  }

  const GAME_CALLS = {
    // Starts a boss battle. First try is open; the one retake needs the class retake code and is capped at 90%.
    async startBoss(auth, cid, gid, args) {
      const [day, code] = args; const { owner } = await member(auth, cid);
      const bank = await bankOf(gid); const pools = (bank.bank || {})[day]; const meta = (bank.meta || {})[day] || {};
      if (!pools) throw new UserError('not-found', 'No boss battle on that day.');
      const ref = db.doc(`classes/${cid}/boss/${auth.uid}_${gid}_${day}`);
      const st = (await ref.get()).data() || { attempts: [] };
      const n = st.attempts.length;
      if (n >= 1 && !owner) {
        if (n >= 2) return { error: 'You have used your one retake. Your best score counts.' };
        const codes = ((await db.doc(`classes/${cid}/private/codes`).get()).data() || {})[gid] || {};
        if (!code) return { error: 'A retake needs your teacher\'s code.', needCode: true };
        if (!codes.retake || S.normCode(codes.retake) !== S.normCode(code)) return { error: 'That retake code is not right.', needCode: true };
      }
      const all = Array.isArray(pools) ? pools : [].concat(pools.review || [], pools.gates || [], pools.extra || []);
      const qs = shuffle(all).slice(0, meta.count || 30).map(q => { const order = shuffle(q[1].map((_, i) => i)); return { q: q[0], opts: order.map(i => q[1][i]), c: order.indexOf(q[2]) }; });
      const id = 'A' + now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
      await ref.set({ attempts: st.attempts, current: { id, c: qs.map(q => q.c), at: now() } });
      return { attemptId: id, attempt: n + 1, cap: n ? 90 : 100, questions: qs.map(q => ({ q: q.q, opts: q.opts })) };
    },
    async submitBoss(auth, cid, gid, args) {
      const [day, id, answers] = args; await member(auth, cid);
      const ref = db.doc(`classes/${cid}/boss/${auth.uid}_${gid}_${day}`);
      const st = (await ref.get()).data();
      if (!st || !st.current || st.current.id !== id) throw new UserError('failed-precondition', 'That battle already ended. Start it again.');
      const ans = Array.isArray(answers) ? answers : [];
      const correct = st.current.c.map((c, i) => ans[i] === c);
      const raw = Math.round(100 * correct.filter(Boolean).length / correct.length);
      const cap = st.attempts.length ? 90 : 100, score = Math.min(raw, cap);
      const attempts = st.attempts.concat([{ raw, score, t: now() }]);
      const final = Math.max(...attempts.map(a => a.score));
      await ref.set({ attempts, current: null });
      // The server records the test grade itself so it can't be changed in the browser.
      await db.doc(`classes/${cid}/progress/${auth.uid}_${gid}`).set({ uid: auth.uid, gameId: gid, name: str(auth.name || auth.email, 100), email: str(auth.email, 200),
        grades: { [day]: { raw: final, pct: final, type: 'test', attempts: attempts.length } }, updatedAt: now() }, { merge: true });
      return { raw, score, final, correct, attempts: attempts.length };
    },
    // Teacher-only per-class game options (e.g. which week is open). Students read them from init().options.
    async setOption(auth, cid, gid, args) {
      const { owner, c } = await member(auth, cid);
      if (!owner) throw new UserError('permission-denied', 'Only the teacher can change this.');
      const key = str(args[0], 40); if (!/^[A-Za-z0-9_]+$/.test(key)) throw new UserError('invalid-argument', 'Bad option.');
      const v = args[1]; if (!(v === null || ['string', 'number', 'boolean'].includes(typeof v))) throw new UserError('invalid-argument', 'Bad value.');
      const games = Object.assign({}, c.games || {}); games[gid] = Object.assign({}, games[gid] || {}); games[gid].options = Object.assign({}, games[gid].options || {}, { [key]: v });
      await db.doc('classes/' + cid).update({ games }); return { ok: true };
    },
    // Class leaderboard rows from each student's saved summary (company names only, no emails).
    async classBoard(auth, cid, gid) {
      await member(auth, cid);
      const snap = await db.collection(`classes/${cid}/progress`).where('gameId', '==', gid).get();
      const rows = [];
      snap.forEach(d => { const p = d.data(), m = p.summary || {}; if (!m.company) return;
        rows.push({ company: str(m.company, 40), market: m.market || 1, won: m.won || 0, share: m.share || 0, cash: m.cash || 0, acc: m.acc == null ? null : m.acc, week: m.week || 0, me: p.uid === auth.uid }); });
      return { rows };
    },
    async checkBriefing(auth, cid, gid, args) {
      const [day, code] = args; await member(auth, cid);
      const want = ((await bankOf(gid)).briefCodes || {})[day];
      return { ok: !!want && S.normCode(want) === S.normCode(code) };
    }
  };

  return {
    async gameCall(auth, data) {
      needAuth(auth);
      const fn = GAME_CALLS[str(data.name, 40)]; if (!fn) throw new UserError('invalid-argument', 'Unknown game request.');
      return fn(auth, str(data.classId, 80), str(data.gameId, 60), Array.isArray(data.args) ? data.args.slice(0, 5) : []);
    },
    async createClass(auth, data) {
      needAuth(auth);
      const name = str(data && data.name, 80); if (!name) throw new UserError('invalid-argument', 'Give the class a name.');
      const t = (await db.doc('teachers/' + auth.uid).get()).data() || {};
      const code = await freshCode();
      const ref = db.collection('classes').doc();
      const c = { ownerUid: auth.uid, ownerEmail: auth.email || '', name, period: str(data.period, 40), joinCode: code, createdAt: now(),
        teacherTitle: t.teacherTitle != null ? t.teacherTitle : 'Mr.', teacherLastName: t.teacherLastName || 'Kilker', town: t.town || 'Cal-Wheat', school: t.school || '', state: t.state || 'Iowa',
        games: {}, archived: false };
      await ref.set(c);
      await db.doc('joinCodes/' + code).set({ classId: ref.id });
      return Object.assign({ id: ref.id }, c);
    },
    async newJoinCode(auth, data) {
      needAuth(auth); const cid = str(data.classId, 80); const c = await classOf(cid);
      if (c.ownerUid !== auth.uid) throw new UserError('permission-denied', 'Not your class.');
      const code = await freshCode();
      await db.doc('joinCodes/' + code).set({ classId: cid });
      if (c.joinCode) await db.doc('joinCodes/' + c.joinCode).delete();
      await db.doc('classes/' + cid).update({ joinCode: code });
      return { joinCode: code };
    },
    async joinClass(auth, data) {
      needAuth(auth);
      const code = S.normCode(data && data.code);
      const j = code ? await db.doc('joinCodes/' + code).get() : { exists: false };
      if (!j.exists) throw new UserError('not-found', 'That class code was not found. Check it with your teacher.');
      const cid = j.data().classId; const c = await classOf(cid);
      if (c.archived) throw new UserError('not-found', 'That class is closed.');
      const sref = db.doc(`classes/${cid}/students/${auth.uid}`);
      if (!(await sref.get()).exists) await sref.set({ name: str(auth.name || auth.email, 100), email: str(auth.email, 200), joinedAt: now() });
      const uref = db.doc('users/' + auth.uid); const u = (await uref.get()).data() || {};
      const list = Array.isArray(u.classes) ? u.classes : [];
      if (list.indexOf(cid) < 0) list.push(cid);
      await uref.set({ email: auth.email || '', classes: list }, { merge: true });
      return pub(cid, c);
    },
    async myClasses(auth) {
      needAuth(auth);
      const u = (await db.doc('users/' + auth.uid).get()).data() || {};
      const out = [];
      for (const cid of (u.classes || [])) {
        const s = await db.doc('classes/' + cid).get();
        if (s.exists && !s.data().archived && await isStudent(cid, auth.uid)) out.push(pub(cid, s.data()));
      }
      return out;
    },
    async getClassPublic(auth, data) {
      needAuth(auth); const cid = str(data.classId, 80); const c = await classOf(cid);
      if (c.ownerUid !== auth.uid && !(await isStudent(cid, auth.uid))) throw new UserError('permission-denied', 'You are not in this class.');
      return pub(cid, c);
    },
    async removeStudent(auth, data) {
      needAuth(auth); const cid = str(data.classId, 80); const c = await classOf(cid);
      if (c.ownerUid !== auth.uid) throw new UserError('permission-denied', 'Not your class.');
      const uid = str(data.uid, 128);
      await db.doc(`classes/${cid}/students/${uid}`).delete();
      const uref = db.doc('users/' + uid); const u = (await uref.get()).data();
      if (u) await uref.set({ classes: (u.classes || []).filter(x => x !== cid) }, { merge: true });
      return { ok: true };
    },
    async checkCode(auth, data) {
      needAuth(auth); const cid = str(data.classId, 80); const c = await classOf(cid);
      if (c.ownerUid === auth.uid) return { ok: true };
      if (!(await isStudent(cid, auth.uid))) throw new UserError('permission-denied', 'You are not in this class.');
      const codes = ((await db.doc(`classes/${cid}/private/codes`).get()).data() || {})[str(data.gameId, 60)] || {};
      const want = codes[str(data.kind, 30)];
      return { ok: !!want && S.normCode(want) === S.normCode(data.code) };
    },
    async askHelper(auth, data) {
      needAuth(auth); const cid = str(data.classId, 80), gid = str(data.gameId, 60); const c = await classOf(cid);
      const owner = c.ownerUid === auth.uid;
      if (!owner && !(await isStudent(cid, auth.uid))) throw new UserError('permission-denied', 'You are not in this class.');
      const g = (c.games || {})[gid] || {};
      if (!owner && g.helper === false) return { reply: 'The study helper is turned off for this class.', off: true };
      const question = str(data.question, 600); if (!question) throw new UserError('invalid-argument', 'Type a question.');
      const rref = db.doc(`classes/${cid}/rate/${auth.uid}`);
      const r = S.rateLimit((await rref.get()).data(), now(), HELP_PER_HOUR);
      if (!r.ok) return { reply: `You have asked a lot of questions this hour. Try again in ${r.retryMin} minutes, or ask ${display(c)}.`, limited: true };
      await rref.set(r.state);
      const ctx = Object.assign({}, data.ctx || {}, { teacherName: display(c) });
      let flagged = S.safetyCheck(question);
      let reply, error = null;
      if (flagged) reply = S.SAFETY_REPLY;
      else {
        try { reply = str(await callModel(S.buildHelperMessages(ctx, question, data.history)), 2000); }
        catch (e) { error = String(e.message || e).slice(0, 300); reply = `Sorry, the helper could not answer right now. Try again in a minute, or ask ${display(c)}.`; }
        if (S.safetyCheck(reply)) flagged = true;
      }
      await db.collection(`classes/${cid}/helpLogs`).add({ uid: auth.uid, name: str(auth.name || auth.email, 100), gameId: gid, day: ctx.day || null,
        activity: str(ctx.activity, 120), question, reply, flagged, error, at: now() });
      return { reply, flagged };
    }
  };
}

module.exports = { makeCore, UserError };
