# 참가자 쪽 지연 테스트: 한쪽 100ms (왕복 200ms) + 흔들림 상황에서
# 1) 참가자가 키를 누르면 자기 화면에서 바로 움직이는지  2) 움직임이 뒤로 튀거나 크게 끊기지 않는지
from playwright.sync_api import sync_playwright
import pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
fake = (root / 'test' / 'fakepeer.js').read_text()
fails = []
def check(name, ok):
    print(('✅ ' if ok else '❌ ') + name)
    if not ok: fails.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1100, 'height': 700}, locale='ko-KR')
    ctx.route('**/peerjs.min.js*', lambda r: r.fulfill(body=fake, content_type='application/javascript'))
    ctx.route('http://game.test/**', lambda r: r.fulfill(path=str(root / r.request.url.split('game.test/')[1].split('?')[0])))
    # 가짜 연결 테스트에서는 진짜 방 목록 서버·중계 서버를 쓰지 않음 (예전 방식 목록 찾기로 넘어감)
    ctx.route('**/rpc/rope_room_*', lambda r: r.abort())
    ctx.route('**/functions/v1/rope-ice', lambda r: r.abort())
    errs = []
    host = ctx.new_page(); guest = ctx.new_page()
    for pg in (host, guest):
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script('window.__fakeLag = 100')
        pg.goto('http://game.test/index.html'); pg.wait_for_timeout(500)
    host.click('#host'); host.wait_for_selector('#codeBig:not(:empty)')
    code = host.text_content('#codeBig').strip()
    guest.fill('#code', code); guest.click('#join'); guest.wait_for_timeout(1500)
    host.evaluate('__game.startLevel(1)'); guest.wait_for_timeout(2000)
    check('참가자 화면에 게임', guest.evaluate('__game.screen') == 'game')
    # 기록: 매 화면마다 참가자 화면의 2P x (그려지는 위치 = 보정 포함)
    guest.evaluate("""() => { window.__xs = []; const R = __game.R, d = R.draw.bind(R);
      R.draw = (s, o) => { const p = s.players[1]; window.__xs.push([performance.now(), p.x]); return d(s, o); }; }""")
    guest.wait_for_timeout(300)
    t0 = guest.evaluate('performance.now()')
    guest.keyboard.down('ArrowRight'); guest.wait_for_timeout(900); guest.keyboard.up('ArrowRight'); guest.wait_for_timeout(700)
    xs = guest.evaluate('window.__xs')
    base = [x for t, x in xs if t < t0][-1]
    moved = next((t for t, x in xs if t >= t0 and x > base + 2), None)
    delay = (moved - t0) if moved else 9999
    check(f'키를 누르고 내 화면에서 움직이기까지 {delay:.0f}ms (왕복 200ms 상황, 100ms 미만이면 통과)', delay < 100)
    run = [(t, x) for t, x in xs if t >= t0]
    back = max([run[i][1] - run[i + 1][1] for i in range(len(run) - 1)] + [0])
    jump = max([run[i + 1][1] - run[i][1] for i in range(len(run) - 1)] + [0])
    print(f'   프레임 수 {len(run)} · 가장 크게 뒤로 간 거리 {back:.1f}px · 한 프레임에 가장 크게 나간 거리 {jump:.1f}px')
    check('뒤로 튀지 않음 (4px 미만)', back < 4)
    check('크게 끊기지 않음 (한 프레임 12px 미만)', jump < 12)
    guest.wait_for_timeout(1500)
    hx = host.evaluate('__game.s.players[1].x'); gx = guest.evaluate('__game.s.players[1].x')
    check(f'멈춘 뒤 방장과 위치가 같음 (방장 {hx:.0f} / 참가자 {gx:.0f})', abs(hx - gx) < 6)
    print('페이지 오류:', errs or '없음')
    b.close()
print('실패:', fails or '없음'); sys.exit(1 if fails else 0)
