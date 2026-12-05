(() => {
  'use strict';
  const VERSION = 4, PREFIX = 'jul-escape-v2-', STEP = 1000 / 60;
  const CONN_OPTS = { reliable: true, serialization: 'json' };
  const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }] };
  const $ = id => document.getElementById(id);
  const { LEVELS, Engine, Renderer, Sfx } = window;
  const store = {
    get(k, d) { try { const v = localStorage.getItem('jul.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('jul.' + k, JSON.stringify(v)); } catch (e) {} },
  };
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = t => (t / 60).toFixed(1) + '초';
  const calcStars = (lv, time, deaths) => 1 + (deaths === 0 ? 1 : 0) + (time <= lv.par * 60 ? 1 : 0);

  const cv = $('cv'), R = new Renderer(cv);
  let theme = store.get('theme', 'pixel'); R.setTheme(theme);
  let progress = store.get('progress', null);
  if (!progress || typeof progress !== 'object') progress = {};
  progress.solo = progress.solo || {}; progress.coop = progress.coop || {};
  let isTouch = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);

  let mode = null, screen = 'menu', index = 0, level = null, s = null, resultShown = false, wonTick = 0, tick = 0, paused = false;
  let colors = store.get('colors', [null, null]); if (!Array.isArray(colors)) colors = [null, null];
  let remoteColor = null;
  const myIdx = () => (mode === 'guest' ? 1 : 0);
  function applyColors() {
    if (mode === 'host') R.setColors([colors[0], remoteColor && remoteColor !== colors[0] ? remoteColor : colors[1]]);
    else if (mode === 'guest') R.setColors([remoteColor, colors[0] && colors[0] !== remoteColor ? colors[0] : colors[1]]);
    else R.setColors([colors[0], colors[1]]);
  }
  const listName = () => (mode === 'solo' ? 'solo' : 'coop');
  const list = () => LEVELS[listName()];

  // ── 화면 전환 ──
  function showScreen(name) {
    screen = name;
    for (const id of ['menu', 'select', 'wait', 'game', 'lobby']) $(id).hidden = id !== name;
    if (name === 'game') requestAnimationFrame(fit);
  }
  function overlay(html) { const o = $('overlay'); o.hidden = !html; o.innerHTML = html || ''; }
  function notice(msg, actions = []) {
    const n = $('notice');
    if (!msg) { n.hidden = true; n.innerHTML = ''; return; }
    n.hidden = false;
    n.innerHTML = `<span>${esc(msg)}</span>` + actions.map((a, i) => `<button data-n="${i}">${esc(a[0])}</button>`).join('');
    n.onclick = e => { const b = e.target.closest('[data-n]'); if (b) actions[+b.dataset.n][1](); };
  }
  const status = (t, bad) => { $('status').textContent = t; $('status').className = bad ? 'bad' : ''; };

  function renderThemes() {
    $('themes').innerHTML = Object.entries(Renderer.themes).map(([k, v]) => `<button data-theme="${k}" class="${k === theme ? 'on' : 'ghost'}">${v.label}</button>`).join('');
    $('soundBtn').textContent = Sfx.on ? '🔊 소리 켜짐' : '🔇 소리 꺼짐';
    $('gMute').textContent = Sfx.on ? '🔊' : '🔇';
  }
  function setTheme(t) { theme = t; R.setTheme(t); store.set('theme', t); renderThemes(); }

  function openSelect() {
    showScreen('select'); overlay(null);
    $('selTitle').textContent = mode === 'solo' ? '혼자 하기' : mode === 'local' ? '둘이서 (한 기기)' : '온라인 — 방 고르기';
    const prog = progress[listName()], box = $('levels');
    let total = 0, html = '', lastTier = null;
    list().forEach((lv, i) => {
      const rec = prog[i], tier = lv.tier || '입문';
      total += rec ? rec.stars : 0;
      if (tier !== lastTier) { html += `<h3 class="tier t-${esc(tier)}">${esc(tier)}</h3>`; lastTier = tier; }
      const unlocked = i === 0 || !!prog[i - 1] || !!rec;
      const st = rec ? rec.stars : 0;
      html += `<button class="lv" data-lv="${i}" ${unlocked ? '' : 'disabled'}><b>${i + 1}</b><i>${unlocked ? '★'.repeat(st) + '☆'.repeat(3 - st) : '🔒'}</i><small>${esc(lv.name)}</small><small class="tm">${rec ? fmt(rec.time) : ''}</small></button>`;
    });
    box.innerHTML = html;
    $('selStars').textContent = `★ ${total} / ${list().length * 3}`;
    const next = list().findIndex((_, i) => !prog[i]);
    const nb = box.querySelector(`[data-lv="${next < 0 ? 0 : next}"]`);
    if (nb) { nb.classList.add('next'); setTimeout(() => nb.scrollIntoView({ block: 'center' }), 0); }
    if (mode === 'host') send({ t: 'sel' });
  }
  function showWait(text, code) {
    showScreen('wait');
    $('waitText').textContent = text;
    $('waitCode').hidden = !code;
    if (code) $('codeBig').textContent = code;
  }

  // ── 레벨 ──
  function startLevel(i) {
    if (!list()[i]) return openSelect();
    index = i; level = list()[i]; s = Engine.load(level); R.setLevel(s);
    resultShown = false; wonTick = 0; paused = false; overlay(null); showScreen('game'); applyColors();
    buildTouch(); showHint(); Sfx.ensure(); Sfx.play('click');
    if (mode === 'host') sendSnap();
  }
  function showHint() {
    const h = $('hint'); h.textContent = level ? level.hint : '';
    h.classList.remove('fade'); void h.offsetWidth; h.classList.add('fade');
  }
  function retry() {
    if (!s || screen !== 'game') return;
    if (mode === 'guest') return send({ t: 'retry' });
    s = Engine.load(level); R.reset(); resultShown = false; wonTick = 0; paused = false; overlay(null); showHint();
    if (mode === 'host') sendSnap();
  }
  function record(st) {
    const ln = listName(), old = progress[ln][index];
    progress[ln][index] = { stars: Math.max(st, old ? old.stars : 0), time: Math.min(s.time, old ? old.time : Infinity), deaths: Math.min(s.deaths, old ? old.deaths : Infinity) };
    store.set('progress', progress);
    return !!old && s.time < old.time;
  }
  function showResult() {
    resultShown = true;
    const st = calcStars(level, s.time, s.deaths), best = record(st), next = index + 1 < list().length;
    const goals = [['탈출', true], ['한 번도 안 죽기', s.deaths === 0], [`${level.par}초 안에`, s.time <= level.par * 60]];
    const ctrl = mode === 'guest' ? '<p class="mut">방장이 다음 방으로 진행해요</p>'
      : `<div class="row"><button data-a="retry" class="ghost">↺ 다시</button><button data-a="select" class="ghost">목록</button>${next ? '<button data-a="next" autofocus>다음 방 →</button>' : '<button data-a="select">🎉 모두 클리어!</button>'}</div>`;
    overlay(`<div class="res"><h2>방 탈출!</h2><div class="stars">${[0, 1, 2].map(i => `<span class="${i < st ? 'on' : ''}" style="animation-delay:${0.15 + i * 0.18}s">★</span>`).join('')}</div>
      <p>${fmt(s.time)} · 실패 ${s.deaths}회${best ? ' · <b>최고 기록!</b>' : ''}</p>
      <ul class="goals">${goals.map(g => `<li class="${g[1] ? 'ok' : ''}">${g[1] ? '✔' : '✖'} ${esc(g[0])}</li>`).join('')}</ul>${ctrl}</div>`);
    for (let i = 0; i < st; i++) setTimeout(() => Sfx.play('star', i), 200 + i * 180);
  }
  $('overlay').addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    Sfx.play('click');
    if (b.dataset.a === 'resume') setPause(false);
    else if (b.dataset.a === 'hint') { setPause(false); showHint(); }
    else if (b.dataset.a === 'settings') openSettings();
    else if (b.dataset.a === 'retry') retry();
    else if (b.dataset.a === 'select') backFromGame();
    else if (b.dataset.a === 'next') startLevel(index + 1);
  });
  function setPause(v) {
    if (screen !== 'game' || resultShown) return;
    paused = v; Sfx.play('pause');
    if (!v) return overlay(null);
    const online = mode === 'host' || mode === 'guest';
    overlay(`<div class="res pause"><h2>일시정지</h2>${online ? '<p class="mut">온라인에서는 게임이 멈추지 않아요</p>' : ''}
      <button data-a="resume">▶ 계속 (Esc)</button><button data-a="retry" class="ghost">↺ 처음부터 (R)</button>
      <button data-a="hint" class="ghost">💡 힌트 보기 (H)</button><button data-a="settings" class="ghost">⚙ 설정</button>
      <button data-a="select" class="ghost">${mode === 'guest' ? '나가기' : '☰ 방 목록'}</button></div>`);
  }
  function backFromGame() {
    if (mode === 'guest') return leave();
    openSelect();
  }

  // ── 입력 ──
  const keys = {};
  const P1 = { left: 'KeyA', right: 'KeyD', jump: 'KeyW', hold: 'KeyS' };
  const P2 = { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', hold: 'ArrowDown' };
  const KS = ['left', 'right', 'jump', 'hold'];
  const DEF_KEYS = { p1: { ...P1 }, p2: { ...P2 } };
  { const k = store.get('keys', null); if (k && k.p1 && k.p2) { Object.assign(P1, k.p1); Object.assign(P2, k.p2); } }
  const read = map => ({ left: !!keys[map.left], right: !!keys[map.right], jump: !!keys[map.jump], hold: !!keys[map.hold] });
  const or = (...xs) => Object.fromEntries(KS.map(k => [k, xs.some(x => x && x[k])]));
  const tCount = [{}, {}];
  const touchState = p => Object.fromEntries(KS.map(k => [k, (tCount[p][k] || 0) > 0]));
  function pad(i) {
    try {
      const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean)[i];
      if (!gp) return null;
      const ax = gp.axes[0] || 0, b = n => !!(gp.buttons[n] && gp.buttons[n].pressed);
      return { left: ax < -0.4 || b(14), right: ax > 0.4 || b(15), jump: b(0) || b(12), hold: b(1) || b(2) || b(13) || b(6) || b(7) };
    } catch (e) { return null; }
  }
  function myInput() { return or(read(P1), read(P2), touchState(0), pad(0), { jump: keys.Space }); }
  const pack = k => (k.left ? 1 : 0) | (k.right ? 2 : 0) | (k.jump ? 4 : 0) | (k.hold ? 8 : 0);
  const unpack = n => ({ left: !!(n & 1), right: !!(n & 2), jump: !!(n & 4), hold: !!(n & 8) });

  addEventListener('keydown', e => {
    if (binding) { e.preventDefault(); finishBind(e.code); return; }
    if (e.target.tagName === 'INPUT') { if (e.key === 'Enter' && e.target.id === 'code') joinRoom(); return; }
    if (!$('settings').hidden) { if (e.code === 'Escape') closeSettings(); return; }
    keys[e.code] = true;
    if (screen === 'game' && (e.code.startsWith('Arrow') || e.code === 'Space')) e.preventDefault();
    if (e.repeat) return;
    if (screen === 'game') {
      if (e.code === 'KeyR') retry();
      if (e.code === 'Escape' || e.code === 'KeyP') { if (resultShown) backFromGame(); else setPause(!paused); }
      if (e.code === 'KeyH') showHint();
      if (e.code === 'KeyQ' && s && s.players[myIdx()]) { const p = s.players[myIdx()]; placeMark(p.x + 11, p.y - 10); }
      if (e.code === 'KeyM') toggleSound();
      if (e.code === 'Enter' && resultShown && mode !== 'guest') startLevel(index + 1 < list().length ? index + 1 : index);
    } else if (screen === 'select' && e.code === 'Escape') leave();
    else if (screen === 'lobby' && e.code === 'Escape') { closeLobbyPeer(); showScreen('menu'); }
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  const clearInput = () => { for (const k in keys) keys[k] = false; tCount[0] = {}; tCount[1] = {}; ptr.clear(); document.querySelectorAll('#touch .on').forEach(b => b.classList.remove('on')); };
  addEventListener('blur', clearInput);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearInput(); });

  // 터치 버튼: 여러 손가락 동시 입력, ◀▶ 사이는 미끄러지며 바꿀 수 있음
  const ptr = new Map();
  const LABEL = { left: '◀', right: '▶', jump: '점프', hold: '버티기' };
  function buildTouch() {
    const el = $('touch');
    if (!isTouch) { el.hidden = true; return; }
    el.hidden = false;
    const groups = mode === 'local' ? [[0, ['left', 'right', 'hold', 'jump']], [1, ['left', 'right', 'hold', 'jump']]] : [[0, ['left', 'right']], [0, ['hold', 'jump']]];
    el.className = mode === 'local' ? 'two' : 'one';
    el.innerHTML = groups.map(([p, ks], gi) => `<div class="tg" data-g="${gi}">${mode === 'local' ? `<em>${p + 1}P</em>` : ''}${ks.map(k => `<button data-p="${p}" data-k="${k}" class="k-${k}">${LABEL[k]}</button>`).join('')}</div>`).join('');
    fit();
  }
  const press = (v, d) => { tCount[v.p][v.k] = Math.max(0, (tCount[v.p][v.k] || 0) + d); v.el.classList.toggle('on', tCount[v.p][v.k] > 0); };
  const touchEl = $('touch');
  touchEl.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    e.preventDefault(); Sfx.ensure();
    try { b.setPointerCapture(e.pointerId); } catch (x) {}
    const v = { p: +b.dataset.p, k: b.dataset.k, el: b }; ptr.set(e.pointerId, v); press(v, 1);
  });
  touchEl.addEventListener('pointermove', e => {
    const v = ptr.get(e.pointerId); if (!v || (v.k !== 'left' && v.k !== 'right')) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY), b = hit && hit.closest && hit.closest('[data-k]');
    if (b && b !== v.el && +b.dataset.p === v.p && (b.dataset.k === 'left' || b.dataset.k === 'right')) { press(v, -1); v.k = b.dataset.k; v.el = b; press(v, 1); }
  });
  const release = e => { const v = ptr.get(e.pointerId); if (v) { press(v, -1); ptr.delete(e.pointerId); } };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => touchEl.addEventListener(n, release));
  touchEl.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('touchstart', () => { if (!isTouch) { isTouch = true; if (screen === 'game') buildTouch(); $('gFull').hidden = !document.fullscreenEnabled; } }, { passive: true });

  // ── 화면 크기 ──
  function fit() {
    if (screen !== 'game') return;
    const bar = $('bar').offsetHeight, portrait = isTouch && innerHeight > innerWidth, side = isTouch && !portrait && innerWidth > 560;
    const touchH = portrait ? $('touch').offsetHeight + 40 : 0;
    const aw = innerWidth - (side ? 244 : 8), ah = Math.max(140, innerHeight - bar - touchH - 10);
    const w = Math.floor(Math.min(aw, ah * 960 / 544)), h = Math.floor(w * 544 / 960);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    $('stage').classList.toggle('portrait', portrait); $('stage').classList.toggle('side', side);
    R.resize(w, h, Math.min(window.devicePixelRatio || 1, 2));
  }
  addEventListener('resize', fit);
  addEventListener('orientationchange', () => setTimeout(fit, 200));

  // ── 버튼 ──
  document.querySelectorAll('[data-mode]').forEach(b => (b.onclick = () => { Sfx.ensure(); leave(); mode = b.dataset.mode; openSelect(); }));
  $('themes').addEventListener('click', e => { const b = e.target.closest('[data-theme]'); if (b) setTheme(b.dataset.theme); });
  function toggleSound() { Sfx.toggle(); renderThemes(); }
  $('soundBtn').onclick = toggleSound; $('gMute').onclick = toggleSound;
  $('gTheme').onclick = () => { const ks = Object.keys(Renderer.themes); setTheme(ks[(ks.indexOf(theme) + 1) % ks.length]); };
  $('gBack').onclick = () => (resultShown ? backFromGame() : setPause(!paused)); $('gRetry').onclick = retry; $('gHint').onclick = showHint;
  $('setBtn').onclick = openSettings; $('setClose').onclick = closeSettings;
  $('selBack').onclick = () => leave();
  $('levels').addEventListener('click', e => { const b = e.target.closest('[data-lv]'); if (b && !b.disabled) startLevel(+b.dataset.lv); });
  $('waitLeave').onclick = () => leave();
  $('copy').onclick = () => { try { navigator.clipboard.writeText(roomCode).then(() => ($('copy').textContent = '복사됨!')); } catch (e) {} };
  $('gFull').hidden = !(isTouch && document.fullscreenEnabled);
  $('gFull').onclick = () => {
    const d = document.documentElement;
    if (document.fullscreenElement) return document.exitFullscreen().catch(() => {});
    d.requestFullscreen().then(() => { try { window.screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} setTimeout(fit, 300); }).catch(() => {});
  };

  // ── 온라인 (WebRTC P2P, 방장이 물리 계산) ──
  let peer = null, conn = null, roomCode = '', lastRecv = 0, pingMs = 0, remote = {}, pending = [], snaps = [];
  let reconnectTries = 0, reconnectTimer = null, everConnected = false, hostOpen = false, hostTries = 0;
  const send = m => { if (conn && conn.open) try { conn.send(m); } catch (e) {} };
  const sendSnap = () => { if (s) { send({ t: 's', i: index, st: Engine.snap(s), ev: pending }); pending = []; } };

  function makePeer(id) {
    if (!window.Peer) { status('온라인 모듈을 불러오지 못했어요. 새로고침해 보세요', true); return null; }
    const old = peer; peer = null; if (old) try { old.destroy(); } catch (e) {}
    const p = id ? new Peer(id, { debug: 0, config: ICE }) : new Peer({ debug: 0, config: ICE });
    p.on('disconnected', () => setTimeout(() => { if (p === peer && !p.destroyed && p.disconnected) try { p.reconnect(); } catch (e) {} }, 1500));
    p.on('error', e => onPeerError(p, e));
    return (peer = p);
  }
  function onPeerError(p, e) {
    if (p !== peer) return;
    const type = e && e.type;
    if (type === 'unavailable-id' && mode === 'host' && !hostOpen && hostTries < (isPublic ? PUB_SLOTS : 4)) return hostRoom(hostTries + 1, isPublic);
    if (type === 'peer-unavailable') {
      if (mode === 'guest' && everConnected) return guestReconnect();
      return leave('방을 찾을 수 없어요. 코드를 확인하세요');
    }
    if (type === 'browser-incompatible') return leave('이 브라우저는 온라인 플레이를 지원하지 않아요');
    if (['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected'].includes(type)) {
      if (mode === 'guest' && everConnected) return guestReconnect();
      if (mode === 'host' && hostOpen) { if (!(conn && conn.open)) notice('온라인 서버와 연결이 불안정해요 · 다시 연결 중...', [['나가기', () => leave()]]); return; }
      return leave('온라인 서버에 연결할 수 없어요. 인터넷 연결을 확인하세요');
    }
    if (!(conn && conn.open)) leave('연결 오류가 났어요 (' + type + ')');
  }
  function genCode() { return Array.from({ length: 5 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join(''); }
  // 공개 방: 정해진 번호(슬롯) 아이디를 차지해서 열고, 목록은 슬롯마다 잠깐 접속해 정보를 물어봄
  const PUB_SLOTS = 12, pubId = n => PREFIX + 'pub-' + n;
  let isPublic = false, targetId = '', partnerName = '';
  const ADJ = ['용감한', '재빠른', '졸린', '신난', '배고픈', '반짝이는', '수줍은', '씩씩한', '느긋한', '엉뚱한'];
  const ANI = ['도마뱀', '고양이', '펭귄', '여우', '수달', '판다', '토끼', '다람쥐', '고슴도치', '부엉이'];
  let nick = store.get('nick', '') || `${ADJ[Math.random() * 10 | 0]} ${ANI[Math.random() * 10 | 0]}`;
  const cleanNick = t => String(t || '').replace(/[<>&"]/g, '').trim().slice(0, 12);
  function roomInfo() { return { t: 'info', v: VERSION, name: nick, n: conn && conn.open ? 2 : 1, lv: screen === 'game' && level ? index + 1 : 0 }; }
  function hostRoom(tries = 0, pub = false) {
    if (tries === 0) { leave(); closeLobbyPeer(); }
    if (pub && tries >= PUB_SLOTS) return leave('공개 방 자리가 모두 찼어요. 잠시 후 다시 시도하세요');
    mode = 'host'; hostTries = tries; hostOpen = false; isPublic = pub;
    roomCode = pub ? '공개 ' + (tries + 1) + '번' : genCode();
    const p = makePeer(pub ? pubId(tries) : PREFIX + roomCode); if (!p) { mode = null; return; }
    status('방 만드는 중...'); showWait('방 만드는 중...');
    const to = setTimeout(() => { if (p === peer && !hostOpen) leave('온라인 서버가 응답하지 않아요. 잠시 후 다시 시도하세요'); }, 12000);
    p.on('open', () => {
      clearTimeout(to);
      if (!hostOpen) { hostOpen = true; status(''); showWait(pub ? `공개 방(${roomCode})을 열었어요 · 누구나 들어올 수 있어요` : '친구에게 방 코드를 알려주세요', pub ? null : roomCode); }
      else if (!(conn && conn.open) && screen !== 'wait') lostConn(); else notice(null);
    });
    p.on('connection', c => {
      if (c.metadata && c.metadata.probe) { c.on('open', () => { try { c.send(roomInfo()); } catch (e) {} setTimeout(() => { try { c.close(); } catch (e) {} }, 300); }); return; }
      if (conn && conn.open) { c.on('open', () => { try { c.send({ t: 'full' }); } catch (e) {} setTimeout(() => c.close(), 400); }); return; }
      attach(c);
    });
  }
  function joinRoom() {
    const code = $('code').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 5) return status('방 코드 5자리를 입력하세요', true);
    joinTarget(PREFIX + code, code);
  }
  function joinTarget(id, label) {
    leave(); closeLobbyPeer(); Sfx.ensure();
    mode = 'guest'; roomCode = label; targetId = id; everConnected = false;
    const p = makePeer(); if (!p) { mode = null; return; }
    showWait('접속 중...');
    const to = setTimeout(() => { if (p === peer && !p.open) leave('온라인 서버가 응답하지 않아요. 잠시 후 다시 시도하세요'); }, 12000);
    p.on('open', () => { clearTimeout(to); if (mode === 'guest' && !everConnected && !(conn && conn.open)) attach(p.connect(targetId, CONN_OPTS)); });
  }

  // ── 공개 방 목록 ──
  let lobbyPeer = null, lobbyRooms = [];
  function closeLobbyPeer() { const p = lobbyPeer; lobbyPeer = null; if (p) setTimeout(() => { try { p.destroy(); } catch (e) {} }, 100); }
  function openLobby() { leave(); showScreen('lobby'); $('nick').value = nick; scanRooms(); }
  function scanRooms(cb) {
    closeLobbyPeer();
    if (!window.Peer) { $('lobbyStatus').textContent = '온라인 모듈을 불러오지 못했어요. 새로고침해 보세요'; return; }
    $('lobbyStatus').textContent = '공개 방을 찾는 중...'; $('rooms').innerHTML = '<div class="dots"><i></i><i></i><i></i></div>';
    const p = (lobbyPeer = new Peer({ debug: 0, config: ICE })), found = [];
    let done = false;
    const finish = () => {
      if (done || p !== lobbyPeer) return; done = true;
      lobbyRooms = found.sort((a, b) => a.players - b.players || a.n - b.n);
      renderRooms(); if (cb) cb(lobbyRooms); closeLobbyPeer();
    };
    p.on('error', e => { if (e && e.type !== 'peer-unavailable' && p === lobbyPeer && !done) { done = true; $('lobbyStatus').textContent = '온라인 서버에 연결할 수 없어요. 인터넷을 확인하세요'; $('rooms').innerHTML = ''; } });
    p.on('open', () => {
      let left = PUB_SLOTS;
      for (let n = 0; n < PUB_SLOTS; n++) {
        let c, ended = false;
        const end = () => { if (ended) return; ended = true; if (--left === 0) finish(); };
        try { c = p.connect(pubId(n), { reliable: true, serialization: 'json', metadata: { probe: 1 } }); } catch (e) { end(); continue; }
        c.on('data', d => {
          if (d && d.t === 'info') found.push({ n, name: cleanNick(d.name) || '이름 없음', players: d.n | 0, lv: d.lv | 0, old: d.v !== VERSION });
          try { c.close(); } catch (e) {} end();
        });
        c.on('close', end); c.on('error', end);
        setTimeout(end, 3500);
      }
    });
    setTimeout(finish, 6000);
  }
  function renderRooms() {
    const open = lobbyRooms.filter(r => r.players < 2 && !r.old).length;
    $('lobbyStatus').textContent = lobbyRooms.length ? `공개 방 ${lobbyRooms.length}개 · 들어갈 수 있는 방 ${open}개` : '';
    $('rooms').innerHTML = lobbyRooms.length ? lobbyRooms.map(r => `<div class="room"><div><b>${esc(r.name)}</b><small>${r.old ? '게임 버전이 달라요' : r.lv ? r.lv + '번 방 진행 중' : '대기 중'}</small></div><span>${r.players}/2</span><button data-join="${r.n}" ${r.players >= 2 || r.old ? 'disabled' : ''}>${r.players >= 2 ? '꽉 참' : '참가'}</button></div>`).join('')
      : '<p class="mut">열린 공개 방이 없어요.<br>⚡ 빠른 매칭을 누르면 방을 만들고 다른 사람을 기다려요.</p>';
  }
  function quickMatch() {
    $('lobbyStatus').textContent = '빈자리가 있는 방을 찾는 중...';
    scanRooms(rooms => { const r = rooms.find(x => x.players < 2 && !x.old); if (r) joinTarget(pubId(r.n), '공개 ' + (r.n + 1) + '번'); else hostRoom(0, true); });
  }
  $('openLobby').onclick = () => { Sfx.ensure(); openLobby(); };
  $('lobbyBack').onclick = () => { closeLobbyPeer(); showScreen('menu'); };
  $('lobbyRefresh').onclick = () => scanRooms();
  $('quick').onclick = quickMatch;
  $('pubHost').onclick = () => hostRoom(0, true);
  $('rooms').onclick = e => { const b = e.target.closest('[data-join]'); if (b && !b.disabled) joinTarget(pubId(+b.dataset.join), '공개 ' + (+b.dataset.join + 1) + '번'); };
  $('nick').onchange = () => { nick = cleanNick($('nick').value) || nick; $('nick').value = nick; store.set('nick', nick); };
  function attach(c) {
    if (!c) return;
    if (conn && conn !== c) { const old = conn; conn = null; try { old.close(); } catch (e) {} }
    conn = c;
    const to = setTimeout(() => { if (conn === c && !c.open) lostConn(); }, 10000);
    c.on('open', () => { clearTimeout(to); if (conn !== c) return; lastRecv = Date.now(); reconnectTries = 0; send({ t: 'hi', v: VERSION, name: nick }); onConnected(); });
    c.on('data', d => { if (conn !== c || !d || typeof d !== 'object') return; lastRecv = Date.now(); onData(d); });
    c.on('close', () => { if (conn === c) lostConn(); });
    c.on('error', () => { if (conn === c) lostConn(); });
  }
  function onConnected() {
    notice(null); clearTimeout(reconnectTimer); send({ t: 'col', c: colors[0] });
    if (mode === 'host') {
      if (screen === 'wait') openSelect();
      else if (screen === 'select') send({ t: 'sel' });
      else sendSnap();
    } else {
      everConnected = true; status('');
      if (screen !== 'game') showWait('방장이 방을 고르는 중...');
    }
  }
  function lostConn() {
    const c = conn; conn = null; remote = {};
    if (c) try { c.close(); } catch (e) {}
    if (mode === 'host') {
      if (screen === 'wait') return;
      notice(`친구 연결이 끊겼어요 · 코드 ${roomCode}로 다시 들어오면 이어서 해요`, [['나가기', () => leave()]]);
    } else if (mode === 'guest') {
      if (!everConnected) return leave('연결하지 못했어요. 다른 와이파이나 모바일 데이터로 시도해 보세요');
      guestReconnect();
    }
  }
  function guestReconnect() {
    if (mode !== 'guest' || (conn && conn.open)) return;
    clearTimeout(reconnectTimer);
    if (reconnectTries >= 10) return leave('방장과 다시 연결하지 못했어요');
    reconnectTries++;
    notice(`연결이 끊겼어요 · 다시 연결 중 (${reconnectTries}/10)`, [['나가기', () => leave()]]);
    reconnectTimer = setTimeout(() => {
      if (mode !== 'guest' || (conn && conn.open)) return;
      if (!peer || peer.destroyed) { const p = makePeer(); if (!p) return leave(); p.on('open', () => { if (mode === 'guest' && !(conn && conn.open)) attach(p.connect(targetId, CONN_OPTS)); }); reconnectTimer = setTimeout(guestReconnect, 8000); return; }
      if (peer.disconnected) { try { peer.reconnect(); } catch (e) {} reconnectTimer = setTimeout(guestReconnect, 3000); return; }
      attach(peer.connect(targetId, CONN_OPTS));
    }, 1500);
  }
  function onData(d) {
    switch (d.t) {
      case 'hi': if (d.v !== VERSION) leave('게임 버전이 달라요. 둘 다 새로고침해 주세요'); else partnerName = cleanNick(d.name); break;
      case 'ping': send({ t: 'pong', ts: d.ts }); break;
      case 'pong': pingMs = Date.now() - d.ts; break;
      case 'full': leave('방이 이미 꽉 찼어요'); break;
      case 'bye': if (mode === 'guest') leave('방장이 방을 닫았어요'); else lostConn(); break;
      case 'i': if (mode === 'host') remote = unpack(d.k | 0); break;
      case 'retry': if (mode === 'host') retry(); break;
      case 'col': remoteColor = typeof d.c === 'string' && /^#[0-9a-f]{6}$/i.test(d.c) ? d.c : null; applyColors(); break;
      case 'mark': if (isFinite(d.x) && isFinite(d.y)) { R.mark(+d.x, +d.y, 1 - myIdx()); Sfx.play('ping'); } break;
      case 'sel': if (mode === 'guest') { s = null; overlay(null); showWait('방장이 방을 고르는 중...'); } break;
      case 's': if (mode === 'guest') onSnap(d); break;
    }
  }
  function onSnap(d) {
    const lv = LEVELS.coop[d.i];
    if (!lv || !d.st) return;
    if (!s || d.i !== index || screen !== 'game') {
      index = d.i; level = lv; s = Engine.load(level); R.setLevel(s); snaps = []; applyColors();
      resultShown = false; overlay(null); showScreen('game'); buildTouch(); showHint();
    }
    snaps.push({ at: performance.now(), st: d.st }); if (snaps.length > 8) snaps.shift();
    for (const e of d.ev || []) fx(e);
    if (d.st.w && !resultShown) { Engine.apply(s, d.st); resultShown = true; setTimeout(() => { if (s && s.won && mode === 'guest') showResult(); }, 700); }
    if (!d.st.w && resultShown) { resultShown = false; overlay(null); R.reset(); }
  }
  // 받은 상태 두 개 사이를 부드럽게 이어서 그림
  function guestView(now) {
    if (!snaps.length) return;
    const t = now - 60;
    let a = snaps[0], b = snaps[snaps.length - 1];
    for (let i = 0; i < snaps.length - 1; i++) if (snaps[i].at <= t && snaps[i + 1].at >= t) { a = snaps[i]; b = snaps[i + 1]; break; }
    if (t <= a.at || a === b) { Engine.apply(s, (t <= a.at ? a : b).st); return; }
    const k = Math.min(1, (t - a.at) / Math.max(1, b.at - a.at));
    Engine.apply(s, b.st);
    s.players.forEach((p, i) => {
      const pa = a.st.p[i], pb = b.st.p[i];
      if (pa && pb && Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) < 64) { p.x = pa[0] + (pb[0] - pa[0]) * k; p.y = pa[1] + (pb[1] - pa[1]) * k; }
    });
    s.tick = a.st.tk + (b.st.tk - a.st.tk) * k; Engine.placeMovers(s, s.tick);
  }
  function leave(msg) {
    clearTimeout(reconnectTimer);
    const p = peer, c = conn; conn = null; peer = null;
    if (c && c.open) try { c.send({ t: 'bye' }); } catch (e) {}
    setTimeout(() => { try { c && c.close(); } catch (e) {} try { p && p.destroy(); } catch (e) {} }, 200);
    mode = null; s = null; level = null; resultShown = false; paused = false; remoteColor = null; snaps = []; remote = {}; pending = [];
    everConnected = false; hostOpen = false; reconnectTries = 0; pingMs = 0; isPublic = false; partnerName = '';
    notice(null); overlay(null); showScreen('menu'); status(msg || '', !!msg);
  }
  $('host').onclick = () => { Sfx.ensure(); hostRoom(0); };
  $('join').onclick = joinRoom;
  addEventListener('pagehide', () => { if (conn && conn.open) try { conn.send({ t: 'bye' }); } catch (e) {} });
  setInterval(() => {
    if (!conn || !conn.open) return;
    send({ t: 'ping', ts: Date.now() });
    if (Date.now() - lastRecv > 7000) lostConn();
  }, 1000);

  // ── 설정: 소리 크기, 캐릭터 색, 키 ──
  const SWATCH = ['#4aa3ff', '#ff8fc8', '#7bd88f', '#ffd166', '#ff6b6b', '#c792ea', '#4ecdc4', '#ff9f43', '#f5f5f5', '#8d99ae'];
  const KEYNAME = c => ({ ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: '스페이스', ShiftLeft: '왼Shift', ShiftRight: '오른Shift', ControlLeft: '왼Ctrl', ControlRight: '오른Ctrl', Enter: 'Enter' }[c] || c.replace(/^Key|^Digit|^Numpad/, ''));
  const ACT = { left: '왼쪽', right: '오른쪽', jump: '점프', hold: '버티기' };
  let binding = null, settingsFromPause = false;
  function renderSettings() {
    $('volSfx').value = Math.round(Sfx.volume * 100);
    $('volSfxVal').textContent = Math.round(Sfx.volume * 100) + '%';
    $('colors').innerHTML = [0, 1].map(i => `<div class="swrow"><span>${i ? '2P' : '1P (나)'}</span>${[null, ...SWATCH].map(c => `<button class="sw${(colors[i] || null) === c ? ' on' : ''}" data-ci="${i}" data-c="${c || ''}" style="background:${c || 'linear-gradient(135deg,#4aa3ff 50%,#ff8fc8 50%)'}" title="${c ? c : '테마 기본'}"></button>`).join('')}</div>`).join('');
    $('keytable').innerHTML = '<tr><th></th><th>1P</th><th>2P</th></tr>' + KS.map(k => `<tr><td>${ACT[k]}</td>${['p1', 'p2'].map(p => { const m = p === 'p1' ? P1 : P2, on = binding && binding.p === p && binding.k === k; return `<td><button class="key${on ? ' wait' : ''}" data-bp="${p}" data-bk="${k}">${on ? '키를 누르세요' : esc(KEYNAME(m[k]))}</button></td>`; }).join('')}</tr>`).join('');
  }
  function openSettings() { settingsFromPause = screen === 'game'; $('settings').hidden = false; renderSettings(); }
  function closeSettings() { binding = null; $('settings').hidden = true; if (settingsFromPause && paused) setPause(true); }
  function finishBind(code) {
    if (code !== 'Escape' && binding) {
      const m = binding.p === 'p1' ? P1 : P2, old = m[binding.k];
      // 같은 키가 다른 곳에 있으면 서로 바꿈
      for (const [o, om] of [['p1', P1], ['p2', P2]]) for (const k of KS) if (om[k] === code && !(o === binding.p && k === binding.k)) om[k] = old;
      m[binding.k] = code;
      store.set('keys', { p1: P1, p2: P2 });
    }
    binding = null; renderSettings();
  }
  $('volSfx').oninput = e => { Sfx.setVolume(e.target.value / 100); $('volSfxVal').textContent = e.target.value + '%'; };
  $('volSfx').onchange = () => { Sfx.ensure(); Sfx.play('jump'); };
  $('colors').onclick = e => {
    const b = e.target.closest('[data-ci]'); if (!b) return;
    colors[+b.dataset.ci] = b.dataset.c || null; store.set('colors', colors); applyColors(); renderSettings();
    if (+b.dataset.ci === 0) send({ t: 'col', c: colors[0] });
  };
  $('keytable').onclick = e => { const b = e.target.closest('[data-bp]'); if (b) { binding = { p: b.dataset.bp, k: b.dataset.bk }; renderSettings(); } };
  $('keyReset').onclick = () => { Object.assign(P1, DEF_KEYS.p1); Object.assign(P2, DEF_KEYS.p2); store.set('keys', { p1: P1, p2: P2 }); binding = null; renderSettings(); };

  // ── 핑: 화면을 누르거나 Q → 그 자리에 "!" 표시 (온라인이면 친구에게도) ──
  function placeMark(x, y) {
    if (!s) return;
    R.mark(x, y, myIdx()); Sfx.play('ping');
    send({ t: 'mark', x: Math.round(x), y: Math.round(y) });
  }
  cv.addEventListener('pointerdown', e => {
    if (screen !== 'game' || !s || !(mode === 'host' || mode === 'guest')) return;
    const r = cv.getBoundingClientRect();
    placeMark((e.clientX - r.left) / r.width * 960, (e.clientY - r.top) / r.height * 544);
  });

  // ── 게임 루프 ──
  function fx(e) { R.fx(e, s); Sfx.play(e[0]); }
  function update() {
    tick++;
    if (screen !== 'game' || !s) return;
    if (paused && (mode === 'solo' || mode === 'local')) return;
    if (mode === 'guest') { if (tick % 2 === 0) send({ t: 'i', k: pack(myInput()) }); R.tick(s); return; }
    const netPaused = mode === 'host' && !(conn && conn.open);
    if (!netPaused && !resultShown && !s.won) {
      const inp = mode === 'local' ? [or(read(P1), touchState(0), pad(0)), or(read(P2), touchState(1), pad(1))]
        : mode === 'solo' ? [myInput()] : [myInput(), remote];
      Engine.step(s, inp);
      for (const e of s.ev) { fx(e); if (mode === 'host') pending.push(e); }
      if (s.won) wonTick = tick;
    }
    if (s.won && !resultShown && tick - wonTick > 50) showResult();
    R.tick(s);
    if (mode === 'host' && tick % 2 === 0) sendSnap();
  }
  let barCache = '';
  function updateBar() {
    const net = mode === 'host' || mode === 'guest' ? (conn && conn.open ? `📶 ${pingMs}ms${partnerName ? ' · ' + partnerName : ''}` : '📵') : '';
    const txt = [`${index + 1}. ${level.name}`, fmt(s.time), `💀 ${s.deaths}`, net].join('|');
    if (txt === barCache) return; barCache = txt;
    $('gTitle').textContent = `${index + 1}. ${level.name}`;
    $('gClock').textContent = '⏱ ' + fmt(s.time) + ` / ${level.par}초`;
    $('gDeaths').textContent = `💀 ${s.deaths}`;
    $('gNet').textContent = net;
  }
  let last = performance.now(), acc = 0;
  function frame(now) {
    acc = Math.min(acc + now - last, 250); last = now;
    while (acc >= STEP) { update(); acc -= STEP; }
    if (screen === 'game' && s && level) {
      try {
        if (mode === 'guest') guestView(now);
        R.draw(s, { paused: mode === 'host' && !(conn && conn.open) });
        updateBar();
      } catch (e) { console.error(e); }
    }
    requestAnimationFrame(frame);
  }
  renderThemes();
  requestAnimationFrame(frame);
  window.__game = { get R() { return R; }, get s() { return s; }, get mode() { return mode; }, get screen() { return screen; }, startLevel, setMode: m => { mode = m; } };
})();
