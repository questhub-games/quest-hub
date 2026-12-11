// Quest Hub game SDK. Every game includes this file and talks to the hub through it.
//
//   const hub = await QuestHub.init();
//     hub.player.name, hub.player.firstName
//     hub.teacherName ("Mr. Kilker"), hub.teacherTitle, hub.teacherLastName, hub.town, hub.school, hub.className
//     hub.save (whatever the game saved last time, or null), hub.grades ({day: {raw, pct, type}})
//     hub.preview (true when the teacher is previewing), hub.helper (study helper on/off)
//   await QuestHub.save(saveObject, {5: {raw: 82, pct: 100, type: 'day'}}, {day: 6})
//   await QuestHub.checkCode('retake', 'EMBER42')   -> true / false (checked on the server)
//   await QuestHub.call('startBoss', 6, code)       -> server-run tests/codes from the game's private bank
//   QuestHub.setContext({day, dayTitle, activity, screenText, studentAttempt, graded})
//   QuestHub.openHelper()                           -> opens the study helper panel
//   QuestHub.fill("Ask {teacher} in {town}")        -> fills {teacher} {town} {school} {first} placeholders
//
// Opened outside the hub (e.g. a local preview), it runs in "offline" mode with the default names.
(function () {
  const inHub = window.parent && window.parent !== window;
  let seq = 0; const waiting = {};
  window.addEventListener('message', e => {
    if (e.source !== window.parent) return;
    const m = e.data; if (!m || m.qh !== 1 || !waiting[m.id]) return;
    const w = waiting[m.id]; delete waiting[m.id];
    m.error ? w.reject(new Error(m.error)) : w.resolve(m.result);
  });
  function rpc(method, args) {
    if (!inHub) return offline(method, args);
    return new Promise((resolve, reject) => {
      const id = ++seq; waiting[id] = { resolve, reject };
      window.parent.postMessage({ qh: 1, id, method, args }, '*');
      setTimeout(() => { if (waiting[id]) { delete waiting[id]; reject(new Error('The hub did not answer (' + method + ').')); } }, 30000);
    });
  }
  // Offline fallback keeps the game playable without the hub.
  function offline(method, args) {
    const K = 'qh_offline_' + location.pathname;
    const st = JSON.parse(localStorage.getItem(K) || '{}');
    if (method === 'init') return Promise.resolve({ offline: true, player: { name: 'Student', firstName: 'Student' }, teacherTitle: 'Mr.', teacherLastName: 'Kilker', teacherName: 'Mr. Kilker', town: 'Cal-Wheat', school: 'Cal-Wheat', className: 'Practice', helper: false, preview: true, save: st.save || null, grades: st.grades || {}, extra: st.extra || {} });
    if (method === 'save') { st.save = args[0]; st.grades = Object.assign(st.grades || {}, args[1] || {}); localStorage.setItem(K, JSON.stringify(st)); return Promise.resolve(true); }
    if (method === 'checkCode') return Promise.resolve(false);
    if (method === 'store') { st.extra = Object.assign(st.extra || {}, { [args[0]]: args[1] }); localStorage.setItem(K, JSON.stringify(st)); return Promise.resolve(true); }
    if (method === 'call') return Promise.reject(new Error('Tests and codes need Quest Hub. Open this game from Quest Hub.'));
    return Promise.resolve(null);
  }
  let info = null;
  window.QuestHub = {
    async init() { info = await rpc('init', []); return info; },
    save(save, grades, summary) { return rpc('save', [save, grades || {}, summary || {}]); },
    checkCode(kind, code) { return rpc('checkCode', [kind, code]); },
    // Server-checked game actions: startBoss(day, code), submitBoss(day, attemptId, answers), checkBriefing(day, code)
    call(name, ...args) { return rpc('call', [name, args]); },
    // Small extra data kept with the student's progress (e.g. a Data Lab grid). Read back from init().extra.
    store(key, value) { if (info) { info.extra = info.extra || {}; info.extra[key] = value; } return rpc('store', [key, value]); },
    setContext(ctx) { if (inHub) window.parent.postMessage({ qh: 1, id: 0, method: 'setContext', args: [ctx] }, '*'); },
    openHelper(ctx) { if (inHub) window.parent.postMessage({ qh: 1, id: 0, method: 'openHelper', args: [ctx || null] }, '*'); },
    fill(text) {
      const i = info || {};
      return String(text).replace(/\{teacher\}/g, i.teacherName || 'your teacher').replace(/\{teacherLast\}/g, i.teacherLastName || '')
        .replace(/\{town\}/g, i.town || 'town').replace(/\{school\}/g, i.school || 'school').replace(/\{first\}/g, (i.player || {}).firstName || 'friend');
    },
    get info() { return info; }
  };
})();
