/* Lets games built for Google Apps Script run inside Quest Hub unchanged.
   It provides google.script.run; each call goes to window.QHServer[fn](...args) (a per-game file),
   which keeps the game's data with Quest Hub instead of a teacher's Google Drive. */
(function () {
  if (!(window.parent && window.parent !== window)) return; // opened directly: let the game use its own offline mode
  function runner(ok, fail) {
    return new Proxy({}, {
      get(_, name) {
        if (name === 'withSuccessHandler') return f => runner(f, fail);
        if (name === 'withFailureHandler') return f => runner(ok, f);
        if (name === 'withUserObject') return () => runner(ok, fail);
        return (...args) => {
          const impl = window.QHServer && window.QHServer[name];
          const p = impl ? Promise.resolve().then(() => impl.apply(window.QHServer, args)) : Promise.reject(new Error('Not available in Quest Hub: ' + name));
          p.then(r => { if (ok) ok(r); }, e => { console.warn('[QHServer]', name, e); if (fail) fail(e); });
        };
      }
    });
  }
  window.google = window.google || {};
  window.google.script = { run: runner(null, null), host: { close() {}, setHeight() {}, setWidth() {}, editor: { focus() {} } },
    url: { getLocation(cb) { cb && cb({ hash: '', parameter: {}, parameters: {} }); } }, history: { push() {}, replace() {}, setChangeHandler() {} } };
})();
