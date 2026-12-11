/* Quest Hub server for Market Conquest (replaces the Apps Script functions boot, saveGame, music, board). */
window.QHServer = (function () {
  let info = null;
  const ready = () => info ? Promise.resolve(info) : QuestHub.init().then(i => (info = i));
  return {
    async boot() { const i = await ready(); return { email: i.player.email, teacher: !!i.preview, save: i.save ? (typeof i.save === 'string' ? i.save : JSON.stringify(i.save)) : '' }; },
    async saveGame(j) {
      await ready();
      if (!j) return QuestHub.save('', {}, {});
      let G = {}; try { G = JSON.parse(j); } catch (e) {}
      const grades = {};
      Object.keys(G.grades || {}).forEach(k => { const g = G.grades[k]; if (g && g.pct != null && +k) grades[k] = { raw: g.raw != null ? g.raw : g.pct, pct: g.pct, type: g.type || 'day' }; });
      const m = G.summary || {};
      return QuestHub.save(j, grades, { day: G.cday || 1, company: m.company, market: m.market, won: m.won, share: m.share, cash: m.cash, acc: m.acc });
    },
    async music(name) {
      const buf = await (await fetch('music/' + String(name).replace(/[^a-z0-9_-]/gi, '') + '.mp3')).arrayBuffer();
      let bin = '', b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 32768) bin += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
      return btoa(bin);
    },
    async board() { return QuestHub.call('classBoard'); },
    async classReport() { throw new Error('Use the Progress tab in the Teacher Hub.'); }
  };
})();
