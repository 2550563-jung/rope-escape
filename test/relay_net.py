# 직접 연결(P2P)을 일부러 막은 상태에서 Supabase 중계로 접속·조작·뒤 탭 동작 확인
from playwright.sync_api import sync_playwright
import subprocess, time, sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8767'], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
BLOCK = """(() => { const R = window.RTCPeerConnection; window.RTCPeerConnection = function (cfg, ...a) { return new R(Object.assign({}, cfg, { iceServers: [], iceTransportPolicy: 'relay' }), ...a); }; window.RTCPeerConnection.prototype = R.prototype; })();"""
fails = []
def check(n, ok):
    print(('✅ ' if ok else '❌ ') + n)
    if not ok: fails.append(n)
try:
    time.sleep(0.8)
    with sync_playwright() as p:
        b = p.chromium.launch()
        A = b.new_context(locale='ko-KR').new_page()
        cb = b.new_context(locale='ko-KR'); cb.add_init_script(BLOCK); B = cb.new_page()
        errs = []
        for pg in (A, B):
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto('http://localhost:8767/index.html'); pg.wait_for_timeout(600)
        A.click('#host'); A.wait_for_selector('#codeBig:not(:empty)', timeout=15000)
        code = A.text_content('#codeBig').strip(); check('방 만들기: ' + code, len(code) == 5)
        B.fill('#code', code); B.click('#join'); t = time.time()
        B.wait_for_function("() => document.body.innerText.includes('중계 서버로')", timeout=15000); check('직접 연결 실패 → 중계로 전환 안내', True)
        A.wait_for_function("() => __game.screen === 'select'", timeout=25000); check(f'중계로 참가 ({time.time()-t:.1f}초)', True)
        A.evaluate('__game.startLevel(1)'); B.wait_for_function("() => __game.screen === 'game'", timeout=10000); B.wait_for_timeout(1500)
        x0 = A.evaluate('__game.s.players[1].x')
        B.keyboard.down('ArrowRight'); B.wait_for_timeout(600); B.keyboard.up('ArrowRight'); B.wait_for_timeout(1500)
        x1 = A.evaluate('__game.s.players[1].x')
        check(f'참가자 조작이 방장에게 반영 ({x0:.0f} → {x1:.0f})', x1 > x0 + 20)
        check('위치 일치', abs(x1 - B.evaluate('__game.s.players[1].x')) < 8)
        ax0 = B.evaluate('__game.s.players[0].x')
        A.keyboard.down('KeyD'); A.wait_for_timeout(600); A.keyboard.up('KeyD'); B.wait_for_timeout(1500)
        check(f'방장 움직임이 참가자에게 보임 ({ax0:.0f} → {B.evaluate("__game.s.players[0].x"):.0f})', B.evaluate('__game.s.players[0].x') > ax0 + 20)
        # 방장 탭을 '숨김' 상태로 만들고 (requestAnimationFrame 멈춤) 계속 도는지
        A.evaluate("""() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); window.requestAnimationFrame = () => 0; }""")
        A.wait_for_timeout(500); t0 = A.evaluate('__game.s.time'); A.wait_for_timeout(2000); t1 = A.evaluate('__game.s.time')
        check(f'숨긴 방장 탭에서도 게임 시간 흐름 ({t0} → {t1})', t1 - t0 > 60)
        x0 = A.evaluate('__game.s.players[1].x')
        B.keyboard.down('ArrowRight'); B.wait_for_timeout(600); B.keyboard.up('ArrowRight'); B.wait_for_timeout(1500)
        x1 = A.evaluate('__game.s.players[1].x'); check(f'숨긴 방장 탭에도 조작 반영 ({x0:.0f} → {x1:.0f}, 죽은 횟수 {A.evaluate("__game.s.deaths")})', abs(x1 - x0) > 20)
        B.click('#gBack') if B.is_visible('#gBack') else None
        print('페이지 오류:', errs or '없음'); check('페이지 오류 없음', not errs)
        b.close()
except Exception as e:
    fails.append(str(e)[:200]); print('❌', str(e)[:300])
finally:
    srv.terminate()
print('실패:', fails or '없음'); sys.exit(1 if fails else 0)
