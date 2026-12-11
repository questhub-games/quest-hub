/* Quest Hub bridge for Mission Intro to Technology (added by tools/port-mission-intro.js).
   The game calls call("whoAmI") etc.; inside Quest Hub those go here instead of Apps Script. */
(function () {
  var inHub = window.parent && window.parent !== window;
  var info = null, labs = {};
  function labOf(day) { var d = (window.DAYS || []).find(function (x) { return x && x.day === +day; }); return d && d.sheet && d.sheet.template; }
  function townTag(t) { return String(t || 'Town').replace(/[^A-Za-z0-9]/g, '') || 'Town'; }
  // Fills {town} {townTag} {towntag} {teacher} {school} in the course content with this class's settings.
  function fillAll() {
    var t = (info && info.town) || 'Cal-Wheat';
    var map = { '{town}': t, '{townTag}': townTag(t), '{towntag}': townTag(t).toLowerCase(),
      '{teacher}': (info && info.teacherName) || 'your teacher', '{school}': (info && info.school) || t };
    var seen = new WeakSet();
    function walk(o) {
      if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o);
      Object.keys(o).forEach(function (k) {
        var v = o[k];
        if (typeof v === 'string' && v.indexOf('{') >= 0) { for (var key in map) v = v.split(key).join(map[key]); o[k] = v; }
        else if (v && typeof v === 'object') walk(v);
      });
    }
    [window.CH, window.DAYS, window.BRIEF].forEach(walk);
  }
  function maxDay(json) {
    try { var p = JSON.parse(json), m = 0; Object.keys(p.days || {}).forEach(function (d) { if (+d > m) m = +d; }); return m || 1; } catch (e) { return null; }
  }
  window.QHB = {
    on: inHub,
    fillAll: fillAll,
    call: function (fn, args) {
      switch (fn) {
        case 'whoAmI':
          return QuestHub.init().then(function (i) {
            info = i; fillAll();
            return { email: (i.player && i.player.email) || '', name: (i.player && i.player.name) || 'Cadet', isTeacher: !!i.preview };
          });
        case 'loadProgress': return Promise.resolve(info && info.save ? info.save : null);
        case 'saveProgress': return QuestHub.save(args[0], {}, { day: maxDay(args[0]) });
        case 'reportDay': {
          var g = {}; g[args[0]] = { raw: args[1], pct: args[1] >= 70 ? 100 : args[1], type: 'day' };
          return QuestHub.save(undefined, g);
        }
        case 'startBoss': case 'submitBoss': case 'checkBriefing':
          return QuestHub.call.apply(QuestHub, [fn].concat(args));
        // Data Labs: an in-game spreadsheet replaces the Google Sheets copy.
        case 'openSheet': {
          var t = labOf(args[0]); if (!t) return Promise.resolve({ error: 'No Data Lab on this day.' });
          labs[args[0]] = labs[args[0]] || ((info && info.extra) || {})['lab' + args[0]] || {};
          MiniSheet.open(document, t, labs[args[0]], function (data) { labs[args[0]] = data; QuestHub.store('lab' + args[0], data); });
          return Promise.resolve({ error: 'Your Data Lab is open. When you finish, click Check my work.' });
        }
        case 'checkSheet': {
          var t2 = labOf(args[0]); if (!t2) return Promise.resolve({ error: 'No Data Lab on this day.' });
          var d2 = labs[args[0]] || ((info && info.extra) || {})['lab' + args[0]];
          if (!d2) return Promise.resolve({ error: 'Open your Data Lab first.' });
          return Promise.resolve(MiniSheet.grade(t2, d2));
        }
        default: return Promise.reject(new Error('Unknown request: ' + fn));
      }
    }
  };
  // Outside the hub (local preview) the default names still replace the tokens.
  if (!inHub) document.addEventListener('DOMContentLoaded', fillAll);
})();
