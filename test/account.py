# 계정 동기화 테스트 (가짜 서버): python3 test/account.py
import pathlib, json, secrets, hashlib
from playwright.sync_api import sync_playwright
DB = {}
USERS = {}; TOKENS = {}; HUB = pathlib.Path(__file__).parent / 'hub-mock.js'
def sb(route):
    r = route.request; url = r.url
    cors = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'}
    def reply(body, status=200): route.fulfill(status=status, content_type='application/json', body=json.dumps(body), headers=cors)
    if r.method == 'OPTIONS': return reply({})
    b = json.loads(r.post_data or '{}'); name = TOKENS.get(r.headers.get('authorization', '')[7:])
    if '/functions/v1/hub-signup' in url:
        if b['username'] in USERS: return reply({'error': 'taken'}, 409)
        USERS[b['username']] = b['password']; return reply({'ok': True})
    if '/auth/v1/token' in url:
        for n, pw in USERS.items():
            if b.get('email') == 'u' + hashlib.sha256(n.lower().encode()).hexdigest()[:40] + '@id.example.com' and pw == b.get('password'):
                t = secrets.token_hex(16); TOKENS[t] = n
                return reply({'access_token': t, 'refresh_token': 'r' + t, 'expires_in': 3600, 'user': {'id': n, 'user_metadata': {'username': n}}})
        return reply({}, 400)
    if '/rpc/' not in url: return reply([])
    fn = url.split('/rpc/')[1]; out = {'ok': False, 'err': 'token'}
    if fn == 'hub_rope_session':
        a = DB.setdefault(name, {'token': secrets.token_hex(24), 'data': {}})
        out = {'ok': True, 'id': name, 'name': name, 'token': a['token'], 'data': a['data']}
    elif fn == 'rope_save':
        for a in DB.values():
            if a['token'] == b['p_token']: a['data'] = b['p_data']; out = {'ok': True}
    elif fn == 'rope_load':
        for k, a in DB.items():
            if a['token'] == b['p_token']: out = {'ok': True, 'id': k, 'data': a['data']}
    route.fulfill(status=200, content_type='application/json', body=json.dumps(out))
errs = []
URL = (pathlib.Path(__file__).resolve().parent.parent / 'index.html').as_uri()
with sync_playwright() as p:
    b = p.chromium.launch()
    A = b.new_context(locale='ko-KR').new_page(); B = b.new_context(locale='ko-KR').new_page()
    for pg in (A, B):
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('https://nkeeayhodmauifevmaga.supabase.co/**', sb); pg.route('https://2550563-jung.github.io/game/hub.js', lambda r: r.fulfill(path=str(HUB), content_type='text/javascript')); pg.goto(URL)
    # A: 방 하나 깨기
    A.click('[data-mode=solo]'); A.click('[data-lv="0"]'); A.wait_for_timeout(300)
    A.evaluate("() => { const s = __game.s; s.time = 100; s.hasKey = true; const p = s.players[0]; p.x = s.door.x*32+5; p.y = s.door.y*32+4; }"); A.wait_for_timeout(2000)
    A.click('[data-a=select]'); A.click('#selBack')
    A.click('#acctBtn'); A.fill('#acId', 'jungwoo'); A.fill('#acPw', '123456'); A.click('#acUp'); A.wait_for_timeout(1500)
    print('A 가입 후:', A.text_content('#acBody')[:40], '| 서버 기록:', list((DB['jungwoo']['data'].get('progress') or {}).get('solo', {}).keys())[:2])
    # B: 같은 계정 로그인 → 기록 불러오기
    B.click('#acctBtn'); B.fill('#acId', 'jungwoo'); B.fill('#acPw', '1111'); B.click('#acIn'); B.wait_for_timeout(800)
    print('B 틀린 비밀번호:', B.text_content('#acMsg'))
    B.fill('#acPw', '123456'); B.click('#acIn'); B.wait_for_timeout(2500); print('B 로그인 후:', B.text_content('#acBody')[:30], B.text_content('#acMsg'), B.evaluate('localStorage.getItem("jul.progress")')[:60]); B.evaluate("document.getElementById('account').hidden = true")
    B.click('[data-mode=solo]'); B.wait_for_timeout(300)
    print('B 1번 방 별:', B.text_content('[data-lv="0"] i'), '| 2번 방 열림:', not B.locator('[data-lv="1"]').is_disabled())
    # B에서 2번 방 깨면 A가 다시 열 때 반영
    B.evaluate('__game.startLevel(1)'); B.wait_for_timeout(300)
    B.evaluate("() => { const s = __game.s; s.time = 100; s.hasKey = true; const p = s.players[0]; p.x = s.door.x*32+5; p.y = s.door.y*32+4; }"); B.wait_for_timeout(2000)
    B.wait_for_timeout(4500)
    A.reload(); A.wait_for_timeout(2500); A.click('[data-mode=solo]'); A.wait_for_timeout(300)
    print('A 새로고침 후 2번 방 별:', A.text_content('[data-lv="1"] i'))
    b.close()
print('오류', errs or '없음')
