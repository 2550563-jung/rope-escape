# 계정 동기화 테스트 (가짜 서버): python3 test/account.py
import pathlib, json, secrets
from playwright.sync_api import sync_playwright
DB = {}
def sb(route):
    r = route.request; url = r.url
    if '/rpc/' not in url: return route.fulfill(status=200, content_type='application/json', body='[]')
    fn = url.split('/rpc/')[1]; b = json.loads(r.post_data or '{}'); out = {'ok': False, 'err': 'token'}
    if fn == 'rope_signup':
        if b['p_id'] in DB: out = {'ok': False, 'err': 'taken'}
        else: t = secrets.token_hex(24); DB[b['p_id']] = {'pw': b['p_pass'], 'token': t, 'data': {}}; out = {'ok': True, 'token': t, 'data': {}}
    elif fn == 'rope_login':
        a = DB.get(b['p_id']); out = {'ok': True, 'token': a['token'], 'data': a['data']} if a and a['pw'] == b['p_pass'] else {'ok': False, 'err': 'wrong'}
    elif fn == 'rope_save':
        for a in DB.values():
            if a['token'] == b['p_token']: a['data'] = b['p_data']; out = {'ok': True}
    elif fn == 'rope_load':
        for k, a in DB.items():
            if a['token'] == b['p_token']: out = {'ok': True, 'id': k, 'data': a['data']}
    route.fulfill(status=200, content_type='application/json', body=json.dumps(out))
errs = []
URL = pathlib.Path('/home/claude/rope-escape/index.html').as_uri()
with sync_playwright() as p:
    b = p.chromium.launch()
    A = b.new_context(locale='ko-KR').new_page(); B = b.new_context(locale='ko-KR').new_page()
    for pg in (A, B):
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('https://nkeeayhodmauifevmaga.supabase.co/**', sb); pg.goto(URL)
    # A: 방 하나 깨기
    A.click('[data-mode=solo]'); A.click('[data-lv="0"]'); A.wait_for_timeout(300)
    A.evaluate("() => { const s = __game.s; s.time = 100; s.hasKey = true; const p = s.players[0]; p.x = s.door.x*32+5; p.y = s.door.y*32+4; }"); A.wait_for_timeout(2000)
    A.click('[data-a=select]'); A.click('#selBack')
    A.click('#acctBtn'); A.fill('#acId', 'jungwoo'); A.fill('#acPw', '1234'); A.click('#acUp'); A.wait_for_timeout(1500)
    print('A 가입 후:', A.text_content('#acBody')[:40], '| 서버 기록:', list((DB['jungwoo']['data'].get('progress') or {}).get('solo', {}).keys())[:2])
    # B: 같은 계정 로그인 → 기록 불러오기
    B.click('#acctBtn'); B.fill('#acId', 'jungwoo'); B.fill('#acPw', '1111'); B.click('#acIn'); B.wait_for_timeout(800)
    print('B 틀린 비밀번호:', B.text_content('#acMsg'))
    B.fill('#acPw', '1234'); B.click('#acIn'); B.wait_for_timeout(2500); print('B 로그인 후:', B.text_content('#acBody')[:30], B.text_content('#acMsg'), B.evaluate('localStorage.getItem("jul.progress")')[:60]); B.evaluate("document.getElementById('account').hidden = true")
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
