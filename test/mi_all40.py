# Plays all 40 days of Mission Intro to Technology inside Quest Hub (demo mode) as a STUDENT,
# through the game's own screens, in order. Day order and 70% unlocks are enforced by the game.
# window.BO_FAST shortens narration and arcade timers (the 35-minute clock is not tested here).
# Arcade Bays (skill games you must win) are marked complete directly; they are unchanged from v7.
import subprocess, sys, time, os, json, re
from playwright.sync_api import sync_playwright

ROOT = os.path.join(os.path.dirname(__file__), '..', 'public')
BANK = json.load(open('/home/claude/private/mission-intro-tech.bank.json'))   # private; never in the repo
ONLY = [int(x) for x in os.environ.get('DAYS', '').split(',') if x] or list(range(1, 41))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8771', '-d', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
B = 'http://localhost:8771/'
errors, report = [], []

def sign_in(page, role, name, email):
    page.goto(B + 'index.html'); page.fill('#mName', name); page.fill('#mEmail', email)
    page.click(f'[data-role={role}][data-p=google]'); page.wait_for_url('**/' + role + '.html*')

def norm(t): return re.sub(r'\s+', ' ', re.sub(r'^[A-D]\.\s*', '', t or '')).strip()

class Stuck(Exception): pass
BOSS_MISS = {}  # days where the first boss try misses some on purpose

def run():
  with sync_playwright() as p:
    br = p.chromium.launch(); page = br.new_page(viewport={'width': 1366, 'height': 900})
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)[:300]))
    page.on('console', lambda m: errors.append('console: ' + m.text[:300]) if m.type == 'error' else None)
    page.add_init_script('window.BO_FAST = true; window.__autoConfirm = true;')
    page.goto(B + 'index.html'); page.evaluate('localStorage.clear()')
    page.evaluate('b => localStorage.setItem("qh_bank_mission-intro-tech", b)', json.dumps(BANK))
    sign_in(page, 'teacher', 'Kevin Kilker', 'k@example.org'); page.click('#pSave')
    page.fill('#nName', 'Tech 7'); page.click('#nCreate'); page.wait_for_selector('#vClass:not(.hide)')
    code = page.text_content('#cCode').strip()
    c = page.locator('[data-game=mission-intro-tech]'); c.locator('.gAssign').check(); c.locator('.gRetake').fill('AGAIN7'); c.locator('.gSave').click(); page.wait_for_timeout(300)
    page.click('#btnOut'); page.wait_for_url('**/index.html*')
    sign_in(page, 'student', 'Bot Student', 'bot@example.org')
    page.fill('#jCode', code); page.click('#jGo'); page.wait_for_selector('a.btn:has-text("Play")')
    page.click('a.btn:has-text("Play")'); page.wait_for_url('**/play.html*')
    fr = None
    for _ in range(100):
        fr = next((f for f in page.frames if '/games/mission-intro-tech/' in f.url), None)
        if fr and fr.evaluate('typeof BO !== "undefined" && !!BO.P()'): break
        page.wait_for_timeout(200)
    fr.wait_for_function('() => /bot@example.org/.test((document.getElementById("who")||{}).textContent||"")', timeout=15000)

    W = lambda ms: page.wait_for_timeout(ms)
    def ev(js, arg=None): return fr.evaluate(js, arg) if arg is not None else fr.evaluate(js)
    def has(sel): return ev(f'!!document.querySelector({json.dumps(sel)})')
    def visible(sel): return ev(f'(() => {{ const e = document.querySelector({json.dumps(sel)}); return !!e && e.offsetParent !== null && !e.disabled; }})()')
    def modal_text(): return ev('(document.querySelector("#modal")||{}).innerText || ""')
    def finish():  # click Mission Complete when it shows
        for _ in range(60):
            if visible('#mcGo'): fr.click('#mcGo'); W(200); return True
            W(150)
        raise Stuck('no Mission Complete button:\n' + modal_text()[:700])

    def answer_quiz(pool):
        """pool: list of [question, options, correctIndex, ...]. Answers every question shown until Mission Complete."""
        for _ in range(80):
            if visible('#mcGo'): return finish()
            q = ev('(() => { const c = document.querySelector("#modal"); const ps = [...c.querySelectorAll("p, .q, h3, div")].map(e => e.innerText.trim()); return c.innerText; })()')
            opts = ev('[...document.querySelectorAll("#modal .opt")].filter(b => !b.disabled).map(b => b.innerText)')
            if opts:
                hit = None
                for item in pool:
                    if item[0] in q:
                        want = norm(item[1][item[2]])
                        hit = next((i for i, o in enumerate(opts) if norm(o) == want), None)
                        if hit is not None: break
                if hit is None: raise Stuck('quiz answer not found:\n' + q[:600] + '\nOPTS ' + str(opts))
                fr.locator('#modal .opt:not([disabled])').nth(hit).click(); W(150)
            if visible('#modal .nextq'): fr.click('#modal .nextq'); W(150)
            elif not opts: W(200)
        raise Stuck('quiz never finished:\n' + modal_text()[:600])

    def station(n, d, k):
        ev(f'BO.openStation({json.dumps(k)})'); W(300)
        if k == 'typing':
            for _ in range(6):
                if visible('#mcGo'): break
                txt = ev('[...document.querySelectorAll("#tl span")].map(s => s.textContent).join("")').replace('\xa0', ' ')
                fr.click('#tl'); page.keyboard.type(txt, delay=3); W(600)
            return finish()
        if k == 'show':
            for _ in range(40):
                if visible('#mcGo'): return finish()
                if visible('#lsNext'): fr.click('#lsNext')
                W(250)
            raise Stuck('lantern show stuck:\n' + modal_text()[:500])
        if k == 'stones':
            for _ in range(40):
                if visible('#mcGo'): return finish()
                if visible('#stDone'): fr.click('#stDone')
                W(250)
            raise Stuck('stones stuck:\n' + modal_text()[:500])
        if k.startswith('arcade'):
            i = int(k[6:]); ev('n => { const s = BO.D(n); s.arcade = s.arcade || {}; s.arcade[%d] = true; BO.commit(n); BO.closeModal(); }' % i, n); W(150); return
        if k == 'gates': return answer_quiz(d['gates'])
        if k == 'desk': return answer_quiz(d['desk']['steps'])
        if k == 'sheet':
            fr.click('#shOpen'); fr.wait_for_selector('#minisheet')
            fill = lambda c, v: fr.fill(f'[data-cell="{c}"]', v)
            if d['sheet']['template'] == 'MediaBalancePlanner':
                for i, a in enumerate(['gaming', 'video calls', 'short videos', 'music']): fill(f'A{i+2}', a)
                for r in [2, 3, 4, 5]:
                    for j, col in enumerate('BCDEF'): fill(f'{col}{r}', str(10 * r + j))
                    fill(f'G{r}', f'=SUM(B{r}:F{r})'); fill(f'H{r}', 'happy')
                fill('G7', '=SUM(G2:G5)'); fill('B9', 'No phone after 9 p.m. on school nights for two weeks')
            else:
                for j, col in enumerate('BCD'):
                    for i, v in enumerate([[1,1,1,1,1],[0,0,0,0,0],[1,1,1,1,0]][j]): fill(f'{col}{i+2}', str(v))
                    fill(f'{col}7', f'=SUM({col}2:{col}6)')
                fill('B9', 'A'); fill('B10', 'Source A has a named reporter, a recent date, and links to evidence.')
            fr.click('#msClose'); W(300); fr.click('#shCheck'); W(500)
            m = modal_text()
            if '100%' not in m: raise Stuck('Data Lab not 100:\n' + m[:600])
            return finish()
        if k == 'game':
            kind = d['game']['kind']
            if kind == 'rocketbonus':
                fr.click('#go'); W(400)
                for _ in range(6):
                    if visible('#mcGo'): break
                    txt = ev('[...document.querySelectorAll("#tl span")].map(s => s.textContent).join("")').replace('\xa0', ' ')
                    fr.click('#tl'); page.keyboard.type(txt, delay=3); W(600)
                return finish()
            if kind == 'match':
                pairs = d['game']['pairs']; partner = {}
                for a_, b_ in pairs: partner[a_] = b_; partner[b_] = a_
                known = {}
                for _ in range(200):
                    if visible('#mcGo'): return finish()
                    st = ev('[...document.querySelectorAll("#gArea .mcard")].map(e => e.classList.contains("gone") ? null : e.textContent)')
                    open_ = [i for i, t in enumerate(st) if t is not None]
                    if not open_: W(300); continue
                    a_ = open_[0]; fr.locator('#gArea .mcard').nth(a_).click(); W(60)
                    ta = ev('i => document.querySelectorAll("#gArea .mcard")[i].textContent', a_); known[a_] = ta
                    want = partner.get(ta); j = next((x for x, t in known.items() if t == want and x != a_ and x in open_), None)
                    if j is None: j = next(x for x in open_ if x != a_ and x not in known)
                    fr.locator('#gArea .mcard').nth(j).click(); W(60)
                    known[j] = ev('i => document.querySelectorAll("#gArea .mcard")[i].textContent', j); W(1000)
                raise Stuck('match never finished')
            for _ in range(600):
                if visible('#mcGo'): return finish()
                it = ev('window.__g && window.__g.item ? [window.__g.item() || null, window.__g.busy ? window.__g.busy() : false] : null')
                if it and it[0] is not None and not it[1]:
                    if kind == 'sorter' and has('#b0'): fr.click('#b%d' % it[0][1])
                    elif kind == 'pirate' and has('#fire'): fr.click('#fire' if it[0][1] == 1 else '#pass')
                    elif kind == 'defense' and has('#sh button'): fr.locator('#sh button').nth(it[0][1]).click()
                W(120)
            raise Stuck('game %s never finished:\n%s' % (kind, modal_text()[:500]))
        if k == 'notes':
            notes = d['brief']['notes']
            for i, (_, ans) in enumerate(notes): fr.select_option(f'#nl select[data-i="{i}"]', label=ans)
            fr.click('#nbCheck'); W(300)
            if f'{len(notes)} / {len(notes)} correct' not in modal_text(): raise Stuck('notes not perfect:\n' + modal_text()[:600])
            return finish()
        if k == 'exit':
            if visible('#exCode'):
                fr.fill('#exCode', 'WRONG-CODE'); fr.click('#exGo'); W(500)
                if visible('#mcGo') or not visible('#exCode'): raise Stuck('wrong exit code was accepted')
                fr.fill('#exCode', BANK['briefCodes'][str(n)].lower()); fr.click('#exGo'); W(600)
            return answer_quiz(d['brief']['exit'])
        if k.startswith('lock'):
            lk = d['locks'][int(k[4:])]
            if visible('#lk'):
                fr.fill('#lk', 'definitely wrong'); fr.click('#lkGo'); W(200)
                if visible('#mcGo'): raise Stuck('wrong lock answer accepted')
                fr.fill('#lk', str(lk['answer']).upper()); fr.click('#lkGo'); W(300)
            return finish()
        if k == 'boss':
            pools = BANK['bank'][str(n)]; allq = pools['review'] + pools['gates'] + pools['extra'] if isinstance(pools, dict) else pools
            def fight(miss):
              W(800)
              for qi in range(60):
                if not has('#bossArea .opts'): break
                q = ev('document.querySelector("#bossArea h3").innerText')
                opts = ev('[...document.querySelectorAll("#bossArea .opt")].map(b => b.innerText)')
                item = next((x for x in allq if x[0] == q), None)
                if not item: raise Stuck('boss question not in bank: ' + q)
                want = norm(item[1][item[2]]); hit = next((i for i, o in enumerate(opts) if norm(o) == want), None)
                if qi < miss: hit = (hit + 1) % len(opts)
                fr.locator('#bossArea .opt').nth(hit).click(); W(60)
                if visible('#nx'): fr.click('#nx'); W(60)
                elif visible('#sub'): fr.click('#sub'); W(1500); break
              for _ in range(40):
                  if visible('#bBack'): t = modal_text(); fr.click('#bBack'); W(300); return t
                  W(150)
              raise Stuck('boss result never showed:\n' + modal_text()[:500])
            fr.click('#bStart'); t1 = fight(4 if n == 6 else 0)
            if n == 6:   # retake path: needs the class code, capped at 90, best score counts
                if 'Score: 87%' not in t1: raise Stuck('first boss try should be 87%:\n' + t1[:400])
                ev('BO.openDay(%d)' % n); W(200); ev('BO.openStation("boss")'); W(300); fr.fill('#code', 'nope'); fr.click('#bStart'); W(600)
                if 'not right' not in modal_text(): raise Stuck('wrong retake code not refused')
                fr.fill('#code', 'again7'); fr.click('#bStart'); t2 = fight(0)
                if 'Score: 90%' not in t2 or 'Best: 90%' not in t2: raise Stuck('retake not capped at 90:\n' + t2[:400])
                ev('BO.openDay(%d)' % n); W(200); ev('BO.openStation("boss")'); W(300); fr.fill('#code', 'AGAIN7'); fr.click('#bStart'); W(600)
                if 'one retake' not in modal_text(): raise Stuck('a second retake was allowed')
                ev('BO.closeModal()')
            return
        raise Stuck('unknown station ' + k)

    days = ev('BO.DAYS.map(d => d.day)')
    for n in days:
        if n not in ONLY: continue
        d = ev(f'BO.DAYS.find(x => x.day === {n})')
        if not ev(f'BO.isOpen({n})'): raise Stuck(f'Day {n} is still locked (previous day {ev(f"BO.dayPct({n-1})")}%)')
        ev(f'BO.openDay({n})'); W(300)
        sts = ev('[...document.querySelectorAll("#stationBar button")].map(b => b.dataset.st)')
        for k in sts:
            if not ev('!!document.querySelector("#dayScreen") && document.querySelector("#dayScreen").offsetParent !== null'): ev(f'BO.openDay({n})'); W(200)
            try: station(n, d, k)
            except Stuck as e:
                fr.screenshot(path=f'/tmp/stuck_d{n}_{k}.png') if hasattr(fr, 'screenshot') else page.screenshot(path=f'/tmp/stuck_d{n}_{k}.png')
                raise Stuck(f'Day {n} station {k}: {e}')
            ev('BO.closeModal && BO.closeModal()'); W(100)
        pct = ev(f'BO.dayPct({n})'); done = ev(f'BO.isDone({n})')
        report.append((n, d['type'], pct, done)); print(f'Day {n:2d} {d["type"]:8s} {pct:3d}% {"✓" if done else "✗"}', flush=True)
        if not done: raise Stuck(f'Day {n} not complete ({pct}%)')
        ev('BO.renderMap && BO.renderMap()'); W(150)
        mod = modal_text()
        if 'UNLOCKED' in mod.upper(): ev('BO.closeModal && BO.closeModal()'); W(100)
    W(2000)
    # Grades reached the hub
    page.click('#home'); page.click('#btnOut'); page.wait_for_url('**/index.html*')
    sign_in(page, 'teacher', 'Kevin Kilker', 'k@example.org'); page.click('[data-open]'); page.click('[data-tab=progress]')
    page.wait_for_selector('#tProgress table')
    cells = page.locator('#tProgress tbody tr').first.locator('.pill').all_text_contents()
    print('teacher gradebook cells:', len(cells), cells[:12], '...')
    br.close()
    return cells

try:
    cells = run()
    ok = len(report) == len(ONLY) and all(r[3] for r in report)
except Stuck as e:
    print('STUCK:', e); ok = False
finally:
    srv.terminate()
bad = [e for e in errors if 'favicon' not in e]
print('ERRORS:', bad[:10] if bad else 'none')
print('RESULT:', 'PASS' if ok and not bad else 'FAIL', f'{sum(1 for r in report if r[3])}/{len(ONLY)} days complete')
sys.exit(0 if ok and not bad else 1)
