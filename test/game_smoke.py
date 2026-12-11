# Hub check for a ported Apps Script game (demo mode):
#   python3 test/game_smoke.py <gameId>
# Teacher makes a class (custom names) and assigns the game; a student joins and opens it.
# Checks: names filled in, no unfilled tokens or local names, no page errors, the game's own server
# calls (through the Apps Script stand-in) save and reload progress, and a day grade reaches the teacher.
import subprocess, sys, time, os, json, re
from playwright.sync_api import sync_playwright
GID = sys.argv[1]
ROOT = os.path.join(os.path.dirname(__file__), '..', 'public')
# Per game: a JS snippet (run in the game frame) that saves a state + a day grade through QHServer,
# and one that reads the state back. Both return something we can check.
CASES = {
  'alpha-quest-arcade': dict(
    save="async () => { const r = await QHServer.getStudent(); const S = r.state || {v:1, progress:{}}; S.progress = S.progress || {}; S.progress[1] = {best: 85, passed: true, attempts: 1}; S._smoke = 'kept'; await QHServer.saveState(JSON.stringify(S)); await QHServer.saveCheckpoint({day: 1, pct: 85, passed: true}); return r.email; }",
    load="async () => { const r = await QHServer.getStudent(); return r.state && r.state._smoke; }", day=1),
  'main-street-hired': dict(
    save="async () => { const r = await QHServer.getStudent(); const S = r.state || {v:1, progress:{}}; S.progress = S.progress || {}; S.progress[1] = {best: 85, passed: true}; S._smoke = 'kept'; await QHServer.saveState(JSON.stringify(S)); await QHServer.saveCheckpoint({day: 1, pct: 85, passed: true, title: 'Day 1'}); return r.email; }",
    load="async () => { const r = await QHServer.getStudent(); return r.state && r.state._smoke; }", day=1),
  'ledger-quest': dict(
    save="async () => { const r = await QHServer.getStudent(); await QHServer.saveState(JSON.stringify(Object.assign({}, r.state || {}, {_smoke: 'kept'}))); await QHServer.saveCheckpoint({day: 1, score: 85, passed: true, title: 'Day 1'}); return r.email; }",
    load="async () => { const r = await QHServer.getStudent(); return r.state && r.state._smoke; }", day=1),
  'market-conquest': dict(
    save="async () => { const r = await QHServer.boot(); await QHServer.saveGame(JSON.stringify({proto: 'smoke', _smoke: 'kept', grades: {1: {pct: 100, raw: 85}}})); return r.email; }",
    load="async () => { const r = await QHServer.boot(); const g = r.save ? JSON.parse(r.save) : {}; return g._smoke; }", day=1),
}
C = CASES[GID]
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8772', '-d', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
B = 'http://localhost:8772/'; errors, passed = [], []
LOCAL = re.compile(r'Wheatland|Calamus|Cal-Wheat High|Kirkwood|DeWitt|kkilker|(?<![A-Za-z])Kilker')
def ok(c, m):
    if not c: raise AssertionError(m)
    passed.append(m)
def sign_in(page, role, name, email):
    page.goto(B + 'index.html'); page.fill('#mName', name); page.fill('#mEmail', email)
    page.click(f'[data-role={role}][data-p=google]'); page.wait_for_url('**/' + role + '.html*')
def game_frame(page):
    for _ in range(100):
        fr = next((f for f in page.frames if f != page.main_frame and f.url.startswith(('blob:', 'about:', B + 'games/', B + 'play'))), None)
        if fr:
            try:
                if fr.evaluate('typeof QHServer !== "undefined" && document.readyState === "complete"'): return fr
            except Exception: pass
        page.wait_for_timeout(200)
    raise AssertionError('game frame never loaded')
try:
  with sync_playwright() as p:
    br = p.chromium.launch(); page = br.new_page(viewport={'width': 1366, 'height': 860})
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)[:300]))
    page.on('console', lambda m: errors.append(m.text[:300]) if m.type == 'error' else None)
    page.add_init_script('window.__autoConfirm = true;')
    page.goto(B + 'index.html'); page.evaluate('localStorage.clear()')
    sign_in(page, 'teacher', 'Dana Rivera', 'rivera@example.org')
    page.select_option('#pTitle', 'Ms.'); page.fill('#pLast', 'Rivera'); page.fill('#pTown', 'Maple Falls'); page.fill('#pSchool', 'Maple Falls High'); page.fill('#pState', 'Ohio'); page.click('#pSave')
    page.fill('#nName', 'Period 2'); page.click('#nCreate'); page.wait_for_selector('#vClass:not(.hide)')
    code = page.text_content('#cCode').strip()
    card = page.locator(f'[data-game={GID}]'); card.locator('.gAssign').check(); card.locator('.gSave').click(); page.wait_for_timeout(300)
    page.click('#btnOut'); page.wait_for_url('**/index.html*')
    sign_in(page, 'student', 'Ava Stone', 'ava@example.org')
    page.fill('#jCode', code); page.click('#jGo'); page.wait_for_selector('a.btn:has-text("Play")')
    page.click('a.btn:has-text("Play")'); page.wait_for_url('**/play.html*')
    fr = game_frame(page); page.wait_for_timeout(6000)
    html = fr.evaluate('document.documentElement.outerHTML')
    ok('[[QH:' not in html, 'no unfilled name tokens')
    hits = sorted(set(LOCAL.findall(html))); ok(not hits, 'no local names in the game: ' + str(hits))
    ok('Maple Falls' in html or 'Ms. Rivera' in html or 'Maple Falls High' in html or GID == 'ledger-quest', "teacher's names are in the game")
    email = fr.evaluate(C['save']); ok(email == 'ava@example.org', 'game sees the student: ' + str(email))
    page.wait_for_timeout(800)
    page.screenshot(path=f'/tmp/smoke_{GID}.png')
    page.reload(); fr = game_frame(page); page.wait_for_timeout(1500)
    ok(fr.evaluate(C['load']) == 'kept', 'saved progress reloads')
    page.click('#home'); page.click('#btnOut'); page.wait_for_url('**/index.html*')
    sign_in(page, 'teacher', 'Dana Rivera', 'rivera@example.org'); page.click('[data-open]'); page.click('[data-tab=progress]')
    page.wait_for_selector('#tProgress table')
    row = page.locator('#tProgress tbody tr').first.text_content()
    ok('Ava Stone' in row and '100' in row, 'teacher sees the day grade')
    br.close()
finally:
  srv.terminate()
bad = [e for e in errors if 'favicon' not in e and 'speechSynthesis' not in e]
print('\n'.join('PASS ' + m for m in passed)); print('ERRORS:', bad[:8] if bad else 'none')
sys.exit(1 if bad or len(passed) < 6 else 0)
