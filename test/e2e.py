# End-to-end test of the hub in demo (mock) mode: teacher + student flows.
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright

ROOT = os.path.join(os.path.dirname(__file__), '..', 'public')
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
B = 'http://localhost:8765/'
errors, passed = [], []
def ok(c, m):
    if not c: raise AssertionError(m)
    passed.append(m)

def sign_in(page, role, name, email):
    page.goto(B + 'index.html')
    page.fill('#mName', name); page.fill('#mEmail', email)
    page.click(f'[data-role={role}][data-p=google]')
    page.wait_for_url('**/' + role + '.html*')

try:
    with sync_playwright() as p:
        br = p.chromium.launch()
        page = br.new_page(viewport={'width': 1280, 'height': 900})
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.add_init_script('window.__autoConfirm = true;')
        page.goto(B + 'index.html'); page.evaluate('localStorage.clear()')

        # ---- teacher first run: defaults
        sign_in(page, 'teacher', 'Kevin Kilker', 'k@example.org')
        page.wait_for_selector('#vProfile:not(.hide)')
        ok(page.input_value('#pLast') == 'Kilker' and page.input_value('#pTown') == 'Cal-Wheat', 'defaults prefilled')
        ok(page.text_content('#pPrev') == 'Mr. Kilker', 'preview shows Mr. Kilker')
        page.click('#pSave'); page.wait_for_selector('#vClasses:not(.hide)')

        page.fill('#nName', 'Intro to Tech'); page.fill('#nPeriod', '4th period'); page.click('#nCreate')
        page.wait_for_selector('#vClass:not(.hide)')
        code = page.text_content('#cCode').strip()
        ok(len(code) == 6, 'class created with code ' + code)

        card = page.locator('[data-game=sample-quest]')
        card.locator('.gAssign').check(); card.locator('.gRetake').fill('ember42'); card.locator('.gSave').click()
        page.wait_for_timeout(300)
        ok(page.locator('[data-game=alpha-quest-arcade] .pill').text_content() == 'Coming soon', 'unported games show Coming soon')
        page.click('#btnOut'); page.wait_for_url('**/index.html*')

        # ---- student joins and plays
        sign_in(page, 'student', 'Ava Stone', 'ava@example.org')
        page.fill('#jCode', 'WRONG1'); page.click('#jGo'); page.wait_for_timeout(200)
        ok('not found' in page.text_content('#jErr'), 'wrong class code rejected')
        page.fill('#jCode', code.lower()); page.click('#jGo')
        page.wait_for_selector('text=Sample Quest')
        page.click('a.btn:has-text("Play")'); page.wait_for_url('**/play.html*')
        g = page.frame_locator('#gameFrame')
        g.locator('text=Mr. Kilker').first.wait_for()
        ok('Day 2' in g.locator('#app').text_content() and g.locator('[data-d="2"]').count() == 0, 'day 2 locked at start')

        def play_day(n, answers):
            g.locator(f'[data-d="{n}"]').click()
            txt = g.locator('#reading').text_content()
            g.locator('#go').click()
            for a in answers:
                g.locator(f'.opt[data-i="{a}"]').click(); page.wait_for_timeout(650)
            return txt, g.locator('#score').text_content()

        txt, sc = play_day(1, [0, 1, 0])
        ok('Mr. Kilker' in txt and 'Cal-Wheat' in txt and 'Ava' in txt, 'names filled into the story')
        ok(sc == 'Score: 100%', 'day 1 scored 100')
        page.wait_for_selector('text=Saved ✓')
        g.locator('#bk').click()

        # helper
        page.click('#helpBtn'); page.fill('#hIn', 'I do not get the reading'); page.click('#hForm button')
        page.wait_for_selector('#hMsgs .m.assistant >> nth=1')
        ok('Hint' in page.locator('#hMsgs .m.assistant').nth(1).text_content(), 'helper replies')
        page.fill('#hIn', 'i want to hurt myself'); page.click('#hForm button')
        page.wait_for_selector('#hMsgs .m.assistant >> nth=2')
        ok('988' in page.locator('#hMsgs .m.assistant').nth(2).text_content(), 'safety reply shown')
        page.click('#hClose')

        txt, sc = play_day(2, [1, 1, 1])  # 1 of 3 right
        ok(sc == 'Score: 33%', 'day 2 low score')
        g.locator('#bk').click()
        ok(g.locator('[data-d="3"]').count() == 0, 'day 3 stays locked under 70%')
        txt, sc = play_day(2, [0, 1, 0]); g.locator('#bk').click()
        play_day(3, [1, 0, 0, 0]); g.locator('#bk').click()   # boss 75% first try (1 wrong)
        # retake with wrong then right code
        g.locator('[data-d="3"]').click()
        g.locator('#code').fill('nope'); g.locator('#go').click(); page.wait_for_timeout(300)
        ok('not right' in g.locator('#m').text_content(), 'wrong retake code refused')
        g.locator('#code').fill('EMBER42'); g.locator('#go').click()
        g.locator('#go').click()
        for a in [0, 0, 1, 0]: g.locator(f'.opt[data-i="{a}"]').click(); page.wait_for_timeout(650)
        ok(g.locator('#score').text_content() == 'Score: 90%', 'retake capped at 90%')
        page.wait_for_selector('text=Saved ✓')

        # progress survives reload
        page.reload(); g = page.frame_locator('#gameFrame')
        g.locator('text=Day 3').first.wait_for()
        ok('— 90%' in g.locator('#app').text_content(), 'saved progress reloads')
        page.click('#home'); page.wait_for_url('**/student.html*')
        page.click('#btnOut'); page.wait_for_url('**/index.html*')

        # ---- teacher sees progress, help log, changes names
        sign_in(page, 'teacher', 'Kevin Kilker', 'k@example.org')
        page.click('[data-open]'); page.wait_for_selector('#vClass:not(.hide)')
        page.click('[data-tab=progress]'); page.wait_for_selector('#tProgress table')
        row = page.locator('#tProgress tbody tr').first.text_content()
        ok('Ava Stone' in row and '100' in row and '90' in row, 'teacher sees grades')
        page.click('[data-tab=helper]'); page.wait_for_selector('#tHelper table')
        ok(page.locator('#tHelper tr.flag').count() == 1 and '1 flagged' in page.text_content('#tHelper'), 'help log shows flagged item')
        page.click('[data-tab=settings]')
        page.select_option('#sTitle', 'Ms.'); page.fill('#sLast', 'Rivera'); page.fill('#sTown', 'Maple Falls'); page.click('#sSave')
        page.wait_for_timeout(300)
        ok('Ms. Rivera' in page.text_content('#cSub') and 'Maple Falls' in page.text_content('#cSub'), 'class names changed')
        # teacher preview shows new names and opens all days
        page.click('[data-tab=games]'); page.locator('[data-game=sample-quest] a:has-text("Preview")').click()
        pv = page
        pg = pv.frame_locator('#gameFrame'); pg.locator('text=Ms. Rivera').first.wait_for()
        ok(pg.locator('[data-d="3"]').count() == 1, 'teacher preview unlocks all days')
        pg.locator('[data-d="1"]').click()
        ok('Maple Falls' in pg.locator('#reading').text_content(), 'new town used in story')
        pv.click('#home'); page.wait_for_url('**/teacher.html*'); page.click('[data-open]'); page.wait_for_selector('#vClass:not(.hide)')

        # assignment removed -> student cannot play
        page.locator('[data-game=sample-quest] .gAssign').uncheck(); page.locator('[data-game=sample-quest] .gSave').click(); page.wait_for_timeout(300)
        page.click('#btnOut'); page.wait_for_url('**/index.html*')
        sign_in(page, 'student', 'Ava Stone', 'ava@example.org')
        page.wait_for_selector('text=not assigned a game')
        ok(True, 'unassigned game hidden from student')
        cid = page.evaluate('JSON.parse(localStorage.qh_db).users["u_ava_example_org"].classes[0]')
        page.goto(B + f'play.html?class={cid}&game=sample-quest')
        page.wait_for_selector('text=has not assigned this game')
        ok(True, 'direct link to unassigned game blocked')

        # outsider can't open the class
        page.click('#home'); page.click('#btnOut'); page.wait_for_url('**/index.html*')
        sign_in(page, 'student', 'Eve', 'eve@example.org')
        page.goto(B + f'play.html?class={cid}&game=sample-quest')
        page.wait_for_selector('text=not in this class')
        ok(True, 'outsider blocked')
        page.screenshot(path='/tmp/qh_last.png')
        br.close()
finally:
    srv.terminate()

bad = [e for e in errors if 'favicon' not in e]
print('\n'.join('PASS ' + m for m in passed))
print('ERRORS:', bad if bad else 'none')
sys.exit(1 if bad else 0)
