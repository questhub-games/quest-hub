(function () {
  const { $, esc, toast, when } = UI, D = QH_CONFIG.DEFAULTS, S = QHShared;
  let teacher = null, classes = [], cur = null, curTab = 'games';
  const show = v => ['vProfile', 'vClasses', 'vClass'].forEach(x => $(x).classList.toggle('hide', x !== v));

  // ---------- settings
  function fillProfile(p) {
    $('pTitle').value = p.teacherTitle != null ? p.teacherTitle : D.teacherTitle;
    $('pLast').value = p.teacherLastName || D.teacherLastName;
    $('pTown').value = p.town || D.town;
    $('pSchool').value = p.school || D.school;
    $('pState').value = p.state || D.state;
    prev();
  }
  function prev() {
    $('pPrev').textContent = S.teacherDisplay({ teacherTitle: $('pTitle').value, teacherLastName: $('pLast').value });
    $('pPrevTown').textContent = $('pTown').value;
  }
  ['pTitle', 'pLast', 'pTown'].forEach(id => $(id).addEventListener('input', prev));
  $('pSave').onclick = async () => {
    try {
      if (!$('pLast').value.trim()) throw new Error('Enter the name students call you.');
      if (!$('pTown').value.trim()) throw new Error('Enter a town or area name.');
      teacher = await QH.saveTeacher({ teacherTitle: $('pTitle').value, teacherLastName: $('pLast').value.trim(), town: $('pTown').value.trim(), school: $('pSchool').value.trim(), state: $('pState').value.trim() || D.state });
      toast('Settings saved'); await loadClasses();
    } catch (e) { $('pErr').textContent = e.message; }
  };
  $('pCancel').onclick = () => teacher ? loadClasses() : null;
  $('btnProfile').onclick = () => { fillProfile(teacher || {}); $('pCancel').classList.toggle('hide', !teacher); show('vProfile'); };
  $('btnOut').onclick = () => QH.signOut();

  // ---------- class list
  async function loadClasses() {
    classes = await QH.listClasses();
    const cat = await UI.catalog();
    $('classList').innerHTML = classes.length ? classes.map(c => {
      const g = Object.keys(c.games || {}).filter(k => c.games[k].assigned).map(k => (cat.find(x => x.id === k) || { title: k }).title);
      return `<div class="card"><h3>${esc(c.name)}</h3><div class="muted small">${esc(c.period || '')}</div>
        <p class="small">${c.studentCount} student${c.studentCount === 1 ? '' : 's'} · code <strong>${esc(c.joinCode)}</strong></p>
        <p class="small muted">${g.length ? esc(g.join(', ')) : 'No games assigned yet'}</p>
        <button data-open="${esc(c.id)}">Open class</button></div>`;
    }).join('') : '<div class="card muted">No classes yet. Create your first class above.</div>';
    document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openClass(b.dataset.open));
    show('vClasses');
  }
  $('nCreate').onclick = async () => {
    $('nErr').textContent = '';
    try {
      if (!$('nName').value.trim()) throw new Error('Give the class a name.');
      const c = await QH.createClass({ name: $('nName').value.trim(), period: $('nPeriod').value.trim() });
      $('nName').value = $('nPeriod').value = ''; toast('Class created'); await openClass(c.id);
    } catch (e) { $('nErr').textContent = e.message; }
  };

  // ---------- one class
  async function openClass(id) {
    classes = await QH.listClasses();
    cur = classes.find(c => c.id === id); if (!cur) return loadClasses();
    $('cTitle').textContent = cur.name;
    $('cSub').textContent = [cur.period, S.teacherDisplay(cur), cur.town].filter(Boolean).join(' · ');
    $('cCode').textContent = cur.joinCode;
    show('vClass'); await tab(curTab);
  }
  $('back').onclick = e => { e.preventDefault(); loadClasses(); };
  $('cNewCode').onclick = async () => {
    if (!await UI.ask('Make a new class code? The old code will stop working for new students. Students already in the class stay in it.')) return;
    $('cCode').textContent = await QH.newJoinCode(cur.id); toast('New code made');
  };

  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => tab(b.dataset.tab));
  async function tab(name) {
    curTab = name;
    document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
    ['games', 'progress', 'students', 'helper', 'settings'].forEach(t => $('t' + t[0].toUpperCase() + t.slice(1)).classList.toggle('hide', t !== name));
    await ({ games: rGames, progress: rProgress, students: rStudents, helper: rHelper, settings: rSettings })[name]();
  }

  async function rGames() {
    const cat = await UI.catalog(), codes = await QH.getCodes(cur.id);
    $('tGames').innerHTML = '<div class="grid">' + cat.map(g => {
      const s = (cur.games || {})[g.id] || {}, ready = g.status === 'ready' || g.status === 'beta', on = !!s.assigned;
      const c = codes[g.id] || {};
      return `<div class="card" data-game="${g.id}">
        <h3>${esc(g.title)} ${g.status === 'beta' ? '<span class="pill warn">Beta</span>' : ''}</h3>
        <div class="small muted">${esc(g.course)} · grades ${esc(g.grades)}${g.days ? ' · ' + g.days + ' days' : ''}</div>
        <p class="small">${esc(g.blurb)}</p>
        ${ready ? `
          <label><input type="checkbox" class="gAssign" ${on ? 'checked' : ''} style="width:auto"> Assigned to this class</label>
          <label><input type="checkbox" class="gHelper" ${s.helper !== false ? 'checked' : ''} style="width:auto"> Study helper on</label>
          <label>Retake code (for boss-battle retakes)</label><input class="gRetake" value="${esc(c.retake || '')}" placeholder="e.g. EMBER42">
          <p class="row" style="margin-top:12px"><button class="small gSave">Save</button>
          <a class="btn ghost small" href="play.html?class=${encodeURIComponent(cur.id)}&game=${g.id}${location.search.replace('?', '&')}">Preview as student</a></p>`
        : '<span class="pill warn">Coming soon</span>'}
      </div>`;
    }).join('') + '</div>';
    document.querySelectorAll('[data-game] .gSave').forEach(b => b.onclick = async () => {
      const card = b.closest('[data-game]'), id = card.dataset.game;
      const games = Object.assign({}, cur.games || {});
      games[id] = Object.assign({}, games[id] || {}, { assigned: card.querySelector('.gAssign').checked, helper: card.querySelector('.gHelper').checked });
      cur = Object.assign(cur, await QH.updateClass(cur.id, { games }));
      await QH.setCodes(cur.id, id, { retake: card.querySelector('.gRetake').value.trim().toUpperCase() });
      toast('Saved');
    });
  }

  async function rProgress() {
    const [prog, studs, cat] = await Promise.all([QH.listProgress(cur.id), QH.listStudents(cur.id), UI.catalog()]);
    const assigned = Object.keys(cur.games || {}).filter(k => cur.games[k].assigned);
    if (!assigned.length) { $('tProgress').innerHTML = '<div class="card muted">Assign a game first.</div>'; return; }
    $('tProgress').innerHTML = assigned.map(gid => {
      const g = cat.find(x => x.id === gid) || { title: gid, days: 0 };
      const rows = studs.map(s => {
        const p = prog.find(x => x.uid === s.uid && x.gameId === gid) || {};
        const grades = p.grades || {}, days = Object.keys(grades).map(Number);
        const n = Math.max(g.days || 0, days.length ? Math.max.apply(null, days) : 0);
        const vals = days.map(d => grades[d].pct || 0);
        const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
        const cells = []; for (let d = 1; d <= n; d++) {
          const x = grades[d]; cells.push(`<td class="small" title="Day ${d}">${x ? `<span class="pill ${x.pct >= 70 ? 'ok' : x.pct >= 60 ? 'warn' : 'bad'}">${x.pct}</span>` : ''}</td>`);
        }
        return `<tr><td>${esc(s.name)}<div class="small muted">${esc(s.email)}</div></td><td>${p.summary && p.summary.day ? 'Day ' + p.summary.day : '—'}</td><td>${avg == null ? '—' : avg + '%'}</td><td class="small">${when(p.updatedAt)}</td>${cells.join('')}</tr>`;
      });
      const heads = []; for (let d = 1; d <= (g.days || 0); d++) heads.push(`<th>D${d}</th>`);
      return `<div class="card"><h3>${esc(g.title)}</h3>${studs.length ? `<div class="tablewrap"><table><thead><tr><th>Student</th><th>Now on</th><th>Average</th><th>Last played</th>${heads.join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>` : '<p class="muted">No students have joined yet. Share the class code.</p>'}</div>`;
    }).join('');
  }

  async function rStudents() {
    const studs = await QH.listStudents(cur.id);
    $('tStudents').innerHTML = `<div class="card"><p class="small muted">Students join at this site with the class code <strong>${esc(cur.joinCode)}</strong>.</p>` +
      (studs.length ? `<table><thead><tr><th>Name</th><th>Email</th><th>Joined</th><th></th></tr></thead><tbody>` + studs.map(s =>
        `<tr><td>${esc(s.name)}</td><td>${esc(s.email)}</td><td>${when(s.joinedAt)}</td><td><button class="small ghost" data-rm="${esc(s.uid)}">Remove</button></td></tr>`).join('') + '</tbody></table>'
        : '<p class="muted">No students yet.</p>') + '</div>';
    document.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => {
      if (!await UI.ask('Remove this student from the class? Their saved progress is kept.')) return;
      await QH.removeStudent(cur.id, b.dataset.rm); toast('Removed'); rStudents();
    });
  }

  async function rHelper() {
    const logs = await QH.listHelpLogs(cur.id);
    const flagged = logs.filter(l => l.flagged).length;
    $('tHelper').innerHTML = `<div class="card"><p class="small muted">Every question students ask the study helper, and its answer. ${flagged ? `<span class="pill bad">${flagged} flagged for a possible safety concern</span>` : ''}</p>` +
      (logs.length ? '<div class="tablewrap"><table><thead><tr><th>When</th><th>Student</th><th>Where</th><th>Question</th><th>Helper said</th></tr></thead><tbody>' + logs.map(l =>
        `<tr class="${l.flagged ? 'flag' : ''}"><td class="small">${when(l.at)}</td><td>${esc(l.name)}</td><td class="small">${esc(l.gameId)}${l.day ? ' · Day ' + l.day : ''}<div class="muted">${esc(l.activity || '')}</div></td><td>${l.flagged ? '⚠️ ' : ''}${esc(l.question)}</td><td class="small">${esc(l.reply)}</td></tr>`).join('') + '</tbody></table></div>'
        : '<p class="muted">No questions yet.</p>') + '</div>';
  }

  function rSettings() {
    $('sTitle').value = cur.teacherTitle != null ? cur.teacherTitle : D.teacherTitle;
    $('sLast').value = cur.teacherLastName || ''; $('sTown').value = cur.town || ''; $('sSchool').value = cur.school || ''; $('sState').value = cur.state || D.state;
    $('sName').value = cur.name; $('sPeriod').value = cur.period || '';
  }
  $('sSave').onclick = async () => {
    try {
      if (!$('sName').value.trim() || !$('sLast').value.trim() || !$('sTown').value.trim()) throw new Error('Class name, teacher name and town are required.');
      cur = Object.assign(cur, await QH.updateClass(cur.id, { name: $('sName').value.trim(), period: $('sPeriod').value.trim(), teacherTitle: $('sTitle').value, teacherLastName: $('sLast').value.trim(), town: $('sTown').value.trim(), school: $('sSchool').value.trim(), state: $('sState').value.trim() || D.state }));
      toast('Class settings saved'); openClass(cur.id);
    } catch (e) { $('sErr').textContent = e.message; }
  };
  $('sArchive').onclick = async () => {
    if (!await UI.ask('Archive this class? Students will no longer see it. Progress is kept.')) return;
    await QH.updateClass(cur.id, { archived: true }); toast('Class archived'); loadClasses();
  };

  // ---------- start
  (async () => {
    await QH.ready();
    UI.guard(async () => {
      teacher = await QH.getTeacher();
      if (!teacher) { fillProfile({}); $('pCancel').classList.add('hide'); show('vProfile'); }
      else loadClasses();
    });
  })();
})();
