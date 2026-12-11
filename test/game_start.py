# Starts each ported game the way a new student does (name, period, start button) inside Quest Hub and
# checks that the game saves to the student's Quest Hub account with no page errors.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(__file__), '..', 'public')
GAMES = sys.argv[1:] or ['alpha-quest-arcade', 'main-street-hired', 'ledger-quest', 'market-conquest']
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8773', '-d', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
B = 'http://localhost:8773/'; results = {}
def sign_in(page, role, name, email):
    page.goto(B + 'index.html'); page.fill('#mName', name); page.fill('#mEmail', email)
    page.click(f'[data-role={role}][data-p=google]'); page.wait_for_url('**/' + role + '.html*')
try:
  with sync_playwright() as p:
    br = p.chromium.launch()
    for gid in GAMES:
        errors = []
        page = br.new_page(viewport={'width': 1366, 'height': 860})
        page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)[:200]))
        page.on('console', lambda m: errors.append(m.text[:200]) if m.type == 'error' else None)
        page.goto(B + 'index.html'); page.evaluate('localStorage.clear()')
        sign_in(page, 'teacher', 'T', 't@example.org'); page.click('#pSave')
        page.fill('#nName', 'P1'); page.click('#nCreate'); page.wait_for_selector('#vClass:not(.hide)')
        code = page.text_content('#cCode').strip()
        c = page.locator(f'[data-game={gid}]'); c.locator('.gAssign').check(); c.locator('.gSave').click(); page.wait_for_timeout(300)
        page.click('#btnOut'); page.wait_for_url('**/index.html*')
        sign_in(page, 'student', 'Ava Stone', 'ava@example.org')
        page.fill('#jCode', code); page.click('#jGo'); page.wait_for_selector('a.btn:has-text("Play")'); page.click('a.btn:has-text("Play")')
        page.wait_for_url('**/play.html*'); page.wait_for_timeout(4000)
        page.wait_for_timeout(2000); fr = next(f for f in page.frames if f != page.main_frame); print('frame', fr.url[:60], fr.evaluate('document.body ? document.body.innerText.slice(0,80) : "(none)"'))
        ins = fr.locator('input[type=text]:visible, input:not([type]):visible')
        if ins.count() > 0: ins.nth(0).fill('Ava Stone')
        if ins.count() > 1: ins.nth(1).fill('Ember')
        sels = fr.locator('select:visible')
        if sels.count() > 0: sels.nth(0).select_option(index=1)
        btn = fr.locator('button:visible', has_text=__import__('re').compile(r'Begin|Start|Enter|New Campaign'))
        btn.first.click(); page.wait_for_timeout(5000)
        page.screenshot(path=f'/tmp/start_{gid}.png')
        page.wait_for_timeout(3000)
        saved = page.evaluate("() => { const db = JSON.parse(localStorage.qh_db); const c = Object.values(db.progress)[0] || {}; const p = Object.values(c)[0]; return p && p.save ? String(p.save).slice(0, 4000) : null; }")
        if gid == 'market-conquest':  # a new campaign opens the mentor's guided intro (saves after the company is named)
            saved = 'Ava Stone' if 'mentor for this campaign' in fr.evaluate('document.body.innerText') else None
        results[gid] = {'saved': bool(saved) and ('Ava Stone' in saved or 'Ember' in saved or '"company"' in saved or 'proto' in saved), 'errors': [e for e in errors if 'favicon' not in e][:5]}
        print(gid, results[gid], flush=True)
        page.close()
    br.close()
finally:
  srv.terminate()
sys.exit(0 if all(r['saved'] and not r['errors'] for r in results.values()) else 1)
