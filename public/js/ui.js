// Small UI helpers shared by the pages.
window.UI = {
  $(id) { return document.getElementById(id); },
  esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  toast(msg) {
    document.querySelectorAll('.toast').forEach(x => x.remove());
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; t.setAttribute('role', 'status');
    document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
  },
  when(ts) {
    if (!ts) return '—';
    const ms = typeof ts === 'number' ? ts : (ts.toMillis ? ts.toMillis() : Date.parse(ts));
    const d = new Date(ms); return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  },
  // In-page yes/no box (browser confirm() is blocked in some hosts).
  ask(msg) {
    if (window.__autoConfirm !== undefined) return Promise.resolve(window.__autoConfirm);
    return new Promise(res => {
      const bg = document.createElement('div');
      bg.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:100';
      bg.innerHTML = '<div class="card" role="dialog" aria-modal="true" style="max-width:440px;margin:16px"><p></p><p><button class="y">Yes</button> <button class="ghost n">Cancel</button></p></div>';
      bg.querySelector('p').textContent = msg;
      const done = v => { bg.remove(); res(v); };
      bg.querySelector('.y').onclick = () => done(true); bg.querySelector('.n').onclick = () => done(false);
      document.body.appendChild(bg); bg.querySelector('.y').focus();
    });
  },
  async catalog() {
    if (!UI._cat) UI._cat = (await (await fetch('games/catalog.json')).json()).games;
    return UI._cat;
  },
  // Sends signed-out users back to the start page.
  guard(cb) {
    let done = false;
    QH.onChange(u => {
      if (!u) { location.href = 'index.html' + location.search; return; }
      if (done) return; done = true;
      const w = document.getElementById('who'); if (w) w.textContent = u.email;
      cb(u);
    });
  }
};
