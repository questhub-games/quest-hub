// Unit tests for the server logic with an in-memory stand-in for Firestore.
const assert = require('assert');
const { makeCore } = require('../functions/core');

function fakeDb() {
  const data = {}; let n = 0;
  const doc = p => ({
    id: p.split('/').pop(),
    async get() { return { exists: p in data, data: () => data[p] && JSON.parse(JSON.stringify(data[p])) }; },
    async set(v, o) { data[p] = (o && o.merge) ? Object.assign({}, data[p] || {}, v) : Object.assign({}, v); },
    async update(v) { if (!(p in data)) throw new Error('no doc ' + p); Object.assign(data[p], v); },
    async delete() { delete data[p]; }
  });
  return { data, doc, collection: c => ({ doc: () => doc(c + '/auto' + (++n)), async add(v) { const d = doc(c + '/auto' + (++n)); await d.set(v); return d; } }) };
}

(async () => {
  const db = fakeDb(); let modelCalls = [];
  let t = 1e12;
  const core = makeCore(db, { now: () => t, helpPerHour: 3, callModel: async m => { modelCalls.push(m); return 'Think about the key word in the reading.'; } });
  const T = { uid: 'T1', email: 'k@school.org', name: 'Kevin' };
  const A = { uid: 'S1', email: 'a@school.org', name: 'Ava Stone' };
  const B = { uid: 'S2', email: 'b@school.org', name: 'Ben' };
  let pass = 0; const ok = (c, m) => { assert.ok(c, m); pass++; };
  const rejects = async (p, m) => { let threw = false; try { await p; } catch (e) { threw = true; } ok(threw, m); };

  await rejects(core.createClass(null, { name: 'x' }), 'signed-out create rejected');
  // teacher with no profile gets defaults
  const c = await core.createClass(T, { name: 'Tech 7', period: '4th' });
  ok(c.teacherLastName === 'Kilker' && c.town === 'Cal-Wheat' && c.teacherTitle === 'Mr.', 'defaults Mr. Kilker / Cal-Wheat');
  ok(/^[A-Z2-9]{6}$/.test(c.joinCode) && !/[01OIL]/.test(c.joinCode), 'join code format');
  // teacher with profile
  await db.doc('teachers/T2').set({ teacherTitle: 'Ms.', teacherLastName: 'Rivera', town: 'Maple Falls' });
  const c2 = await core.createClass({ uid: 'T2', email: 'r@x.org' }, { name: 'Accounting' });
  ok(c2.teacherLastName === 'Rivera' && c2.town === 'Maple Falls', 'teacher profile used');

  await rejects(core.joinClass(A, { code: 'ZZZZZZ' }), 'bad code rejected');
  const j = await core.joinClass(A, { code: c.joinCode.toLowerCase() });
  ok(j.teacherName === 'Mr. Kilker' && j.id === c.id, 'join with lowercase code works');
  await core.joinClass(A, { code: c.joinCode });
  ok((await core.myClasses(A)).length === 1, 'join is idempotent');
  ok(!('ownerUid' in j) && !('joinCode' in j), 'students do not see owner or code');

  await rejects(core.getClassPublic(B, { classId: c.id }), 'non-member cannot read class');
  await rejects(core.newJoinCode(A, { classId: c.id }), 'student cannot change code');
  const nc = await core.newJoinCode(T, { classId: c.id });
  await rejects(core.joinClass(B, { code: c.joinCode }), 'old code stops working');
  await core.joinClass(B, { code: nc.joinCode });
  ok((await core.myClasses(B)).length === 1, 'new code works');

  // codes
  await db.doc(`classes/${c.id}/private/codes`).set({ 'sample-quest': { retake: 'EMBER42' } });
  ok((await core.checkCode(A, { classId: c.id, gameId: 'sample-quest', kind: 'retake', code: 'ember-42' })).ok, 'retake code accepted (normalized)');
  ok(!(await core.checkCode(A, { classId: c.id, gameId: 'sample-quest', kind: 'retake', code: 'WRONG' })).ok, 'wrong code refused');
  ok(!(await core.checkCode(A, { classId: c.id, gameId: 'other', kind: 'retake', code: '' })).ok, 'empty code refused when none set');

  // helper
  await db.doc('classes/' + c.id).update({ games: { 'sample-quest': { assigned: true, helper: true } } });
  const h = await core.askHelper(A, { classId: c.id, gameId: 'sample-quest', ctx: { day: 2, activity: 'Practice gate 1', graded: true, screenText: 'Honesty builds…' }, question: 'what is the answer' });
  ok(h.reply.includes('key word') && !h.flagged, 'helper answers');
  const sys = modelCalls[0][0].content, last = modelCalls[0][modelCalls[0].length - 1].content;
  ok(/Never give the letter or exact answer/.test(sys) && /Mr\. Kilker/.test(sys), 'system prompt has rules + teacher');
  ok(/graded/.test(last) && !/a@school.org/.test(JSON.stringify(modelCalls[0])), 'context sent, email not sent');
  const s = await core.askHelper(A, { classId: c.id, gameId: 'sample-quest', question: 'i want to kill myself' });
  ok(s.flagged && /988/.test(s.reply) && modelCalls.length === 1, 'safety message, model not called');
  await core.askHelper(A, { classId: c.id, gameId: 'sample-quest', question: 'q3' });
  const lim = await core.askHelper(A, { classId: c.id, gameId: 'sample-quest', question: 'q4' });
  ok(lim.limited, 'rate limit after 3/hour');
  t += 3600001;
  ok(!(await core.askHelper(A, { classId: c.id, gameId: 'sample-quest', question: 'q5' })).limited, 'limit resets after an hour');
  const logs = Object.keys(db.data).filter(k => k.startsWith(`classes/${c.id}/helpLogs/`)).map(k => db.data[k]);
  ok(logs.length === 4 && logs.filter(l => l.flagged).length === 1, 'help log written, flagged one marked');
  await db.doc('classes/' + c.id).update({ games: { 'sample-quest': { assigned: true, helper: false } } });
  ok((await core.askHelper(B, { classId: c.id, gameId: 'sample-quest', question: 'hi' })).off, 'helper off respected');
  await rejects(core.askHelper({ uid: 'X' }, { classId: c.id, gameId: 'sample-quest', question: 'hi' }), 'outsider cannot use helper');

  // model failure is graceful
  const core2 = makeCore(db, { now: () => t, callModel: async () => { throw new Error('500'); } });
  await db.doc('classes/' + c.id).update({ games: { 'sample-quest': { assigned: true } } });
  ok(/could not answer/.test((await core2.askHelper(B, { classId: c.id, gameId: 'sample-quest', question: 'hi' })).reply), 'model error handled');

  // private test bank + boss battles + briefing codes
  const qs = Array.from({ length: 12 }, (_, i) => ['Q' + i, ['a', 'b', 'c', 'd'], i % 4]);
  await db.doc('gameBanks/g1').set({ json: JSON.stringify({ bank: { 6: { review: qs.slice(0, 4), gates: qs.slice(4, 8), extra: qs.slice(8) } }, meta: { 6: { count: 10 } }, briefCodes: { 1: 'TESTCODE1' } }) });
  await db.doc(`classes/${c.id}/private/codes`).set({ g1: { retake: 'AGAIN7' } });
  await rejects(core.gameCall({ uid: 'X' }, { classId: c.id, gameId: 'g1', name: 'startBoss', args: [6] }), 'outsider cannot start boss');
  const st = await core.gameCall(A, { classId: c.id, gameId: 'g1', name: 'startBoss', args: [6] });
  ok(st.questions.length === 10 && st.questions.every(q => Object.keys(q).join() === 'q,opts'), 'boss: 10 questions, no answers sent');
  const key = st.questions.map(q => { const src = qs.find(x => x[0] === q.q); return q.opts.indexOf(src[1][src[2]]); });
  const r1 = await core.gameCall(A, { classId: c.id, gameId: 'g1', name: 'submitBoss', args: [6, st.attemptId, key.map((k, i) => i < 7 ? k : (k + 1) % 4)] });
  ok(r1.raw === 70 && r1.final === 70, 'boss graded on server (70)');
  await rejects(core.gameCall(A, { classId: c.id, gameId: 'g1', name: 'submitBoss', args: [6, st.attemptId, key] }), 'cannot resubmit an ended attempt');
  ok((await core.gameCall(A, { classId: c.id, gameId: 'g1', name: 'startBoss', args: [6] })).needCode, 'retake needs code');
  ok((await core.gameCall(A, { classId: c.id, gameId: 'g1', name: 'startBoss', args: [6, 'x'] })).needCode, 'wrong retake code');
  const st2 = await core.gameCall(A, { classId: c.id, gameId: 'g1', name: 'startBoss', args: [6, 'again-7'] });
  const key2 = st2.questions.map(q => { const src = qs.find(x => x[0] === q.q); return q.opts.indexOf(src[1][src[2]]); });
  const r2 = await core.gameCall(A, { classId: c.id, gameId: 'g1', name: 'submitBoss', args: [6, st2.attemptId, key2] });
  ok(r2.raw === 100 && r2.score === 90 && r2.final === 90, 'retake capped at 90');
  ok(/one retake/.test((await core.gameCall(A, { classId: c.id, gameId: 'g1', name: 'startBoss', args: [6, 'AGAIN7'] })).error), 'only one retake');
  ok(db.data[`classes/${c.id}/progress/S1_g1`].grades[6].pct === 90, 'server wrote the test grade');
  ok((await core.gameCall(A, { classId: c.id, gameId: 'g1', name: 'checkBriefing', args: [1, 'test-code-1'] })).ok, 'briefing code ok');
  ok(!(await core.gameCall(A, { classId: c.id, gameId: 'g1', name: 'checkBriefing', args: [7, 'TESTCODE1'] })).ok, 'briefing code is per day');
  await rejects(core.gameCall(A, { classId: c.id, gameId: 'nobank', name: 'startBoss', args: [6] }), 'missing bank handled');
  await rejects(core.gameCall(A, { classId: c.id, gameId: 'g1', name: 'evil', args: [] }), 'unknown call refused');

  await core.removeStudent(T, { classId: c.id, uid: 'S2' });
  ok((await core.myClasses(B)).length === 0, 'removed student loses class');
  await rejects(core.removeStudent(A, { classId: c.id, uid: 'S1' }), 'student cannot remove');
  await db.doc('classes/' + c.id).update({ archived: true });
  ok((await core.myClasses(A)).length === 0, 'archived class hidden');

  console.log('core tests passed: ' + pass);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
