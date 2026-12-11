/* Quest Hub server for Main Street: Hired (replaces the Apps Script gradebook functions). */
window.QHServer = (function () {
  let info = null;
  const ready = () => info ? Promise.resolve(info) : QuestHub.init().then(i => (info = i));
  const recorded = p => (p >= 70 ? 100 : p);
  const opt = k => ((info && info.options) || {})[k];
  function nextDay(json) { try { const S = JSON.parse(json), pr = S.progress || {}; let n = 1; while (pr[n] && pr[n].passed) n++; return n; } catch (e) { return null; } }
  function page(title, body) {
    const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + title + '</title><style>body{font:16px/1.5 Georgia,serif;max-width:760px;margin:30px auto;padding:0 20px}h1,h2{font-family:Arial,sans-serif}@media print{button{display:none}}</style></head><body><button onclick="print()">Print or save as PDF</button>' + body + '</body></html>';
    return URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return {
    async getStudent() {
      const i = await ready(); let st = null;
      try { st = i.save ? (typeof i.save === 'string' ? JSON.parse(i.save) : i.save) : null; } catch (e) {}
      return { email: i.player.email, state: st, pass: 70, cap: 90, minDay: opt('minDay') != null ? opt('minDay') : 30, minFri: opt('minFri') != null ? opt('minFri') : 25,
        startDay: opt('startDay') || 1, needCodes: false, release: {}, teacher: !!i.preview,
        // Teacher sign-off on job shadows is not in Quest Hub yet, so it never blocks a student.
        shadowTeacher: { permission: true, done: true }, resumeTeacher: {}, certs: {} };
    },
    async saveState(j) { await ready(); return QuestHub.save(j, {}, { day: nextDay(j) }); },
    async saveCheckpoint(p) {
      if (!p || p.pct === '' || p.pct == null) return true;
      const g = {}; g[p.day] = { raw: +p.pct, pct: recorded(+p.pct), type: 'day' }; return QuestHub.save(undefined, g);
    },
    async saveTest(p) {
      const d = p && (p.day || p.reviewDay); if (!d) return QuestHub.store('test_' + (p && (p.kind || p.test) || 'x'), p);
      const g = {}; g[d] = { raw: +p.pct, pct: +(p.grade != null ? p.grade : p.pct), type: 'test' }; return QuestHub.save(undefined, g);
    },
    async saveWriting(p) { return QuestHub.store('writing_' + (p && p.day), p); },
    async saveShadow(p) { return QuestHub.store('shadow', p); },
    async saveCert(j) { const p = typeof j === 'string' ? JSON.parse(j) : j; await QuestHub.store('cert_' + (p.key || 'x'), p); return { ok: true }; },
    async uploadCertFile() { return { ok: false, msg: 'In Quest Hub, paste the certificate link or ID instead of uploading a file.' }; },
    async makeResumeDoc(j) {
      const r = JSON.parse(j); let body = '';
      try { body = resumeHTML(r); } catch (e) { body = '<pre>' + esc(JSON.stringify(r, null, 2)) + '</pre>'; }
      await QuestHub.store('resume', r);
      return { ok: true, url: page('My résumé', body) };
    },
    async makeShadowDoc(j) {
      const p = JSON.parse(j), w = p.writing || {};
      const body = '<h1>Job Shadow Packet</h1><p><b>' + esc(p.name) + '</b></p>' + Object.keys(w).map(k => '<h2>' + esc(k) + '</h2><p>' + esc(w[k]).replace(/\n/g, '<br>') + '</p>').join('');
      await QuestHub.store('shadowPacket', p);
      return { ok: true, url: page('Job Shadow Packet', body) };
    },
    async checkMySheet() { return { ok: false, msg: 'In Quest Hub, your teacher checks this Google Sheet. Choose the button to keep going.' }; },
    async checkCode(kind, code) { const i = await ready(); if (i.preview) return true; if (kind === 'teacher') return false; return QuestHub.checkCode('retake', code); },
    async teacherInfo() { const i = await ready(); return i.preview ? { startDay: opt('startDay') || 1 } : null; },
    async setStartDay(code, n) { await QuestHub.call('setOption', 'startDay', +n || 1); return true; },
    async reportError() { return true; }
  };
})();
