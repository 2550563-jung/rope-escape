# 진짜 PeerJS 서버 + 진짜 WebRTC로 두 브라우저 연결 (같은 컴퓨터 안이라 지연은 거의 없음)
# 확인: 비공개 방 참가, 빠른 통로(순서 없는 채널) 열림, 참가자 미리 움직이기, 공개 방 목록·참가
from playwright.sync_api import sync_playwright
import subprocess, time, sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8766'], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
fails = []
def check(n, ok):
    print(('✅ ' if ok else '❌ ') + n)
    if not ok: fails.append(n)
try:
    time.sleep(0.8)
    with sync_playwright() as p:
        b = p.chromium.launch()
        A = b.new_context(locale='ko-KR').new_page(); B = b.new_context(locale='ko-KR').new_page()
        errs = []
        for pg in (A, B):
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto('http://localhost:8766/index.html'); pg.wait_for_timeout(600)
        A.click('#host'); A.wait_for_selector('#codeBig:not(:empty)', timeout=15000)
        code = A.text_content('#codeBig').strip(); check('진짜 서버로 방 만들기: ' + code, len(code) == 5)
        B.fill('#code', code); B.click('#join')
        A.wait_for_function("() => __game.screen === 'select'", timeout=20000); check('진짜 WebRTC로 참가', True)
        A.evaluate('__game.startLevel(1)'); B.wait_for_function("() => __game.screen === 'game'", timeout=10000)
        B.wait_for_timeout(1500)
        na, nb = A.evaluate('__game.net'), B.evaluate('__game.net')
        check(f'빠른 통로 열림 (방장 {na["guests"]} / 참가자 {nb["fast"]})', na['guests'] == ['open'] and nb['fast'] == 'open')
        check('참가자 미리 움직이기 켜짐', nb['pred'])
        x0 = A.evaluate('__game.s.players[1].x')
        B.keyboard.down('ArrowRight'); B.wait_for_timeout(500); B.keyboard.up('ArrowRight'); B.wait_for_timeout(1200)
        check(f'참가자 조작이 방장에게 반영 ({x0:.0f} → {A.evaluate("__game.s.players[1].x"):.0f})', A.evaluate('__game.s.players[1].x') > x0 + 20)
        check('위치 일치', abs(A.evaluate('__game.s.players[1].x') - B.evaluate('__game.s.players[1].x')) < 6)
        # 공개 방
        A.click('#gBack'); A.wait_for_timeout(300)
        for pg in (A, B): pg.evaluate('() => document.querySelector("[data-a=menu]") && document.querySelector("[data-a=menu]").click()')
        A.goto('http://localhost:8766/index.html'); B.goto('http://localhost:8766/index.html'); A.wait_for_timeout(600)
        A.click('#openLobby'); A.wait_for_timeout(300); A.click('#pubHost')
        A.wait_for_function("() => document.body.innerText.includes('공개 방(')", timeout=20000)
        A.wait_for_timeout(1500)
        lst = B.evaluate("() => fetch('https://nkeeayhodmauifevmaga.supabase.co/rest/v1/rpc/rope_room_list', { method: 'POST', headers: { apikey: 'sb_publishable_u7M3MApb_n-h-5gAUe4rTg_fN2kj4yW', 'Content-Type': 'application/json' }, body: '{}' }).then(r => r.json())")
        check('방 목록 서버에 등록됨: ' + str([r['name'] for r in lst]), any(r['peer'].startswith('jul-escape-v2-pub-') for r in lst))
        B.click('#openLobby'); t = time.time()
        B.wait_for_selector('[data-join]', timeout=15000)
        check(f'공개 방 목록에 보임 ({time.time() - t:.1f}초): ' + B.text_content('#rooms')[:40], True)
        B.click('[data-join]:not([disabled])')
        A.wait_for_function("() => __game.screen === 'select'", timeout=20000); check('공개 방 참가', True)
        A.wait_for_timeout(9000)
        lst = B.evaluate("() => fetch('https://nkeeayhodmauifevmaga.supabase.co/rest/v1/rpc/rope_room_list', { method: 'POST', headers: { apikey: 'sb_publishable_u7M3MApb_n-h-5gAUe4rTg_fN2kj4yW', 'Content-Type': 'application/json' }, body: '{}' }).then(r => r.json())")
        check('인원 2명으로 갱신: ' + str([(r['name'], r['n']) for r in lst]), any(r['n'] == 2 for r in lst))
        A.goto('about:blank'); B.wait_for_timeout(1500)
        lst = B.evaluate("() => fetch('https://nkeeayhodmauifevmaga.supabase.co/rest/v1/rpc/rope_room_list', { method: 'POST', headers: { apikey: 'sb_publishable_u7M3MApb_n-h-5gAUe4rTg_fN2kj4yW', 'Content-Type': 'application/json' }, body: '{}' }).then(r => r.json())")
        check('방장이 나가면 목록에서 빠짐: ' + str(lst), not any(r['peer'].startswith('jul-escape-v2-pub-') for r in lst))
        print('페이지 오류:', errs or '없음')
        b.close()
except Exception as e:
    fails.append(str(e)[:200]); print('❌', str(e)[:300])
finally:
    srv.terminate()
print('실패:', fails or '없음'); sys.exit(1 if fails else 0)
