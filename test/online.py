# 온라인 흐름 테스트 (가짜 연결 사용): python3 test/online.py
import sys, pathlib, mimetypes
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
errs, fails = [], []

def serve(route):
    path = route.request.url.split('://game.test/', 1)[1].split('?')[0] or 'index.html'
    if path.endswith('peerjs.min.js'): path = 'test/fakepeer.js'
    f = ROOT / path
    if not f.is_file(): return route.fulfill(status=404, body='')
    route.fulfill(body=f.read_bytes(), content_type=mimetypes.guess_type(str(f))[0] or 'text/plain')

def check(name, cond):
    print(('✅ ' if cond else '❌ ') + name)
    if not cond: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1000, 'height': 700}, locale='ko-KR')
    ctx.route('http://game.test/**', serve)
    # 가짜 연결 테스트에서는 진짜 방 목록 서버·중계 서버를 쓰지 않음 (예전 방식 목록 찾기로 넘어감)
    ctx.route('**/rpc/rope_room_*', lambda r: r.abort())
    ctx.route('**/functions/v1/rope-ice', lambda r: r.abort())
    host, guest = ctx.new_page(), ctx.new_page()
    for pg in (host, guest):
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://game.test/index.html')
    host.click('#host'); host.wait_for_selector('#codeBig:not(:empty)')
    code = host.text_content('#codeBig'); check(f'방 만들기 → 코드 {code}', len(code) == 5)

    guest.fill('#code', 'ZZZZZ'); guest.click('#join'); guest.wait_for_timeout(1500)
    check('틀린 코드 → 안내 문구: ' + guest.text_content('#status'), '찾을 수 없' in guest.text_content('#status'))

    guest.fill('#code', code.lower()); guest.click('#join'); guest.wait_for_timeout(800)
    check('접속 후 방장은 방 고르기 화면', host.evaluate('__game.screen') == 'select')
    check('친구는 대기 화면', guest.evaluate('__game.screen') == 'wait')

    host.click('[data-lv="0"]'); guest.wait_for_timeout(600)
    check('방장이 방을 고르면 친구도 게임 시작', guest.evaluate('__game.screen') == 'game')
    x0 = host.evaluate('__game.s.players[1].x')
    guest.keyboard.down('ArrowRight'); guest.wait_for_timeout(700); guest.keyboard.up('ArrowRight'); guest.wait_for_timeout(300)
    x1 = host.evaluate('__game.s.players[1].x'); gx = guest.evaluate('__game.s.players[1].x')
    check(f'친구 조작이 방장 게임에 반영 (2P x {x0:.0f} → {x1:.0f})', x1 > x0 + 30)
    check(f'친구 화면 위치도 맞음 (방장 {x1:.0f} / 친구 {gx:.0f})', abs(x1 - gx) < 4)

    host.keyboard.down('KeyD'); host.wait_for_timeout(400); host.keyboard.up('KeyD'); host.wait_for_timeout(300)
    check('방장 조작이 친구 화면에 반영', abs(host.evaluate('__game.s.players[0].x') - guest.evaluate('__game.s.players[0].x')) < 4)

    guest.evaluate('__fakeDrop()'); host.wait_for_timeout(400)
    check('갑자기 끊기면 방장에게 알림: ' + (host.text_content('#notice') or ''), host.is_visible('#notice'))
    t0 = host.evaluate('__game.s.time'); host.wait_for_timeout(500)
    check('끊긴 동안 방장 게임 일시정지', host.evaluate('__game.s.time') == t0)
    check('친구는 자동 재접속 시도: ' + (guest.text_content('#notice') or ''), '다시 연결' in (guest.text_content('#notice') or ''))
    guest.wait_for_timeout(3500)
    check('재접속 성공 → 알림 사라짐', not host.is_visible('#notice') and not guest.is_visible('#notice'))
    check('재접속 후 같은 게임 이어서', guest.evaluate('__game.screen') == 'game' and host.evaluate('__game.s.time') > t0)

    host.evaluate('() => { const s = __game.s; s.hasKey = true; s.players.forEach(p => { p.x = s.door.x*32+5; p.y = s.door.y*32+4; }); }')
    guest.wait_for_timeout(2200)
    check('클리어 화면 둘 다 표시', host.locator('.res').count() == 1 and guest.locator('.res').count() == 1)
    host.click('[data-a=next]'); guest.wait_for_timeout(600)
    check('방장이 다음 방 → 친구도 2번 방: ' + guest.text_content('#gTitle'), guest.text_content('#gTitle').startswith('2.'))

    guest.click('#gBack'); guest.click('[data-a=select]'); host.wait_for_timeout(600)
    check('친구가 나가면 방장에게 알림', host.is_visible('#notice'))
    check('친구는 메뉴로', guest.evaluate('__game.screen') == 'menu')
    guest.fill('#code', code); guest.click('#join'); guest.wait_for_timeout(900)
    check('같은 코드로 다시 들어오기', guest.evaluate('__game.screen') == 'game' and not host.is_visible('#notice'))

    extra = []
    for k in range(3):
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto('http://game.test/index.html')
        pg.fill('#code', code); pg.click('#join'); pg.wait_for_timeout(1200); extra.append(pg)
    check('3·4번째 사람은 들어와서 구경 (다음 방부터 참여)', extra[0].evaluate('__game.screen') == 'game' and extra[1].evaluate('__game.screen') == 'game')
    check('5번째 사람은 거절: ' + extra[2].text_content('#status'), '꽉' in extra[2].text_content('#status'))
    check('기존 둘은 그대로', not host.is_visible('#notice') and guest.evaluate('__game.screen') == 'game' and host.evaluate('__game.s.players.length') == 2)
    host.evaluate('__game.startLevel(1)'); guest.wait_for_timeout(900)
    check('다음 방은 4명 협동: 방장 ' + str(host.evaluate('__game.s.players.length')) + '명 / 4P 화면 ' + str(extra[1].evaluate('__game.s && __game.s.players.length')), host.evaluate('__game.s.players.length') == 4 and extra[1].evaluate('__game.s.players.length') == 4)
    x0 = host.evaluate('__game.s.players[3].x')
    extra[1].keyboard.down('ArrowRight'); extra[1].wait_for_timeout(600); extra[1].keyboard.up('ArrowRight'); extra[1].wait_for_timeout(300)
    check('4P 조작이 반영됨', host.evaluate('__game.s.players[3].x') > x0 + 20)
    check('상단에 인원 표시: ' + host.text_content('#gNet'), '4명' in host.text_content('#gNet'))
    # 4명 경쟁
    host.click('#gBack'); host.click('[data-a=select]'); host.wait_for_timeout(300)
    check('4명일 때도 경쟁·파티 버튼', host.is_visible('#raceBtn') and host.is_visible('#partyBtn'))
    host.click('#raceBtn'); extra[1].wait_for_timeout(900)
    check('4명 경쟁: 4P 화면 ' + extra[1].text_content('#gTitle'), extra[1].text_content('#gTitle').startswith('⚔') and '0 : 0 : 0 : 0' in extra[1].text_content('#gTitle') and extra[1].evaluate('__game.s.players.length') == 4)
    host.evaluate("() => { const s = __game.s, p = s.players[2]; p.key = true; p.x = s.door.x*32+5; p.y = s.door.y*32+4; }")
    extra[0].wait_for_selector('.res', timeout=6000); extra[0].wait_for_timeout(200)
    check('3P가 이기면 3P 화면 "나 이번 판 승리" + 0:0:1:0: ' + extra[0].text_content('.res')[:40], '나' in extra[0].text_content('.res h2') and '0 : 0 : 1 : 0' in extra[0].text_content('.res .big'))
    # 4명 파티 (사방 줄다리기)
    host.wait_for_timeout(300); host.click('#gBack'); host.wait_for_timeout(200)
    if host.locator('[data-a=select]').count(): host.click('[data-a=select]')
    host.wait_for_timeout(300)
    host.evaluate("() => { const o = Array.prototype.sort; Array.prototype.sort = function (f) { o.call(this, f); if (this.includes('tug')) { this.splice(this.indexOf('tug'), 1); this.unshift('tug'); Array.prototype.sort = o; } return this; }; }")
    host.click('#partyBtn'); extra[1].wait_for_timeout(900)
    check('4명 파티: 4P 화면 ' + extra[1].text_content('#gTitle'), extra[1].text_content('#gTitle').startswith('🎉') and extra[1].evaluate('__game.s.players.length') == 4 and extra[1].evaluate('__game.s.mini') == 'tug')
    for _ in range(12):
        extra[1].keyboard.down('ArrowUp'); extra[1].wait_for_timeout(60); extra[1].keyboard.up('ArrowUp'); extra[1].wait_for_timeout(60)
    extra[1].wait_for_timeout(300)
    check('4P가 연타하면 매듭이 4P 쪽으로: ' + str(host.evaluate('__game.s.tugv')), host.evaluate('__game.s.tugv[0]') < -20)
    host.evaluate("() => { __game.s.tugv = [0, 69]; }")
    for _ in range(3):
        extra[0].keyboard.down('ArrowUp'); extra[0].wait_for_timeout(60); extra[0].keyboard.up('ArrowUp'); extra[0].wait_for_timeout(60)
    extra[0].wait_for_selector('.res', timeout=6000); extra[0].wait_for_timeout(200)
    check('3P가 이긴 판: 3P 화면 "나 승리" + 0:0:1:0: ' + extra[0].text_content('.res')[:40], '나 승리' in extra[0].text_content('.res h2') and '0 : 0 : 1 : 0' in extra[0].text_content('.res .big'))
    host.wait_for_timeout(3000)
    check('다음 미니게임도 4명: ' + host.text_content('#gTitle'), host.evaluate('__game.s.players.length') == 4 and '2/5' in host.text_content('#gTitle'))
    host.click('#gBack'); host.wait_for_timeout(200)
    if host.locator('[data-a=select]').count(): host.click('[data-a=select]')
    host.wait_for_timeout(300); host.evaluate('__game.startLevel(1)'); host.wait_for_timeout(900)
    extra[1].evaluate('__fakeDrop()'); host.wait_for_timeout(500)
    check('4P가 끊기면 멈춤 + 빼고 계속 버튼', '빼고 계속' in (host.text_content('#notice') or ''))
    extra[1].close(); host.wait_for_timeout(300)
    host.click('#notice button[data-n="0"]'); host.wait_for_timeout(800)
    check('빼고 계속 → 3명으로 다시 시작: ' + str(host.evaluate('__game.s.players.length')), host.evaluate('__game.s.players.length') == 3)
    extra[0].close(); extra[2].close()
    host.wait_for_timeout(1000); host.evaluate('__game.startLevel(1)'); host.wait_for_timeout(500)

    host.click('#gBack'); host.click('[data-a=select]'); host.click('#selBack'); guest.wait_for_timeout(600)
    check('방장이 나가면 친구에게 안내: ' + guest.text_content('#status'), '닫았' in guest.text_content('#status'))
    # ── 공개 방 ──
    h2, g2, g3 = ctx.new_page(), ctx.new_page(), ctx.new_page()
    for pg in (h2, g2, g3):
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto('http://game.test/index.html')
    g2.click('#openLobby'); g2.wait_for_timeout(4500)
    check('공개 방이 없을 때 목록: ' + g2.text_content('#rooms')[:20], '없어요' in g2.text_content('#rooms'))
    h2.click('#openLobby'); h2.click('#nickEdit'); h2.fill('#nick', '테스트방장'); h2.click('#acClose')
    check('닉네임은 계정 창에서 바꾸고 로비에 표시: ' + h2.text_content('#nickShow'), h2.text_content('#nickShow') == '테스트방장')
    h2.click('#pubHost'); h2.wait_for_timeout(500)
    check('공개 방 만들기 → 대기: ' + h2.text_content('#waitText'), '공개 방' in h2.text_content('#waitText'))
    g2.click('#lobbyRefresh'); g2.wait_for_timeout(4500)
    check('목록에 방장 이름 표시: ' + g2.text_content('#rooms')[:30], '테스트방장' in g2.text_content('#rooms'))
    g2.click('[data-join]'); g2.wait_for_timeout(900)
    check('목록에서 참가 → 방장은 방 고르기', h2.evaluate('__game.screen') == 'select' and g2.evaluate('__game.screen') == 'wait')
    g3.click('#openLobby'); g3.wait_for_timeout(4500)
    check('목록에 인원 2/4 표시: ' + g3.text_content('#rooms')[:30], '2/4' in g3.text_content('#rooms'))
    g3.click('#quick'); g3.wait_for_timeout(5500)
    check('빠른 매칭: 빈자리 있는 방에 들어감: ' + g3.text_content('#waitText'), '방장이 방을 고르는' in g3.text_content('#waitText'))
    g3.click('#waitLeave'); h2.wait_for_timeout(800)
    h2.click('[data-lv="0"]'); g2.wait_for_timeout(600)
    g2.evaluate("() => document.getElementById('cv').dispatchEvent(new PointerEvent('pointerdown', {bubbles:true, clientX: 300, clientY: 300}))"); h2.wait_for_timeout(400)
    check('핑이 상대 화면에 표시', h2.evaluate('(__game.R.marks || []).length') >= 1)
    check('상단에 상대 닉네임: ' + h2.text_content('#gNet') + ' / ' + g2.text_content('#gNet'), '·' in g2.text_content('#gNet') and '테스트방장' in g2.text_content('#gNet'))
    # ── 온라인 경쟁 모드 ──
    h2.click('#gBack'); h2.click('[data-a=select]'); h2.wait_for_timeout(300); h2.click('#raceBtn'); g2.wait_for_timeout(800)
    check('경쟁 모드: 친구 화면도 경쟁 판으로: ' + g2.text_content('#gTitle'), g2.text_content('#gTitle').startswith('⚔'))
    h2.evaluate("() => { const s = __game.s, p = s.players[1]; p.key = true; p.x = s.door.x*32+5; p.y = s.door.y*32+4; }")
    g2.wait_for_timeout(1800)
    check('친구가 이기면 친구 화면에 "나 이번 판 승리": ' + (g2.text_content('.res h2') if g2.locator('.res').count() else '-'), g2.locator('.res').count() == 1 and '나' in g2.text_content('.res h2'))
    g2.wait_for_timeout(2800)
    check('다음 판 자동 시작: ' + g2.text_content('#gTitle'), '2판' in g2.text_content('#gTitle'))
    # ── 온라인 파티 모드 ──
    h2.click('#gBack'); h2.wait_for_timeout(200)
    if h2.locator('[data-a=select]').count(): h2.click('[data-a=select]')
    h2.wait_for_timeout(300); h2.click('#partyBtn'); g2.wait_for_timeout(900)
    check('파티 모드: 친구 화면도 미니게임: ' + g2.text_content('#gTitle'), g2.text_content('#gTitle').startswith('🎉') and g2.evaluate('__game.s.mini') == h2.evaluate('__game.s.mini'))
    h2.evaluate("() => { const s = __game.s; if (s.mini !== 'climb') s.left = 1; if (s.mini === 'survive') s.players[0].y = 700; if (s.mini === 'tug') s.tug = 99; if (s.mini === 'coins' || s.mini === 'crown') s.score = [1, 700]; if (s.mini === 'climb') { const p = s.players[1]; p.x = s.door.x*32+5; p.y = s.door.y*32+4; } if (s.mini === 'bomb') s.bomb = 0; }")
    g2.wait_for_selector('.res', timeout=6000); g2.wait_for_timeout(200)
    r = g2.evaluate("() => { const e = document.querySelector('.res'); return e ? [e.querySelector('h2').textContent, e.querySelector('.big').textContent] : null; }")
    check('친구가 이긴 판: 친구 화면 "나 승리" + 점수 0:1: ' + str(r), r is not None and '나 승리' in r[0] and r[1] == '0 : 1')
    b.close()
print('페이지 오류:', errs or '없음')
print('실패:', fails or '없음')
sys.exit(1 if fails or errs else 0)
