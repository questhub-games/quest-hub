/* Quest Hub server for Ledger Quest (replaces the Apps Script gradebook functions). */
window.QHServer = (function () {
  let info = null;
  const ready = () => info ? Promise.resolve(info) : QuestHub.init().then(i => (info = i));
  const recorded = p => (p >= 70 ? 100 : p);
  const opt = k => ((info && info.options) || {})[k];
  const fx = (name, args) => FXLOCAL[name].apply(FXLOCAL, args); // Ledgermoor Fortunes runs as a practice table
  return {
    async getStudent() {
      const i = await ready(); let st = null;
      try { st = i.save ? (typeof i.save === 'string' ? JSON.parse(i.save) : i.save) : null; } catch (e) {}
      return { email: i.player.email, pass: 70, cap: 90, release: opt('release') ? { all: true } : {}, fxOpen: !!opt('fxOpen') || !!i.preview, state: st };
    },
    async saveState(j) {
      await ready(); let day = null;
      try { const S = JSON.parse(j), pr = S.progress || {}; day = 1; while (pr[day] && (pr[day].passed || pr[day].best >= 70)) day++; } catch (e) {}
      return QuestHub.save(j, {}, { day });
    },
    async saveCheckpoint(p) {
      if (!p || p.score == null || p.status === 'In progress' || /Bonus/.test(p.title || '')) return true;
      const g = {}; g[p.day] = { raw: +p.score, pct: recorded(+p.score), type: 'day' }; return QuestHub.save(undefined, g);
    },
    async saveTest(p) { return QuestHub.store('test_' + (p && p.kind || 'x'), p); },
    async saveCertification(p) { return QuestHub.store('cert', p); },
    async logPip(p) { return true; },
    async checkCode(kind, code) { const i = await ready(); if (i.preview) return true; if (kind === 'teacher') return false; return QuestHub.checkCode('retake', code); },
    async teacherInfo() { const i = await ready(); return i.preview ? { teacher: '(teacher)', post: '(your retake code)', boss1: '(your retake code)', boss3: '(your retake code)', boss45: '(your retake code)', boss6: '(your retake code)', boss7: '(your retake code)' } : null; },
    async fxSetOpen(code, want) { await QuestHub.call('setOption', 'fxOpen', !!want); return { open: !!want }; },
    async checkMySheet() { return { ok: false, msg: 'In Quest Hub, your teacher checks this Google Sheet.' }; },
    fxCreate() { return fx('fxCreate', arguments); }, fxJoin() { return fx('fxJoin', arguments); }, fxPoll() { return fx('fxPoll', arguments); },
    fxCommit() { return fx('fxCommit', arguments); }, fxRender() { return fx('fxRender', arguments); }
  };
})();
