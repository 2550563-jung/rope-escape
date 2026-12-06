# 브라우저 스모크 테스트: python3 test/smoke.py
import sys, pathlib
from playwright.sync_api import sync_playwright
URL = (pathlib.Path(__file__).resolve().parent.parent / 'index.html').as_uri()
errs = []
def watch(pg):
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and '.map' not in m.text and errs.append(m.text))

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1100, 'height': 760}, locale='ko-KR'); watch(pg)
    pg.goto(URL); pg.wait_for_timeout(300)
    pg.screenshot(path='/tmp/shot_menu.png')
    for theme, lv in [('pixel', 3), ('flat', 5), ('dungeon', 6)]:
        pg.click(f'[data-theme={theme}]')
        pg.click('[data-mode=local]'); pg.wait_for_timeout(200)
        if theme == 'pixel': pg.screenshot(path='/tmp/shot_select.png', full_page=True)
        pg.click('[data-lv="0"]'); pg.wait_for_timeout(100)
        pg.evaluate(f'__game.startLevel({lv})'); pg.wait_for_timeout(200)
        pg.keyboard.down('KeyD'); pg.keyboard.down('ArrowRight'); pg.wait_for_timeout(700)
        pg.keyboard.down('KeyW'); pg.wait_for_timeout(300); pg.keyboard.up('KeyW')
        pg.keyboard.up('KeyD'); pg.keyboard.up('ArrowRight'); pg.wait_for_timeout(400)
        pg.screenshot(path=f'/tmp/shot_{theme}.png')
        pg.keyboard.press('Escape'); pg.click('[data-a=select]'); pg.click('#selBack'); pg.wait_for_timeout(100)
    # 결과 화면: 열쇠를 가진 채 문 앞으로 순간이동
    pg.click('[data-mode=solo]'); pg.click('[data-lv="0"]'); pg.wait_for_timeout(200)
    pg.evaluate('() => { const s = __game.s; s.hasKey = true; const p = s.players[0]; p.x = s.door.x*32+5; p.y = s.door.y*32+4; }')
    pg.wait_for_timeout(1800)
    pg.screenshot(path='/tmp/shot_result.png')
    ok = pg.locator('.res').count()
    pg.click('[data-a=next]'); pg.wait_for_timeout(200)
    title = pg.text_content('#gTitle')
    pg.keyboard.press('Escape'); pg.click('[data-a=select]'); pg.wait_for_timeout(100)
    unlocked = pg.locator('.lv:not([disabled])').count()
    # 휴대폰 가로/세로
    for name, vp in [('land', {'width': 844, 'height': 390}), ('port', {'width': 390, 'height': 844})]:
        m = b.new_context(viewport=vp, has_touch=True, is_mobile=True, locale='ko-KR').new_page(); watch(m)
        m.goto(URL); m.click('[data-mode=solo]'); m.click('[data-lv="0"]'); m.wait_for_timeout(300)
        m.evaluate("() => document.querySelector('[data-k=right]').dispatchEvent(new PointerEvent('pointerdown', {bubbles:true, pointerId: 5}))")
        m.wait_for_timeout(600)
        x = m.evaluate('__game.s.players[0].x')
        m.evaluate("() => document.querySelector('[data-k=right]').dispatchEvent(new PointerEvent('pointerup', {bubbles:true, pointerId: 5}))")
        m.screenshot(path=f'/tmp/shot_mobile_{name}.png')
        cvr = m.evaluate('document.getElementById("cv").getBoundingClientRect().toJSON()')
        print(name, '터치로 이동한 x =', round(x), '캔버스', round(cvr['width']), 'x', round(cvr['height']))
    print('결과 화면', ok, '| 다음 방 제목', title, '| 열린 방 수', unlocked)
    b.close()
print('오류:', errs if errs else '없음')
sys.exit(1 if errs else 0)
