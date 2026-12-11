/* Quest Hub server for Alpha Quest Arcade (replaces the Apps Script gradebook functions). */
window.QHServer = (function () {
  let info = null;
  const ready = () => info ? Promise.resolve(info) : QuestHub.init().then(i => (info = i));
  const recorded = p => (p >= 70 ? 100 : p);
  function curDay() { try { return (typeof CUR !== 'undefined' && CUR && CUR.n) || null; } catch (e) { return null; } }
  function nextDay(json) { try { const S = JSON.parse(json), pr = S.progress || {}; let n = 1; while (pr[n] && pr[n].passed) n++; return n; } catch (e) { return null; } }
  return {
    async getStudent() {
      const i = await ready(); let st = null;
      try { st = i.save ? (typeof i.save === 'string' ? JSON.parse(i.save) : i.save) : null; } catch (e) {}
      const o = (i.options || {}).openThrough;
      return { email: i.player.email, state: st, pass: 70, cap: 90, release: {}, teacher: !!i.preview, openThrough: o == null ? null : o, classroomUrl: '' };
    },
    async saveState(j) { await ready(); return QuestHub.save(j, {}, { day: nextDay(j) }); },
    async saveCheckpoint(p) {
      if (!p || p.pct === '' || p.pct == null) return true; // teacher-graded project day
      const g = {}; g[p.day] = { raw: +p.pct, pct: recorded(+p.pct), type: 'day' };
      return QuestHub.save(undefined, g);
    },
    async saveTest(p) {
      const d = curDay(); if (!d) return true;
      const g = {}; g[d] = { raw: +p.pct, pct: +(p.grade != null ? p.grade : p.pct), type: 'test', attempts: p.attempt };
      return QuestHub.save(undefined, g);
    },
    async savePledge(p) { return QuestHub.store('pledge_' + (p && p.kind || 'pledge'), p); },
    async saveJournal(p) { return QuestHub.store('journal_' + (p && p.day), p); },
    async setOpenThrough(p) { await QuestHub.call('setOption', 'openThrough', p.n === '' ? null : +p.n); return true; },
    async teacherInfo() { const i = await ready(); return i.preview ? { teacher: 'hub' } : null; },
    async checkCode(kind, code) { const i = await ready(); if (i.preview) return true; if (kind === 'teacher') return false; return QuestHub.checkCode('retake', code); },
    async checkMySheet() { return { ok: false, msg: 'In Quest Hub, your teacher checks this Google Sheet. Choose “I’ll finish it in Classroom”, then keep going.' }; },
    async reportError() { return true; },
    async logHelp() { return true; }
  };
})();
