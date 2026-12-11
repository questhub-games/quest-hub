# Mission Intro to Technology inside Quest Hub (demo mode): bridge, names, saves, grades, boss, briefing, Data Lab.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(__file__), '..', 'public')
BANK = '/home/claude/private/mission-intro-tech.bank.json'   # private, never in the repo
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8767', '-d', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
B = 'http://localhost:8767/'; errors, passed = [], []
def ok(c, m):
    if not c: raise AssertionError(m)
    passed.append(m)
def sign_in(page, role, name, email):
    page.goto(B + 'index.html'); page.fill('#mName', name); page.fill('#mEmail', email)
    page.click(f'[data-role={role}][data-p=google]'); page.wait_for_url('**/' + role + '.html*')
bank = open(BANK).read()
try:
  with sync_playwright() as p:
    br = p.chromium.launch(); page = br.new_page(viewport={'width': 1366, 'height': 860})
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.add_init_script('window.__autoConfirm = true;')
    page.goto(B + 'index.html'); page.evaluate('localStorage.clear()')
    page.evaluate('b => localStorage.setItem("qh_bank_mission-intro-tech", b)', bank)
    sign_in(page, 'teacher', 'Kevin Kilker', 'k@example.org'); page.click('#pSave')
    page.fill('#nName', 'Tech 7'); page.click('#nCreate'); page.wait_for_selector('#vClass:not(.hide)')
    code = page.text_content('#cCode').strip()
    card = page.locator('[data-game=mission-intro-tech]'); card.locator('.gAssign').check(); card.locator('.gRetake').fill('LAUNCH9'); card.locator('.gSave').click(); page.wait_for_timeout(300)
    page.click('#btnOut'); page.wait_for_url('**/index.html*')
    sign_in(page, 'student', 'Ava Stone', 'ava@example.org')
    page.fill('#jCode', code); page.click('#jGo'); page.wait_for_selector('text=Mission Intro to Technology')
    page.click('a.btn:has-text("Play")'); page.wait_for_url('**/play.html*')
    fr = None
    for _ in range(50):
        fr = next((f for f in page.frames if '/games/mission-intro-tech/' in f.url), None)
        if fr and fr.evaluate('document.readyState') == 'complete': break
        page.wait_for_timeout(200)
    fr.wait_for_function('() => /ava@example.org/.test((document.getElementById("who")||{}).textContent||"")', timeout=15000)
    ok(True, 'game boots in the hub and shows the student email')
    ok(fr.evaluate('JSON.stringify(DAYS).includes("{town")') is False, 'no unfilled {town} tokens')
    ok(fr.evaluate('JSON.stringify(DAYS).includes("Cal-Wheat Wildcats #9")'), 'default town filled into content')
    ok(fr.evaluate('JSON.stringify(DAYS).includes("@calwheat_newz_247")'), 'town tag filled into usernames')
    page.screenshot(path='/tmp/mi_title.png')
    # bridge calls
    r = fr.evaluate('QHB.call("saveProgress", [JSON.stringify({v:1,days:{"1":{typing:{wpm:20,acc:95}},"2":{}},typing:[],boss:{},settings:{}})])')
    r = fr.evaluate('QHB.call("reportDay", [1, 84])')
    code1 = json.loads(bank)['briefCodes']['1'].lower()
    r = fr.evaluate('c => QHB.call("checkBriefing", [1, c])', code1); ok(r['ok'], 'briefing exit code accepted (server bank)')
    r = fr.evaluate('QHB.call("checkBriefing", [1, "WRONG"])'); ok(not r['ok'], 'wrong exit code refused')
    s1 = fr.evaluate('QHB.call("startBoss", [6, ""])'); ok(len(s1['questions']) == 30 and s1['cap'] == 100, 'boss starts with 30 questions')
    ok(all(set(q.keys()) == {'q', 'opts'} for q in s1['questions']), 'questions carry no answer key')
    r = fr.evaluate('a => QHB.call("submitBoss", [6, a, Array(30).fill(0)])', s1['attemptId']); first = r['score']
    ok(r['attempts'] == 1, 'boss graded on the server: %d%%' % first)
    r = fr.evaluate('QHB.call("startBoss", [6, ""])'); ok(r.get('needCode'), 'retake needs the code')
    r = fr.evaluate('QHB.call("startBoss", [6, "nope"])'); ok('not right' in r.get('error', ''), 'wrong retake code refused')
    s2 = fr.evaluate('QHB.call("startBoss", [6, "launch9"])'); ok(s2['cap'] == 90, 'retake capped at 90')
    # answer all right using the bank (test only)
    b = json.loads(bank)['bank']['6']; allq = b['review'] + b['gates'] + b['extra']
    ans = [next(q[1][q[2]] for q in allq if q[0] == x['q']) for x in s2['questions']]
    idx = [x['opts'].index(a) for x, a in zip(s2['questions'], ans)]
    r = fr.evaluate('([a, i]) => QHB.call("submitBoss", [6, a, i])', [s2['attemptId'], idx])
    ok(r['raw'] == 100 and r['score'] == 90 and r['final'] == 90, 'perfect retake recorded as 90')
    r = fr.evaluate('QHB.call("startBoss", [6, "LAUNCH9"])'); ok('used your one retake' in r.get('error', ''), 'only one retake')
    # Data Lab day 10
    r = fr.evaluate('QHB.call("openSheet", [10])'); fr.wait_for_selector('#minisheet')
    def cell(k, v): fr.fill(f'[data-cell="{k}"]', v)
    for i, a in enumerate(['gaming', 'video calls', 'short videos', 'music']): cell(f'A{i+2}', a)
    for r_ in [2, 3, 4, 5]:
        for j, c in enumerate('BCDEF'): cell(f'{c}{r_}', str(10 * r_ + j))
        cell(f'G{r_}', f'=SUM(B{r_}:F{r_})'); cell(f'H{r_}', 'happy')
    cell('G7', '=SUM(G2:G5)'); cell('B9', 'No phone after 9 p.m. on school nights for two weeks')
    ok(fr.input_value('[data-cell="G2"]') in ('=SUM(B2:F2)', '110'), 'formula cell works')
    fr.click('#msClose'); page.wait_for_timeout(300)
    r = fr.evaluate('QHB.call("checkSheet", [10])'); ok(r['score'] == 100, 'Data Lab graded 100: ' + '; '.join(r['feedback']))
    page.wait_for_timeout(1200)
    # reload: progress + lab persist
    page.reload()
    fr = None
    for _ in range(50):
        fr = next((f for f in page.frames if '/games/mission-intro-tech/' in f.url), None)
        if fr: break
        page.wait_for_timeout(200)
    fr.wait_for_function('() => /ava@example.org/.test((document.getElementById("who")||{}).textContent||"")', timeout=15000)
    r = fr.evaluate('QHB.call("checkSheet", [10])'); ok(r['score'] == 100, 'Data Lab work saved across reload')
    ok(fr.evaluate('QHB.call("loadProgress", [])') and 'wpm' in fr.evaluate('QHB.call("loadProgress", [])'), 'game save reloads')
    page.click('#home'); page.click('#btnOut'); page.wait_for_url('**/index.html*')
    # teacher sees grades; change town
    sign_in(page, 'teacher', 'Kevin Kilker', 'k@example.org'); page.click('[data-open]'); page.click('[data-tab=progress]')
    page.wait_for_selector('#tProgress table'); row = page.locator('#tProgress tbody tr').first.text_content()
    ok('Ava Stone' in row and '100' in row and '90' in row, 'teacher sees day 1 = 100 and boss = 90')
    page.click('[data-tab=settings]'); page.select_option('#sTitle', 'Ms.'); page.fill('#sLast', 'Rivera'); page.fill('#sTown', 'Maple Falls'); page.click('#sSave'); page.wait_for_timeout(300)
    page.click('[data-tab=games]'); page.locator('[data-game=mission-intro-tech] a:has-text("Preview")').click(); page.wait_for_url('**/play.html*')
    fr = None
    for _ in range(50):
        fr = next((f for f in page.frames if '/games/mission-intro-tech/' in f.url), None)
        if fr: break
        page.wait_for_timeout(200)
    fr.wait_for_function('() => /k@example.org/.test((document.getElementById("who")||{}).textContent||"")', timeout=15000)
    ok(fr.evaluate('JSON.stringify(DAYS).includes("Maple Falls Wildcats #9")') and fr.evaluate('JSON.stringify(DAYS).includes("@maplefalls_newz_247")'), 'teacher town change reaches the game')
    page.screenshot(path='/tmp/mi_preview.png')
    br.close()
finally:
  srv.terminate()
bad = [e for e in errors if 'favicon' not in e]
print('\n'.join('PASS ' + m for m in passed)); print('ERRORS:', bad if bad else 'none'); sys.exit(1 if bad else 0)
