(() => {
  'use strict';
  const VERSION = 11, PREFIX = 'jul-escape-v2-', STEP = 1000 / 60;
  const CONN_OPTS = { reliable: true, serialization: 'json' };
  let ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }] };
  // 중계 서버(TURN): 서로 직접 연결이 안 되는 와이파이·모바일 데이터에서도 이어지게. 접속 정보는 서버 함수에서 받음 (1시간 보관)
  const ICE_URL = 'https://nkeeayhodmauifevmaga.supabase.co/functions/v1/rope-ice';
  let iceTurn = false, iceDone = false;
  const iceReady = (async () => {
    try {
      const c = JSON.parse(localStorage.getItem('jul.ice') || 'null');
      if (c && Date.now() - c.at < 3600e3 && c.ice && c.ice.length) { ICE = { iceServers: c.ice }; iceTurn = true; return; }
    } catch (e) {}
    if (location.protocol === 'file:') return; // 파일로 열면 서버 함수가 막음
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000);
      const r = await fetch(ICE_URL, { signal: ctl.signal }); clearTimeout(t);
      const j = await r.json();
      if (j && j.turn && Array.isArray(j.iceServers) && j.iceServers.length) {
        ICE = { iceServers: j.iceServers }; iceTurn = true;
        try { localStorage.setItem('jul.ice', JSON.stringify({ at: Date.now(), ice: j.iceServers })); } catch (e) {}
      }
    } catch (e) {}
  })().finally(() => { iceDone = true; });
  const $ = id => document.getElementById(id);
  const { LEVELS, Engine, Renderer, Sfx, Music } = window;
  const store = {
    get(k, d) { try { const v = localStorage.getItem('jul.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('jul.' + k, JSON.stringify(v)); } catch (e) {} if (window.__syncDirty) window.__syncDirty(k); },
  };
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = t => (t / 60).toFixed(1) + '초';
  // 별: 탈출 / 목표 시간 안에 / 숨겨진 별 줍기 (죽은 횟수는 기록만)
  const calcStars = (lv, time, gotStar) => 1 + (time <= lv.par * 60 ? 1 : 0) + (gotStar ? 1 : 0);

  const cv = $('cv'), R = new Renderer(cv);
  let theme = store.get('theme', 'dungeon'); R.setTheme(theme);
  let progress = store.get('progress', null);
  if (!progress || typeof progress !== 'object') progress = {};
  progress.solo = progress.solo || {}; progress.coop = progress.coop || {};
  // 방마다 모양으로 만든 고유 번호 (방 순서가 바뀌어도 기록 유지)
  for (const ln of ['solo', 'coop']) for (const lv of LEVELS[ln]) lv.id = lv.id || LEVELS.hashOf(lv);
  // 어려운 자동 생성 방에는 가운데쯤에 깃발(체크포인트)을 꽂음
  for (const ln of ['solo', 'coop']) for (const lv of LEVELS[ln]) {
    if (lv.cp || !(lv.tier === '어려움' || lv.tier === '극악')) continue;
    for (const x of [15, 14, 16, 13, 17, 12, 18]) {
      let y = 1; while (y < 15 && lv.rows[y + 1][x] === '.' ) y++;
      if (lv.rows[y][x] === '.' && '#I'.includes(lv.rows[y + 1][x]) && !(lv.movers || []).some(m => x >= m.x && x < m.x + m.dx + m.w)) { lv.cp = [x, y]; break; }
    }
  }
  // 예전 기록(방 번호 기준)을 새 방식으로 옮김
  for (const ln of ['solo', 'coop']) {
    const old = LEVELS[ln].filter(l => l.tier !== '기믹');
    for (const k of Object.keys(progress[ln])) if (/^\d+$/.test(k)) { const lv = old[+k]; if (lv && !progress[ln][lv.id]) progress[ln][lv.id] = progress[ln][k]; delete progress[ln][k]; }
  }
  store.set('progress', progress);
  let isTouch = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);

  let customLevel = null, fromEditor = false;
  let mode = null, screen = 'menu', index = 0, level = null, s = null, resultShown = false, wonTick = 0, tick = 0, paused = false;
  let colors = store.get('colors', [null, null]); if (!Array.isArray(colors)) colors = [null, null];
  const myIdx = () => (mode === 'guest' ? myPidx : 0);
  const online = () => (mode === 'host' ? liveGuests().length > 0 : !!(conn && conn.open));
  function applyColors() {
    // 같은 색이 겹치면 뒤 사람은 기본 색으로
    const dedupe = a => a.map((c, i) => (c && a.slice(0, i).includes(c) ? null : c || null));
    if (mode === 'host' || mode === 'guest') R.setColors(dedupe(netColors));
    else R.setColors([colors[0], colors[1]]);
  }
  const listName = () => (mode === 'solo' ? 'solo' : 'coop');
  const list = () => LEVELS[listName()];

  // ── 화면 전환 ──
  function showScreen(name) {
    screen = name;
    for (const id of ['menu', 'select', 'wait', 'game', 'lobby', 'ach', 'editor']) $(id).hidden = id !== name;
    if (name === 'game') { requestAnimationFrame(fit); Music.start(theme); } else { Music.stop(); editPad = false; $('touch').hidden = true; document.body.classList.remove('t-land', 't-port'); }
  }
  function overlay(html) { const o = $('overlay'); o.hidden = !html; o.innerHTML = html || ''; document.body.classList.toggle('ov', !!html); }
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
  function setTheme(t) { theme = t; R.setTheme(t); if (window.Editor) Editor.setTheme(t); store.set('theme', t); renderThemes(); if (screen === 'game' && !paused) Music.start(theme); }

  function openSelect() {
    showScreen('select'); overlay(null);
    $('raceBtn').hidden = $('partyBtn').hidden = !(mode === 'local' || (mode === 'host' && liveGuests().length >= 1));
    $('netInfo').hidden = mode !== 'host'; if (mode === 'host') $('netInfo').textContent = `👥 지금 ${1 + liveGuests().length}명 · 최대 4명까지 같이 해요`;
    fromEditor = false;
    $('selTitle').textContent = mode === 'solo' ? '혼자 하기' : mode === 'local' ? '둘이서 (한 기기)' : '온라인 — 방 고르기';
    const prog = progress[listName()], box = $('levels');
    let total = 0, html = '', lastTier = null;
    list().forEach((lv, i) => {
      const rec = prog[lv.id], tier = lv.tier || '입문';
      total += rec ? rec.stars : 0;
      if (tier !== lastTier) { const sb = store.get('speed', {})[listName() + ':' + tier]; html += `<h3 class="tier t-${esc(tier)}">${esc(tier)}${mode !== 'guest' ? `<button class="sr ghost" data-sr="${esc(tier)}">⏱ 연속 도전${sb ? ' · 최고 ' + fmt(sb) : ''}</button>` : ''}</h3>`; lastTier = tier; }
      const unlocked = i === 0 || !!prog[list()[i - 1].id] || !!rec;
      const st = rec ? rec.stars : 0;
      html += `<button class="lv" data-lv="${i}" ${unlocked ? '' : 'disabled'}><b>${i + 1}</b><i>${unlocked ? '★'.repeat(st) + '☆'.repeat(3 - st) : '🔒'}</i><small>${esc(lv.name)}</small><small class="tm">${rec ? fmt(rec.time) : ''}</small></button>`;
    });
    box.innerHTML = html;
    $('selStars').textContent = `★ ${total} / ${list().length * 3}`;
    const next = list().findIndex(lv => !prog[lv.id]);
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
    race = null; party = null;
    if (!list()[i]) return openSelect();
    enterLevel(list()[i], i);
  }
  // 직접 만든 맵: 혼자 모드면 2P 시작점을 지움
  const soloize = lv => (mode === 'solo' || mode === 'race' ? { ...lv, rows: lv.rows.map(r => r.replace('2', '.')) } : lv);
  function playCustom(lv) {
    if ((mode === 'local' || mode === 'host') && !lv.rows.some(r => r.includes('2'))) { // 협동이면 2P 자리 만들기
      const y = lv.rows.findIndex(r => r.includes('1')), x = lv.rows[y].indexOf('1'), r = lv.rows[y];
      const nx = r[x + 1] === '.' ? x + 1 : r[x - 1] === '.' ? x - 1 : -1;
      if (nx >= 0) lv = { ...lv, rows: lv.rows.map((row, j) => (j === y ? row.slice(0, nx) + '2' + row.slice(nx + 1) : row)) };
    }
    race = null; speed = null; customLevel = lv; enterLevel(lv, 0); if (mode === 'host') send({ t: 'lvl', code: Editor ? lvCode(lv) : '' }); }
  function enterLevel(lv, i) {
    index = i; level = lv.custom ? soloize(lv) : lv; s = Engine.load(level, { players: mode === 'host' ? assignPlayers() : undefined }); R.setLevel(s);
    resultShown = false; wonTick = 0; paused = false; overlay(null); showScreen('game'); applyColors(); tipAt = -1;
    buildTouch(); showHint(); Sfx.ensure(); Sfx.play('click');
    if (mode === 'host') sendSnap();
  }
  function showHint(text) {
    const h = $('hint'); h.textContent = text || (level ? level.hint : '');
    h.classList.remove('fade', 'stay'); void h.offsetWidth; h.classList.add(level && level.tips ? 'stay' : 'fade');
  }
  let tipAt = -1;
  function checkTips() { // 튜토리얼: 1P 위치에 맞는 설명
    if (!level || !level.tips || !s) return;
    const tx = Math.floor((s.players[0].x + 11) / 32); let k = -1;
    level.tips.forEach((t, i) => { if (tx >= t[0]) k = i; });
    if (k !== tipAt && k >= 0) { tipAt = k; showHint(level.tips[k][1]); }
  }
  function retry() {
    if (!s || screen !== 'game') return;
    if (mode === 'guest') return send({ t: 'retry' });
    if (race && resultShown) return;
    s = Engine.load(level, { race: !!race, players: s.players.length }); R.reset(); resultShown = false; wonTick = 0; paused = false; overlay(null); showHint();
    if (mode === 'host') sendSnap();
  }
  function record() {
    const ln = listName(), old = progress[ln][level.id];
    const timeOk = (old && old.timeOk) || s.time <= level.par * 60, star = (old && old.star) || s.hasStar;
    progress[ln][level.id] = { stars: 1 + (timeOk ? 1 : 0) + (star ? 1 : 0), timeOk, star, time: Math.min(s.time, old ? old.time : Infinity), deaths: Math.min(s.deaths, old ? old.deaths : Infinity) };
    store.set('progress', progress);
    return !!old && s.time < old.time;
  }
  function showResult() {
    resultShown = true;
    if (speed) return speedNext();
    if (race) return raceResult();
    if (party) return partyResult();
    if (level.custom) {
      overlay(`<div class="res"><h2>맵 탈출!</h2><p>${esc(level.name)}</p><div class="big">${fmt(s.time)}</div><p>실패 ${s.deaths}회${s.star ? (s.hasStar ? ' · ⭐ 숨겨진 별' : ' · ☆ 숨겨진 별 못 찾음') : ''}</p>
        ${mode === 'guest' ? '<p class="mut">방장이 다음을 고르는 중</p>' : `<div class="row"><button data-a="retry" class="ghost">↺ 다시</button><button data-a="select">${fromEditor ? '✏ 에디터로' : '목록'}</button></div>`}</div>`);
      return;
    }
    const st = calcStars(level, s.time, s.hasStar), best = record(), next = index + 1 < list().length;
    const goals = [['탈출', true], [`${level.par}초 안에 (죽으면 시간 처음부터)`, s.time <= level.par * 60], ['숨겨진 별 줍기', s.hasStar]];
    const ctrl = mode === 'guest' ? '<p class="mut">방장이 다음 방으로 진행해요</p>'
      : `<div class="row"><button data-a="retry" class="ghost">↺ 다시</button><button data-a="select" class="ghost">목록</button>${next ? '<button data-a="next" autofocus>다음 방 →</button>' : '<button data-a="select">🎉 모두 클리어!</button>'}</div>`;
    overlay(`<div class="res"><h2>방 탈출!</h2><div class="stars">${[0, 1, 2].map(i => `<span class="${i < st ? 'on' : ''}" style="animation-delay:${0.15 + i * 0.18}s">★</span>`).join('')}</div>
      <p>${fmt(s.time)} · 실패 ${s.deaths}회${best ? ' · <b>최고 기록!</b>' : ''}</p>
      <ul class="goals">${goals.map(g => `<li class="${g[1] ? 'ok' : ''}">${g[1] ? '✔' : '✖'} ${esc(g[0])}</li>`).join('')}</ul>${ctrl}
      ${level.custom ? '' : '<div id="rank" class="rank"><p class="mut">🏆 랭킹 불러오는 중...</p></div>'}</div>`);
    if (!level.custom) submitAndShowRank();
    for (let i = 0; i < st; i++) setTimeout(() => Sfx.play('star', i), 200 + i * 180);
  }
  $('overlay').addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    Sfx.play('click');
    if (b.dataset.a === 'resume') setPause(false);
    else if (b.dataset.a === 'hint') { setPause(false); showHint(); }
    else if (b.dataset.a === 'settings') openSettings();
    else if (b.dataset.a === 'pad') openPadEdit();
    else if (b.dataset.a === 'raceAgain') startRace();
    else if (b.dataset.a === 'partyAgain') startParty();
    else if (b.dataset.a === 'speedAgain') { overlay(null); startSpeed(b.dataset.tier); }
    else if (b.dataset.a === 'retry') retry();
    else if (b.dataset.a === 'select') backFromGame();
    else if (b.dataset.a === 'next') startLevel(index + 1);
  });
  function setPause(v) {
    if (screen !== 'game' || resultShown) return;
    paused = v; Sfx.play('pause'); if (v && mode !== 'host' && mode !== 'guest') Music.stop(); else Music.start(theme);
    if (!v) return overlay(null);
    const online = mode === 'host' || mode === 'guest';
    overlay(`<div class="res pause"><h2>일시정지</h2>${online ? '<p class="mut">온라인에서는 게임이 멈추지 않아요</p>' : ''}
      <button data-a="resume">▶ 계속 (Esc)</button><button data-a="hint" class="ghost">💡 힌트 보기 (H)</button><button data-a="settings" class="ghost">⚙ 설정</button>${isTouch ? '<button data-a="pad" class="ghost">🎮 버튼 위치 조정</button>' : ''}
      <button data-a="select" class="ghost">${mode === 'guest' ? '나가기' : '☰ 방 목록'}</button></div>`);
  }
  function backFromGame() {
    speed = null; race = null; party = null;
    if (level && level.custom && fromEditor && mode !== 'host' && mode !== 'guest') { mode = null; return Editor.open(); }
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

  // 터치 버튼: 화면 위에 떠 있고, 위치를 끌어서 바꿀 수 있음. 여러 손가락 동시 입력, ◀▶ 사이는 미끄러지며 바꿈
  const ptr = new Map();
  const ICON = {
    left: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    right: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    jump: '<svg viewBox="0 0 24 24"><path d="M12 3v12M6 9l6-6 6 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 20h14" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity=".55"/></svg>',
    hold: '<svg viewBox="0 0 24 24"><path d="M22 9c-4 0-7 1-10 3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-dasharray="2.5 2" stroke-linecap="round"/><path d="M3 16c0-2 1-4 3-4h5c1.5 0 1.5 2 0 2H8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 12V8.5a1.3 1.3 0 0 1 2.6 0V12M8.6 12V7.5a1.3 1.3 0 0 1 2.6 0V12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M3 16c1 3 3 4 6 4h3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M17 15l-3 3 3 3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };
  const NAME = { left: '왼쪽', right: '오른쪽', jump: '점프', hold: '끌어당기기' };
  let editPad = false, padSize = store.get('padSize', 1);
  const padKey = () => (innerHeight > innerWidth ? 'p' : 'l') + (mode === 'local' ? '2' : '1');
  // 가로 화면: 버튼이 게임을 가리지 않게 양옆에 자리를 비워 둠
  function sideW() {
    const bw = 68 * padSize, two = mode === 'local', pull = mode !== 'solo' && !race && !party;
    const L = 2 * bw + 28, R = two ? L : bw + 24;
    return { L, R: two ? R : (pull || true) ? R : R, bw };
  }
  function padDefaults() {
    const port = innerHeight > innerWidth, two = mode === 'local';
    // 좌우 버튼은 붙여서, 점프·끌어당기기는 위아래로 넉넉히 띄움 (버튼 크기에 맞춰 px로 계산)
    const W = innerWidth, H = innerHeight, bw = 68 * padSize, bh = 62 * padSize, X = px => (px / W) * 100, Y = px => (px / H) * 100;
    if (!port) {
      const { L, R } = sideW(), by = H - bh * 0.75, c1 = L / 2 - (bw + 8) / 2, c2 = L / 2 + (bw + 8) / 2;
      if (!two) return { '0-left': [X(c1), Y(by)], '0-right': [X(c2), Y(by)], '0-jump': [X(W - R / 2), Y(by - bh * 1.9)], '0-hold': [X(W - R / 2), Y(by)] };
      const ty = by - bh * 1.5;
      return { '0-left': [X(c1), Y(by)], '0-right': [X(c2), Y(by)], '0-jump': [X(c1), Y(ty)], '0-hold': [X(c2), Y(ty)],
        '1-left': [X(W - L + c1), Y(by)], '1-right': [X(W - L + c2), Y(by)], '1-jump': [X(W - L + c2), Y(ty)], '1-hold': [X(W - L + c1), Y(ty)] };
    }
    if (!two) {
      const by = H - bh * 0.9, lx = bw * 0.75 + 8;
      return { '0-left': [X(lx), Y(by)], '0-right': [X(lx + bw + 8), Y(by)], '0-jump': [X(W - bw * 0.75 - 8), Y(by - bh * 1.9)], '0-hold': [X(W - bw * 0.75 - 8), Y(by)] };
    }
    const by = H - bh * 0.8, gap = bw + 6;
    return { '0-left': [X(bw * 0.6), Y(by)], '0-right': [X(bw * 0.6 + gap), Y(by)], '0-jump': [X(bw * 0.6 + gap * 2.2), Y(by - bh * 1.75)], '0-hold': [X(bw * 0.6 + gap * 2.2), Y(by)],
      '1-left': [X(W - bw * 0.6 - gap * 2.2), Y(by)], '1-right': [X(W - bw * 0.6 - gap * 1.2), Y(by)], '1-jump': [X(W - bw * 0.6), Y(by - bh * 1.75)], '1-hold': [X(W - bw * 0.6), Y(by)] };
  }
  { const v = store.get('padV', 0); if (v < 3) { store.set('pad', {}); store.set('padV', 3); } } // 예전 기본 배치로 저장된 값은 새 기본값으로
  const padPos = () => ({ ...padDefaults(), ...(store.get('pad', {})[padKey()] || {}) });
  function buildTouch() {
    const el = $('touch');
    document.body.classList.toggle('touch', isTouch);
    if (!isTouch || screen !== 'game') { el.hidden = true; return; }
    el.hidden = false; el.classList.toggle('edit', editPad);
    const pos = padPos(), players = mode === 'local' ? [0, 1] : [0];
    el.style.setProperty('--pad', padSize);
    const canPull = mode !== 'solo' && !race && !party && !(level && level.custom && mode === 'solo');
    el.innerHTML = players.flatMap(p => ['left', 'right', 'jump', ...(canPull ? ['hold'] : [])].map(k => {
      const [x, y] = pos[p + '-' + k];
      return `<button data-p="${p}" data-k="${k}" class="k-${k} p${p}" style="left:${x}%;top:${y}%" aria-label="${p + 1}P ${NAME[k]}">${ICON[k]}${mode === 'local' ? `<em>${p + 1}P</em>` : ''}</button>`;
    })).join('') + (editPad ? `<div class="padbar"><span>버튼을 끌어서 옮기세요</span><input type="range" id="padSize" min="70" max="140" value="${Math.round(padSize * 100)}" aria-label="버튼 크기"><button id="padReset">기본값</button><button id="padDone">완료</button></div>` : '');
    if (editPad) {
      $('padDone').onclick = () => { editPad = false; buildTouch(); if (paused) setPause(true); };
      $('padReset').onclick = () => { const all = store.get('pad', {}); delete all[padKey()]; store.set('pad', all); buildTouch(); };
      $('padSize').oninput = e => { padSize = e.target.value / 100; store.set('padSize', padSize); el.style.setProperty('--pad', padSize); };
      $('padSize').onchange = () => buildTouch();
    }
    fit();
  }
  function openPadEdit() { editPad = true; overlay(null); buildTouch(); }
  const press = (v, d) => { tCount[v.p][v.k] = Math.max(0, (tCount[v.p][v.k] || 0) + d); v.el.classList.toggle('on', tCount[v.p][v.k] > 0); };
  const touchEl = $('touch');
  touchEl.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    e.preventDefault(); Sfx.ensure();
    try { b.setPointerCapture(e.pointerId); } catch (x) {}
    if (editPad) { ptr.set(e.pointerId, { drag: b }); b.classList.add('on'); return; }
    const v = { p: +b.dataset.p, k: b.dataset.k, el: b }; ptr.set(e.pointerId, v); press(v, 1);
  });
  touchEl.addEventListener('pointermove', e => {
    const v = ptr.get(e.pointerId); if (!v) return;
    if (v.drag) { // 위치 조정
      const x = Math.max(3, Math.min(97, e.clientX / innerWidth * 100)), y = Math.max(5, Math.min(97, e.clientY / innerHeight * 100));
      v.drag.style.left = x + '%'; v.drag.style.top = y + '%'; v.pos = [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
      return;
    }
    if (v.k !== 'left' && v.k !== 'right') return;
    const hit = document.elementFromPoint(e.clientX, e.clientY), b = hit && hit.closest && hit.closest('[data-k]');
    if (b && b !== v.el && +b.dataset.p === v.p && (b.dataset.k === 'left' || b.dataset.k === 'right')) { press(v, -1); v.k = b.dataset.k; v.el = b; press(v, 1); }
  });
  const release = e => {
    const v = ptr.get(e.pointerId); if (!v) return;
    ptr.delete(e.pointerId);
    if (v.drag) {
      v.drag.classList.remove('on');
      if (v.pos) { const all = store.get('pad', {}), k = padKey(); all[k] = { ...(all[k] || {}), [v.drag.dataset.p + '-' + v.drag.dataset.k]: v.pos }; store.set('pad', all); }
      return;
    }
    press(v, -1);
  };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => touchEl.addEventListener(n, release));
  touchEl.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('touchstart', () => { if (!isTouch) { isTouch = true; if (screen === 'game') buildTouch(); $('gFull').hidden = !document.fullscreenEnabled; } }, { passive: true });

  // ── 화면 크기: 휴대폰은 버튼이 화면 위에 떠 있어서 게임 화면을 최대한 크게 ──
  function fit() {
    if (screen !== 'game') return;
    const portrait = isTouch && innerHeight > innerWidth, land = isTouch && !portrait;
    document.body.classList.toggle('t-land', land); document.body.classList.toggle('t-port', portrait);
    const bar = $('bar').offsetHeight, side = land ? sideW() : { L: 0, R: 0 };
    const aw = innerWidth - (isTouch ? side.L + side.R : 8), ah = Math.max(140, innerHeight - bar - (portrait ? Math.round(innerHeight * 0.24) : isTouch ? 2 : 8));
    let w = Math.floor(Math.min(aw, ah * 960 / 544)), h = Math.floor(w * 544 / 960);
    // 가로: 게임 화면을 버튼 사이 빈 곳 가운데로
    $('stage').style.transform = land ? `translateX(${Math.round(side.L + (aw - w) / 2 - (innerWidth - w) / 2)}px)` : '';
    // 세로 화면: 위아래로 키우고 카메라가 캐릭터를 따라감
    if (portrait) { w = Math.floor(aw); h = Math.floor(Math.min(ah, w * 1.35)); }
    R.setView(portrait ? 544 * w / h : 960);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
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
  $('gBack').onclick = () => (resultShown ? backFromGame() : setPause(!paused)); $('gHint').onclick = showHint;
  $('setBtn').onclick = openSettings; $('setClose').onclick = closeSettings;
  $('selBack').onclick = () => leave();
  $('levels').addEventListener('click', e => { const b = e.target.closest('[data-lv]'); if (b && !b.disabled) startLevel(+b.dataset.lv); });
  $('waitLeave').onclick = () => leave();
  $('copy').onclick = () => { try { navigator.clipboard.writeText(roomCode).then(() => ($('copy').textContent = '복사됨!')).catch(() => {}); } catch (e) {} };
  $('gFull').hidden = !(isTouch && document.fullscreenEnabled);
  $('gFull').onclick = () => {
    const d = document.documentElement;
    if (document.fullscreenElement) return document.exitFullscreen().catch(() => {});
    d.requestFullscreen().then(() => { try { window.screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} setTimeout(fit, 300); }).catch(() => {});
  };

  // ── 온라인 (WebRTC P2P, 방장이 물리 계산, 최대 4명) ──
  const MAXP = 4;
  let peer = null, conn = null, roomCode = '', lastRecv = 0, pingMs = 0, pending = [], snaps = [];
  let reconnectTries = 0, reconnectTimer = null, everConnected = false, hostOpen = false, hostTries = 0;
  // 중계: 직접 연결이 안 되면 Supabase 실시간 채널로 대신 (방장은 항상 둘 다 받아 줌)
  let useRelay = false, relayHub = null;
  const dial = () => (useRelay && window.RopeRelay ? RopeRelay.connect(targetId) : peer && !peer.destroyed ? peer.connect(targetId, CONN_OPTS) : null);
  let guests = [], myPidx = 1, netNames = [], netColors = [];
  const uid = (() => { try { let u = sessionStorage.getItem('jul.uid'); if (!u) { u = Math.random().toString(36).slice(2, 10); sessionStorage.setItem('jul.uid', u); } return u; } catch (e) { return Math.random().toString(36).slice(2, 10); } })();
  const liveGuests = () => guests.filter(g => g.c && g.c.open);
  const sendTo = (g, m) => { if (g && g.c && g.c.open) try { g.c.send(m); } catch (e) {} };
  const send = m => { if (mode === 'host') guests.forEach(g => sendTo(g, m)); else if (conn && conn.open) try { conn.send(m); } catch (e) {} };
  // 빠른 통로: 순서를 지키지 않고 다시 보내지도 않는 데이터 채널 (위치·입력 전용). 늦은 정보는 버리는 게 더 나아서.
  // 안 열렸으면 보통 연결로 보냄
  function addFast(c, onMsg) {
    try {
      const pc = c.peerConnection; if (!pc || c._fast) return;
      const ch = pc.createDataChannel('fast', { negotiated: true, id: 1000, ordered: false, maxRetransmits: 0 });
      ch.onmessage = e => { let d = null; try { d = JSON.parse(e.data); } catch (er) {} if (d && typeof d === 'object') onMsg(d); };
      c._fast = ch;
    } catch (e) {}
  }
  const fastSend = (c, m) => { const ch = c && c._fast; if (ch && ch.readyState === 'open') { try { ch.send(JSON.stringify(m)); return; } catch (e) {} } if (c && c.open) try { c.send(m); } catch (e) {} };
  // 참가자 미리 움직이기: 방장 답을 기다리지 않고 내 입력으로 바로 움직이고, 방장 상태가 오면 맞춰서 다시 계산
  let predQ = 0, predHist = [], predKi = [], predOn = false, predOff = [], lastSnapQ = 0, hostInp = [];
  const predicting = () => mode === 'guest' && predOn && s && myPidx >= 0 && myPidx < s.players.length;
  const predInputs = k => s.players.map((_, i) => (i === myPidx ? k : unpack(predKi[i] | 0)));
  const validColor = c => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : null);
  // 방장: 이번 판에 참여 중인 사람이 끊겼거나 아무도 없으면 멈춤
  const netPaused = () => mode === 'host' && (!liveGuests().length || guests.some(g => g.pidx > 0 && s && g.pidx < s.players.length && !(g.c && g.c.open)));
  // 판을 시작할 때 들어와 있는 사람에게 2P, 3P, 4P를 정해 줌
  function assignPlayers(max = MAXP) {
    guests = guests.filter(g => g.c && g.c.open);
    guests.forEach((g, k) => { g.pidx = k + 1 < max ? k + 1 : -1; sendTo(g, { t: 'slot', i: g.pidx }); });
    shareRoster();
    return Math.min(max, 1 + guests.length);
  }
  function shareRoster() {
    if (mode !== 'host') return;
    const n = [nick], c = [colors[0]];
    guests.forEach(g => { if (g.pidx > 0) { n[g.pidx] = g.name; c[g.pidx] = g.color || null; } });
    netNames = n; netColors = c;
    send({ t: 'roster', n, c }); applyColors(); roomBeat();
  }
  function checkNet() {
    if (mode !== 'host') return;
    const missing = guests.filter(g => g.pidx > 0 && s && screen === 'game' && g.pidx < s.players.length && !(g.c && g.c.open));
    if (missing.length) notice(`${missing.map(g => g.name).join(', ')} 연결이 끊겼어요 · 같은 방으로 다시 들어오면 이어서 해요`, [['빼고 계속', dropMissing], ['나가기', () => leave()]]);
    else if (!liveGuests().length && screen !== 'wait') notice(`친구가 모두 나갔어요 · ${isPublic ? '공개 방' : '코드 ' + roomCode}으로 다시 들어올 수 있어요`, [['나가기', () => leave()]]);
    else notice(null);
  }
  function dropMissing() {
    guests = guests.filter(g => g.c && g.c.open); notice(null);
    if (!guests.length) return checkNet();
    if (screen === 'game' && level) { if (race || party) { race = null; party = null; openSelect(); } else enterLevel(level, index); }
  }
  function onHostData(c, d) {
    if (!d || typeof d !== 'object') return;
    let g = guests.find(x => x.c === c);
    if (!g) {
      if (d.t !== 'hi') return;
      if (d.v !== VERSION) { try { c.send({ t: 'bye', why: 'ver' }); } catch (e) {} return void setTimeout(() => c.close(), 300); }
      g = guests.find(x => x.uid && x.uid === d.uid);
      if (g) { if (g.c && g.c !== c) try { g.c.close(); } catch (e) {} g.c = c; }
      else {
        if (liveGuests().length >= MAXP - 1) { try { c.send({ t: 'full' }); } catch (e) {} return void setTimeout(() => c.close(), 400); }
        g = { c, uid: String(d.uid || ''), pidx: -1 }; guests.push(g);
      }
      g.name = cleanNick(d.name) || '친구'; g.last = Date.now(); g.input = {};
      sendTo(g, { t: 'hi', v: VERSION, name: nick });
      return onGuestJoined(g);
    }
    g.last = Date.now();
    switch (d.t) {
      case 'ping': sendTo(g, { t: 'pong', ts: d.ts }); break;
      case 'pong': g.ping = Date.now() - d.ts; break;
      case 'bye': hostLost(c); break;
      case 'i': { const q = d.q | 0; if (!q || !g.q || q > g.q || q < g.q - 300) { g.input = unpack(d.k | 0); if (q) g.q = q; } break; }
      case 'retry': retry(); break;
      case 'col': g.color = validColor(d.c); shareRoster(); break;
      case 'mark': if (isFinite(d.x) && isFinite(d.y) && g.pidx >= 0) { R.mark(+d.x, +d.y, g.pidx); Sfx.play('ping'); guests.forEach(o => o !== g && sendTo(o, { t: 'mark', x: +d.x, y: +d.y, i: g.pidx })); } break;
    }
  }
  function onGuestJoined(g) {
    lastRecv = Date.now();
    const back = screen === 'game' && s && g.pidx > 0 && g.pidx < s.players.length;
    if (!back) toast(`👋 ${g.name} 님이 들어왔어요`);
    if (screen === 'wait') { openSelect(); return shareRoster(); }
    if (screen === 'select') { sendTo(g, { t: 'sel' }); shareRoster(); openSelect(); return checkNet(); }
    if (!back) { g.pidx = -1; toast(`${g.name} 님은 다음 방부터 같이 해요`); }
    sendTo(g, { t: 'slot', i: g.pidx });
    if (level && level.custom) sendTo(g, { t: 'lvl', code: lvCode(level) });
    shareRoster(); sendSnap(); checkNet();
  }
  function hostLost(c) {
    const g = guests.find(x => x.c === c); if (!g) return;
    g.c = null; try { c.close(); } catch (e) {}
    const playing = screen === 'game' && s && g.pidx > 0 && g.pidx < s.players.length;
    if (!playing) { guests = guests.filter(x => x !== g); toast(`${g.name} 님이 나갔어요`); }
    shareRoster(); checkNet();
    if (screen === 'select') openSelect();
  }
  let snapQ = 0;
  const sendSnap = () => {
    if (!s) return;
    if (pending.length) { send({ t: 'ev', ev: pending }); pending = []; } // 소리·효과는 꼭 가야 해서 보통 연결로
    const ak = [], ki = s.players.map((_, i) => hostInp[i] | 0);
    guests.forEach(g => { if (g.pidx > 0) { ak[g.pidx] = g.q | 0; ki[g.pidx] = pack(g.input || {}); } });
    const m = { t: 's', q: ++snapQ, i: index, st: Engine.snap(s), ak, ki, pz: netPaused() || resultShown ? 1 : 0, cu: level && level.custom ? 1 : 0, pm: party ? [party.round, party.score, party.mini] : 0, rc: race ? 1 : 0, sc: race ? race.score : null, rd: race ? race.round : 0 };
    guests.forEach(g => fastSend(g.c, m));
  };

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
      if (mode === 'host' && hostOpen) { if (!liveGuests().length) notice('온라인 서버와 연결이 불안정해요 · 다시 연결 중...', [['나가기', () => leave()]]); return; }
      return leave('온라인 서버에 연결할 수 없어요. 인터넷 연결을 확인하세요');
    }
    if (!online()) leave('연결 오류가 났어요 (' + type + ')');
  }
  function genCode() { return Array.from({ length: 5 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join(''); }
  // 공개 방: 정해진 번호(슬롯) 아이디를 차지해서 열고, 목록은 슬롯마다 잠깐 접속해 정보를 물어봄
  const PUB_SLOTS = 12, pubId = n => PREFIX + 'pub-' + n;
  let isPublic = false, targetId = '', partnerName = '';
  const ADJ = ['용감한', '재빠른', '졸린', '신난', '배고픈', '반짝이는', '수줍은', '씩씩한', '느긋한', '엉뚱한'];
  const ANI = ['도마뱀', '고양이', '펭귄', '여우', '수달', '판다', '토끼', '다람쥐', '고슴도치', '부엉이'];
  let nick = store.get('nick', '') || `${ADJ[Math.random() * 10 | 0]} ${ANI[Math.random() * 10 | 0]}`;
  const cleanNick = t => String(t || '').replace(/[<>&"]/g, '').trim().slice(0, 12);
  function roomInfo() { return { t: 'info', v: VERSION, name: nick, n: 1 + liveGuests().length, max: MAXP, lv: screen === 'game' && level ? index + 1 : 0 }; }
  // 공개 방 목록 서버: 방장이 8초마다 '아직 열려 있어요'를 알림
  let roomSecret = '', beatTimer = null;
  const roomBeat = () => { if (mode !== 'host' || !isPublic || !hostOpen) return; const i = roomInfo(); rpc('rope_room_beat', { p_peer: pubId(hostTries), p_secret: roomSecret, p_name: nick, p_n: i.n, p_max: i.max, p_lv: i.lv, p_v: VERSION }).catch(() => {}); };
  const roomClose = keep => { clearInterval(beatTimer); beatTimer = null; if (!roomSecret) return; const body = JSON.stringify({ p_peer: pubId(hostTries), p_secret: roomSecret }); roomSecret = '';
    try { fetch(SB + 'rpc/rope_room_close', { method: 'POST', keepalive: !!keep, headers: { apikey: SBKEY, Authorization: 'Bearer ' + SBKEY, 'Content-Type': 'application/json' }, body }).catch(() => {}); } catch (e) {} };
  function hostRoom(tries = 0, pub = false) {
    if (!iceDone) { showWait('준비 중...'); iceReady.then(() => hostRoom(tries, pub)); return; }
    if (tries === 0) { leave(); closeLobbyPeer(); }
    if (pub && tries >= PUB_SLOTS) return leave('공개 방 자리가 모두 찼어요. 잠시 후 다시 시도하세요');
    mode = 'host'; hostTries = tries; hostOpen = false; isPublic = pub;
    roomCode = pub ? '공개 ' + (tries + 1) + '번' : genCode();
    const p = makePeer(pub ? pubId(tries) : PREFIX + roomCode); if (!p) { mode = null; return; }
    status('방 만드는 중...'); showWait('방 만드는 중...');
    const to = setTimeout(() => { if (p === peer && !hostOpen) leave('온라인 서버가 응답하지 않아요. 잠시 후 다시 시도하세요'); }, 12000);
    p.on('open', () => {
      clearTimeout(to);
      if (!hostOpen) { hostOpen = true; status('');
        if (relayHub) relayHub.close(); relayHub = window.RopeRelay ? RopeRelay.host(p.id, onIncoming) : null;
        if (pub) { roomSecret = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); roomBeat(); clearInterval(beatTimer); beatTimer = setInterval(roomBeat, 8000); } showWait(pub ? `공개 방(${roomCode})을 열었어요 · 누구나 들어올 수 있어요` : '친구에게 방 코드를 알려주세요', pub ? null : roomCode); }
      else checkNet();
    });
    p.on('connection', onIncoming);
  }
  function onIncoming(c) {
    if (mode !== 'host') { try { c.close(); } catch (e) {} return; }
    if (c.metadata && c.metadata.probe) { c.on('open', () => { try { c.send(roomInfo()); } catch (e) {} setTimeout(() => { try { c.close(); } catch (e) {} }, 300); }); return; }
    c.on('data', d => onHostData(c, d));
    c.on('open', () => addFast(c, d => onHostData(c, d)));
    c.on('close', () => hostLost(c));
    c.on('error', () => hostLost(c));
  }
  function joinRoom() {
    const code = $('code').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 5) return status('방 코드 5자리를 입력하세요', true);
    joinTarget(PREFIX + code, code);
  }
  function joinTarget(id, label) {
    if (!iceDone) { showWait('준비 중...'); iceReady.then(() => joinTarget(id, label)); return; }
    leave(); closeLobbyPeer(); Sfx.ensure();
    mode = 'guest'; roomCode = label; targetId = id; everConnected = false; useRelay = false;
    const p = makePeer(); if (!p) { mode = null; return; }
    showWait('접속 중...');
    const to = setTimeout(() => { if (p === peer && !p.open) leave('온라인 서버가 응답하지 않아요. 잠시 후 다시 시도하세요'); }, 12000);
    p.on('open', () => { clearTimeout(to); if (mode === 'guest' && !everConnected && !(conn && conn.open)) attach(dial()); });
  }

  // ── 공개 방 목록 ──
  let lobbyPeer = null, lobbyRooms = [];
  function closeLobbyPeer() { const p = lobbyPeer; lobbyPeer = null; if (p) setTimeout(() => { try { p.destroy(); } catch (e) {} }, 100); }
  function openLobby() { leave(); showScreen('lobby'); $('nickShow').textContent = nick; scanRooms(); }
  // 목록 서버에서 먼저 받아 오고, 안 되면 예전 방식(방마다 직접 물어보기)으로
  function scanRooms(cb) {
    closeLobbyPeer();
    const my = ++scanId;
    $('lobbyStatus').textContent = '공개 방을 찾는 중...'; $('rooms').innerHTML = '<div class="dots"><i></i><i></i><i></i></div>';
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000);
    fetch(SB + 'rpc/rope_room_list', { method: 'POST', signal: ctl.signal, headers: { apikey: SBKEY, Authorization: 'Bearer ' + SBKEY, 'Content-Type': 'application/json' }, body: '{}' })
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(list => {
        clearTimeout(t); if (my !== scanId || screen !== 'lobby' && !cb) return;
        lobbyRooms = (Array.isArray(list) ? list : []).map(r => { const m = /pub-(\d+)$/.exec(r.peer || ''); return m ? { n: +m[1], name: cleanNick(r.name) || '이름 없음', players: r.n | 0, max: r.max | 0 || 2, lv: r.lv | 0, old: r.v !== VERSION } : null; })
          .filter(Boolean).sort((a, b) => a.players - b.players || a.n - b.n);
        renderRooms(); if (cb) cb(lobbyRooms);
      })
      .catch(() => { clearTimeout(t); if (my === scanId) probeRooms(cb); });
  }
  let scanId = 0;
  function probeRooms(cb) {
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
    const gone = new Set(), slots = {};
    p.on('error', e => {
      if (e && e.type === 'peer-unavailable') { const m = /pub-(\d+)/.exec(e.message || ''); if (m) { gone.add(+m[1]); if (slots[m[1]]) slots[m[1]](); } return; }
      if (p === lobbyPeer && !done) { done = true; $('lobbyStatus').textContent = '온라인 서버에 연결할 수 없어요. 인터넷을 확인하세요'; $('rooms').innerHTML = ''; }
    });
    p.on('open', () => {
      let left = PUB_SLOTS;
      for (let n = 0; n < PUB_SLOTS; n++) {
        let c, ended = false;
        const end = () => { if (ended) return; ended = true; if (--left === 0) finish(); };
        slots[n] = end;
        try { c = p.connect(pubId(n), { reliable: true, serialization: 'json', metadata: { probe: 1 } }); } catch (e) { end(); continue; }
        c.on('data', d => {
          if (d && d.t === 'info') { const i = found.findIndex(r => r.n === n); const r = { n, name: cleanNick(d.name) || '이름 없음', players: d.n | 0, max: d.max | 0 || 2, lv: d.lv | 0, old: d.v !== VERSION }; if (i >= 0) found[i] = r; else found.push(r); if (!done) { lobbyRooms = found.slice(); renderRooms(true); } }
          try { c.close(); } catch (e) {} end();
        });
        c.on('error', end);
        // 3초 안에 '없는 방'이라는 답이 없으면 방이 있는 것 (연결이 느려도 목록에 보여 줌)
        setTimeout(() => { if (!gone.has(n) && !found.some(r => r.n === n)) { found.push({ n, name: '공개 ' + (n + 1) + '번 방', players: 0, max: 0, lv: 0, old: false, unknown: true }); if (!done) { lobbyRooms = found.slice(); renderRooms(true); } } }, 3000);
        setTimeout(end, 9000);
      }
    });
    setTimeout(finish, 10000);
  }
  const canJoin = r => r.unknown || (r.players < r.max && !r.old);
  function renderRooms(scanning) {
    const open = lobbyRooms.filter(canJoin).length;
    $('lobbyStatus').textContent = lobbyRooms.length ? `공개 방 ${lobbyRooms.length}개 · 들어갈 수 있는 방 ${open}개${scanning ? ' · 더 찾는 중...' : ''}` : '';
    if (scanning && !lobbyRooms.length) return;
    $('rooms').innerHTML = lobbyRooms.length ? lobbyRooms.map(r => `<div class="room"><div><b>${esc(r.name)}</b><small>${r.unknown ? '정보를 불러오지 못했지만 들어갈 수 있어요' : r.old ? '게임 버전이 달라요' : r.lv ? r.lv + '번 방 진행 중' : '대기 중'}</small></div><span>${r.unknown ? '?' : r.players + '/' + r.max}</span><button data-join="${r.n}" ${canJoin(r) ? '' : 'disabled'}>${!r.unknown && r.players >= r.max ? '꽉 참' : '참가'}</button></div>`).join('')
      : '<p class="mut">열린 공개 방이 없어요.<br>⚡ 빠른 매칭을 누르면 방을 만들고 다른 사람을 기다려요.</p>';
  }
  function quickMatch() {
    $('lobbyStatus').textContent = '빈자리가 있는 방을 찾는 중...';
    scanRooms(rooms => { const r = rooms.find(x => !x.unknown && x.players < x.max && !x.old) || rooms.find(x => x.unknown); if (r) joinTarget(pubId(r.n), '공개 ' + (r.n + 1) + '번'); else hostRoom(0, true); });
  }
  $('openLobby').onclick = () => { Sfx.ensure(); openLobby(); };
  $('lobbyBack').onclick = () => { closeLobbyPeer(); showScreen('menu'); };
  $('lobbyRefresh').onclick = () => scanRooms();
  $('quick').onclick = quickMatch;
  $('pubHost').onclick = () => hostRoom(0, true);
  $('rooms').onclick = e => { const b = e.target.closest('[data-join]'); if (b && !b.disabled) stat('publicJoin') || joinTarget(pubId(+b.dataset.join), '공개 ' + (+b.dataset.join + 1) + '번'); };
  $('nickEdit').onclick = () => { $('account').hidden = false; renderAcct(); setTimeout(() => { try { $('nick').focus(); $('nick').select(); } catch (e) {} }, 50); };
  function attach(c) {
    if (!c) return;
    if (conn && conn !== c) { const old = conn; conn = null; try { old.close(); } catch (e) {} }
    conn = c;
    const to = setTimeout(() => { if (conn === c && !c.open) lostConn(); }, c.relay ? 12000 : 7000);
    c.on('open', () => {
      clearTimeout(to); if (conn !== c) return; lastRecv = Date.now(); reconnectTries = 0; lastSnapQ = 0;
      addFast(c, d => { if (conn !== c) return; lastRecv = Date.now(); onData(d); });
      send({ t: 'hi', v: VERSION, name: nick, uid }); onConnected();
    });
    c.on('data', d => { if (conn !== c || !d || typeof d !== 'object') return; lastRecv = Date.now(); onData(d); });
    c.on('close', () => { if (conn === c) lostConn(); });
    c.on('error', () => { if (conn === c) lostConn(); });
  }
  function onConnected() {
    notice(null); clearTimeout(reconnectTimer); send({ t: 'col', c: colors[0] });
    everConnected = true; status('');
    if (screen !== 'game') showWait('방장이 방을 고르는 중...');
  }
  function lostConn() {
    const c = conn; conn = null;
    if (c) try { c.close(); } catch (e) {}
    if (mode === 'guest') {
      if (!everConnected) {
        if (!useRelay && window.RopeRelay) { useRelay = true; showWait('직접 연결이 안 돼서 중계 서버로 연결 중...'); return attach(dial()); }
        return leave('연결하지 못했어요. 잠시 후 다시 시도해 보세요');
      }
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
      if (useRelay) { attach(dial()); return; }
      if (!peer || peer.destroyed) { const p = makePeer(); if (!p) return leave(); p.on('open', () => { if (mode === 'guest' && !(conn && conn.open)) attach(dial()); }); reconnectTimer = setTimeout(guestReconnect, 8000); return; }
      if (peer.disconnected) { try { peer.reconnect(); } catch (e) {} reconnectTimer = setTimeout(guestReconnect, 3000); return; }
      attach(dial());
    }, 1500);
  }
  function onData(d) {
    switch (d.t) {
      case 'hi': if (d.v !== VERSION) leave('게임 버전이 달라요. 모두 새로고침해 주세요'); else partnerName = cleanNick(d.name); break;
      case 'slot': myPidx = d.i | 0; if (myPidx < 0) toast('다음 방부터 같이 해요 · 지금은 구경 중'); break;
      case 'roster': netNames = (d.n || []).map(cleanNick); netColors = (d.c || []).map(validColor); applyColors(); break;
      case 'ping': send({ t: 'pong', ts: d.ts }); break;
      case 'pong': pingMs = Date.now() - d.ts; break;
      case 'full': leave('방이 이미 꽉 찼어요'); break;
      case 'bye': leave(d.why === 'ver' ? '게임 버전이 달라요. 모두 새로고침해 주세요' : '방장이 방을 닫았어요'); break;
      case 'lvl': if (mode === 'guest') { try { const d = Editor.decode(d0code(d)); customLevel = { name: d.name, hint: '방장이 만든 맵', par: 60, rows: d.rows.map(r => r.join('')), custom: true, tier: '내 맵' }; } catch (e) { customLevel = null; } } break;
      case 'mark': if (isFinite(d.x) && isFinite(d.y)) { R.mark(+d.x, +d.y, d.i | 0); Sfx.play('ping'); } break;
      case 'sel': if (mode === 'guest') { s = null; overlay(null); showWait('방장이 방을 고르는 중...'); } break;
      case 's': if (d.q && d.q <= lastSnapQ && lastSnapQ - d.q < 600) break; lastSnapQ = d.q | 0; onSnap(d); break;
      case 'ev': for (const e of d.ev || []) fx(e); break;
    }
  }
  function onSnap(d) {
    const lv = d.pm ? LEVELS.mini[d.pm[2]] : d.cu ? customLevel : (d.rc ? LEVELS.solo : LEVELS.coop)[d.i];
    if (!lv || !d.st) return;
    if (d.rc) { race = race || { n: 2, score: [0, 0], round: 0, used: [] }; race.score = d.sc || race.score; race.n = race.score.length; } else race = null;
    if (d.pm) { const nr = !party || party.round !== d.pm[0]; party = party || { n: 2, order: [], score: [0, 0] }; party.score = d.pm[1]; party.n = party.score.length; party.mini = d.pm[2]; if (nr) { party.round = d.pm[0]; s = null; } } else party = null;
    if (!s || d.i !== index || screen !== 'game' || !!s.race !== (!!d.rc || (!!d.pm && d.pm[2] !== 'tug')) || (s.mini || null) !== (d.pm ? d.pm[2] : null) || s.players.length !== d.st.p.length || (d.cu ? level !== lv : level && level.custom) || (race && race.round !== d.rd)) {
      if (race) race.round = d.rd;
      index = d.i; level = lv; s = Engine.load(level, { race: !!d.rc, mini: d.pm ? d.pm[2] : null, players: d.st.p.length }); R.setLevel(s); snaps = []; applyColors();
      resultShown = false; overlay(null); showScreen('game'); buildTouch(); showHint();
    }
    snaps.push({ at: performance.now(), st: d.st }); if (snaps.length > 8) snaps.shift();
    for (const e of d.ev || []) fx(e);
    predKi = d.ki || []; predOn = !!d.ak && !d.pz && !d.st.w;
    if (predicting()) { // 방장 상태로 맞추고, 방장이 아직 못 받은 내 입력만큼 다시 움직임
      const before = s.players.map(p => [p.x, p.y]);
      Engine.apply(s, d.st); Engine.placeMovers(s, s.tick);
      const ack = d.ak[myPidx] | 0;
      for (const h of predHist.filter(h => h.q > ack).slice(-40)) Engine.step(s, predInputs(h.k));
      s.players.forEach((p, i) => {
        const o = predOff[i] || [0, 0], dx = o[0] + before[i][0] - p.x, dy = o[1] + before[i][1] - p.y;
        predOff[i] = Math.hypot(dx, dy) > 90 ? [0, 0] : [dx, dy]; // 조금 어긋나면 부드럽게, 많이 어긋나면 바로
      });
    }
    if (d.st.w && !resultShown) { Engine.apply(s, d.st); resultShown = true; if (!race && !party) onClear(); setTimeout(() => { if (s && s.won && mode === 'guest') showResult(); }, 1000); }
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
    send({ t: 'bye' }); roomClose();
    const p = peer, c = conn, gs = guests, hub = relayHub; conn = null; peer = null; guests = []; relayHub = null; useRelay = false;
    if (hub) setTimeout(() => hub.close(), 250);
    setTimeout(() => { try { c && c.close(); } catch (e) {} gs.forEach(g => { try { g.c && g.c.close(); } catch (e) {} }); try { p && p.destroy(); } catch (e) {} }, 200);
    speed = null; race = null; party = null; mode = null; s = null; level = null; resultShown = false; paused = false; snaps = []; pending = []; myPidx = 1; predOn = false; predHist = []; predOff = []; lastSnapQ = 0; hostInp = []; netNames = []; netColors = [];
    everConnected = false; hostOpen = false; reconnectTries = 0; pingMs = 0; isPublic = false; partnerName = '';
    notice(null); overlay(null); showScreen('menu'); status(msg || '', !!msg);
  }
  $('host').onclick = () => { Sfx.ensure(); hostRoom(0); };
  $('join').onclick = joinRoom;
  addEventListener('pagehide', () => { send({ t: 'bye' }); roomClose(true); });
  setInterval(() => {
    if (mode === 'host') {
      for (const g of liveGuests()) { sendTo(g, { t: 'ping', ts: Date.now() }); if (Date.now() - g.last > 7000) hostLost(g.c); }
      pingMs = Math.max(0, ...liveGuests().map(g => g.ping || 0));
      return;
    }
    if (!conn || !conn.open) return;
    send({ t: 'ping', ts: Date.now() });
    if (Date.now() - lastRecv > 7000) lostConn();
  }, 1000);

  // ── 설정: 소리 크기, 캐릭터 색, 키 ──
  const SWATCH = ['#4aa3ff', '#ff8fc8', '#7bd88f', '#ffd166', '#ff6b6b', '#c792ea', '#4ecdc4', '#ff9f43', '#f5f5f5', '#8d99ae'];
  const KEYNAME = c => ({ ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: '스페이스', ShiftLeft: '왼Shift', ShiftRight: '오른Shift', ControlLeft: '왼Ctrl', ControlRight: '오른Ctrl', Enter: 'Enter' }[c] || c.replace(/^Key|^Digit|^Numpad/, ''));
  const ACT = { left: '왼쪽', right: '오른쪽', jump: '점프', hold: '끌어당기기' };
  let binding = null, settingsFromPause = false;
  function renderSettings() {
    $('volSfx').value = Math.round(Sfx.volume * 100);
    $('volSfxVal').textContent = Math.round(Sfx.volume * 100) + '%';
    $('volMus').value = Math.round(Music.volume * 100); $('volMusVal').textContent = Math.round(Music.volume * 100) + '%';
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
  $('volMus').oninput = e => { Music.setVolume(e.target.value / 100); $('volMusVal').textContent = e.target.value + '%'; };
  $('colors').onclick = e => {
    const b = e.target.closest('[data-ci]'); if (!b) return;
    colors[+b.dataset.ci] = b.dataset.c || null; store.set('colors', colors); applyColors(); renderSettings();
    if (+b.dataset.ci === 0) { if (mode === 'host') shareRoster(); else send({ t: 'col', c: colors[0] }); }
  };
  $('keytable').onclick = e => { const b = e.target.closest('[data-bp]'); if (b) { binding = { p: b.dataset.bp, k: b.dataset.bk }; renderSettings(); } };
  $('keyReset').onclick = () => { Object.assign(P1, DEF_KEYS.p1); Object.assign(P2, DEF_KEYS.p2); store.set('keys', { p1: P1, p2: P2 }); binding = null; renderSettings(); };

  // ── 핑: 화면을 누르거나 Q → 그 자리에 "!" 표시 (온라인이면 친구에게도) ──
  function placeMark(x, y) {
    if (!s) return;
    R.mark(x, y, myIdx()); Sfx.play('ping'); stat('pings');
    send({ t: 'mark', x: Math.round(x), y: Math.round(y) });
  }
  cv.addEventListener('pointerdown', e => {
    if (screen !== 'game' || !s || !(mode === 'host' || mode === 'guest')) return;
    const r = cv.getBoundingClientRect();
    placeMark(...R.toWorld(e.clientX - r.left, e.clientY - r.top, r));
  });

  // ── 온라인 랭킹 (Supabase): 방별로 이름마다 가장 빠른 기록 ──
  const SB = 'https://nkeeayhodmauifevmaga.supabase.co/rest/v1/', SBKEY = 'sb_publishable_u7M3MApb_n-h-5gAUe4rTg_fN2kj4yW';
  const sbFetch = (path, opt = {}) => {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 7000);
    return fetch(SB + path, { ...opt, signal: ctl.signal, headers: { apikey: SBKEY, Authorization: 'Bearer ' + SBKEY, 'Content-Type': 'application/json', ...(opt.headers || {}) } })
      .then(r => { clearTimeout(t); if (!r.ok) throw new Error(r.status); return r.status === 204 || r.status === 201 ? null : r.json(); });
  };
  function rankName() {
    if (mode === 'host') return netNames.filter(Boolean).join('&').slice(0, 16);
    if (mode === 'local') return (nick + ' 팀').slice(0, 16);
    return nick.slice(0, 16);
  }
  async function submitAndShowRank() {
    const lv = level, ln = listName(), time = s.time, mine = mode !== 'guest';
    let me = rankName(), note = '';
    const box = () => document.getElementById('rank');
    try {
      // 랭킹은 게임 모음 계정으로만 올려요: 이름 = 계정 아이디(협동은 '아이디 팀') → 이름이 겹치지 않음
      if (mine && time >= 30) {
        if (window.Hub && Hub.user()) {
          const r = await Hub.legacySubmit('rope-escape', time, { level_id: lv.id, mode: ln, deaths: s.deaths, star: !!s.hasStar }).catch(() => null);
          if (r) { me = r.name; if (r.reward) note = `<p class="mut">💰 +${r.reward} 골드 (게임 모음 지갑)</p>`; }
        } else note = '<p class="mut">게임 모음 계정으로 로그인하면 랭킹에 올라가요</p>';
      }
      const rows = await sbFetch(`rope_best?level_id=eq.${encodeURIComponent(lv.id)}&mode=eq.${ln}&order=time_ticks.asc,created_at.asc&limit=10&select=name,time_ticks,star`);
      if (!box() || level !== lv) return;
      box().innerHTML = `<b>🏆 이 방 랭킹</b><ol>${rows.map((r, i) => `<li class="${r.name === me ? 'me' : ''}"><span>${i + 1}</span><em>${esc(r.name)}${r.star ? ' ⭐' : ''}</em><b>${fmt(r.time_ticks)}</b></li>`).join('') || '<li>아직 기록이 없어요</li>'}</ol>${note}`;
    } catch (e) { if (box()) box().innerHTML = '<p class="mut">랭킹 서버에 연결하지 못했어요</p>'; }
  }

  // ── 맵 에디터 연결 ──
  const d0code = d => String(d.code || '');
  const lvCode = lv => { const b64 = t => btoa(String.fromCharCode(...new TextEncoder().encode(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); const flat = lv.rows.join(''); let o = '', i = 0; while (i < flat.length) { let j = i; while (j < flat.length && flat[j] === flat[i]) j++; const n = j - i; o += n > 3 ? '!' + flat[i] + n + '!' : flat[i].repeat(n); i = j; } return 'JUL1-' + b64(JSON.stringify({ n: lv.name, c: 1, r: o })); };
  Editor.init({
    store, theme: () => theme,
    show: name => { if (name === 'menu') { leave(); } else showScreen(name); },
    play: (lv, coop) => { leave(); mode = coop ? 'local' : 'solo'; fromEditor = true; playCustom(lv); },
  });
  $('editBtn').onclick = () => { fromEditor = true; Editor.open(); };
  $('mapCode').onclick = () => {
    const c = prompt('맵 코드를 붙여 넣으세요 (JUL1-로 시작)'); if (!c) return;
    try { const d = Editor.decode(c); fromEditor = false; playCustom({ name: d.name, hint: '직접 만든 맵', par: 60, rows: d.rows.map(r => r.join('')), custom: true, tier: '내 맵' }); }
    catch (e) { toast('⚠ 코드를 읽지 못했어요'); }
  };

  // ── 계정: 아이디+비밀번호로 기록 동기화 (Supabase 함수로만 접근) ──
  const SYNC_KEYS = ['progress', 'stats', 'ach', 'colors', 'keys', 'maps', 'nick', 'speed'];
  const rpc = (fn, body) => sbFetch('rpc/' + fn, { method: 'POST', body: JSON.stringify(body) });
  const raw = k => { try { const v = localStorage.getItem('jul.' + k); return v == null ? undefined : JSON.parse(v); } catch (e) { return undefined; } };
  const rawSet = (k, v) => { try { if (v === undefined) localStorage.removeItem('jul.' + k); else localStorage.setItem('jul.' + k, JSON.stringify(v)); } catch (e) {} };
  let acct = store.get('acct', null), saveTimer = null, lastSync = null;
  // 예전 방식 로그인이거나 통합 계정이 바뀌었으면 이 게임의 로그인을 푼다.
  if (acct && window.Hub && (!acct.hub || !Hub.user() || Hub.user().id !== acct.hub)) { acct = null; store.set('acct', null); }
  const localData = () => Object.fromEntries(SYNC_KEYS.map(k => [k, raw(k)]).filter(([, v]) => v !== undefined));
  // 두 기기의 기록 합치기: 더 좋은 기록·더 많은 업적을 남김
  function merge(a = {}, b = {}) {
    const out = { ...a, ...b };
    const prog = {};
    for (const ln of ['solo', 'coop']) {
      prog[ln] = {};
      for (const src of [a.progress, b.progress]) for (const [id, r] of Object.entries((src && src[ln]) || {})) {
        const o = prog[ln][id];
        prog[ln][id] = !o ? { ...r } : { stars: Math.max(o.stars || 0, r.stars || 0), timeOk: !!(o.timeOk || r.timeOk), star: !!(o.star || r.star), time: Math.min(o.time ?? Infinity, r.time ?? Infinity), deaths: Math.min(o.deaths ?? Infinity, r.deaths ?? Infinity) };
      }
    }
    out.progress = prog;
    out.stats = { ...(a.stats || {}) }; for (const [k, v] of Object.entries(b.stats || {})) out.stats[k] = Math.max(out.stats[k] || 0, v || 0);
    out.ach = { ...(b.ach || {}), ...(a.ach || {}) };
    out.speed = { ...(a.speed || {}) }; for (const [k, v] of Object.entries(b.speed || {})) out.speed[k] = Math.min(out.speed[k] ?? Infinity, v);
    const maps = [...(b.maps || [])]; for (const m of a.maps || []) if (!maps.some(x => x.name === m.name)) maps.push(m); out.maps = maps.slice(0, 50);
    return out;
  }
  function applyData(d) {
    const before = JSON.stringify(localData());
    for (const k of SYNC_KEYS) if (d[k] !== undefined) rawSet(k, d[k]);
    return before !== JSON.stringify(localData());
  }
  async function pushNow() {
    clearTimeout(saveTimer); saveTimer = null;
    if (!acct) return;
    try {
      const r = await rpc('rope_save', { p_token: acct.token, p_data: localData() });
      if (r && r.ok) { lastSync = Date.now(); renderAcct(); }
      else if (r && r.err === 'token') { acct = null; store.set('acct', null); toast('로그인이 풀렸어요. 다시 로그인해 주세요'); renderAcct(); }
    } catch (e) { renderAcct('동기화 실패 · 인터넷을 확인하세요'); }
  }
  window.__syncDirty = k => { if (acct && SYNC_KEYS.includes(k)) { clearTimeout(saveTimer); saveTimer = setTimeout(pushNow, 4000); } };
  // 통합 계정의 로그인 정보로 이 게임의 저장 계정을 받아 기록을 합친다.
  async function connect() {
    const r = await Hub.ropeEscape();
    acct = { id: r.id, name: r.name, token: r.token, hub: Hub.user().id }; store.set('acct', acct);
    const changed = applyData(merge(localData(), r.data || {}));
    await pushNow();
    if (changed) { toast(`👤 ${r.name} 계정 기록을 불러왔어요`); setTimeout(() => location.reload(), 700); }
    else { toast(`👤 ${r.name} 로그인`); renderAcct(); }
  }
  async function login(signup) {
    const id = $('acId').value.trim(), pw = $('acPw').value;
    if (!window.Hub) return renderAcct('서버에 연결하지 못했어요');
    renderAcct(signup ? '가입하는 중...' : '로그인하는 중...');
    try {
      await (signup ? Hub.signup(id, pw) : Hub.login(id, pw));
      await connect();
    } catch (e) { renderAcct(e && e.code ? e.message : '서버에 연결하지 못했어요'); }
  }
  // 예전 자체 계정 → 게임 모음 계정: 1) 확인하고 예전 데이터 받기 2) 합쳐서 저장 3) 예전 계정 지우기
  const IMPORT_OPEN = () => Date.now() < Date.parse('2027-01-15T00:00:00+09:00');
  async function importOld() {
    const id = $('imId').value.trim(), pw = $('imPw').value;
    if (!id || !pw) return renderAcct('예전 아이디와 비밀번호를 넣어 주세요');
    if (!confirm(`예전 계정 '${id}'의 기록을 지금 계정으로 옮기고, 예전 계정은 지울까요?`)) return;
    try {
      const r = await Hub.importRope(id, pw);
      if (!r || !r.ok) { renderAcct(r && r.error === 'already' ? '이미 게임 모음 계정에 연결된 계정이에요' : '예전 아이디나 비밀번호가 맞지 않아요'); if ($('imId')) $('imId').value = id; return; }
      applyData(merge(localData(), r.data || {}));
      await pushNow();
      await Hub.importRope(id, pw, true);
      toast('예전 계정의 기록을 옮겼어요'); setTimeout(() => location.reload(), 900);
    } catch (e) { renderAcct(e && e.message ? e.message : '옮기지 못했어요'); }
  }
  // 관리자만: 아직 옮기지 않은 예전 계정의 비밀번호를 새로 정해 줌 (주인이 그 비밀번호로 옮기기)
  async function addAdminBox() {
    if (!window.Hub || !Hub.resetRopePassword || !(await Hub.amAdmin())) return;
    const box = $('acBody'); if (!box || !$('imGo') || $('adBox')) return;
    const d = document.createElement('div'); d.id = 'adBox'; d.style.display = 'contents';
    d.innerHTML = `<p class="mut" style="margin-top:14px"><b>🛡 관리자: 예전 계정 비밀번호 초기화</b><br>비밀번호를 잊은 사람의 예전 아이디에 새 비밀번호를 정해 주면, 그 사람이 새 비밀번호로 기록을 옮길 수 있어요. (아직 옮기지 않은 예전 계정만)</p><input id="adId" maxlength="16" placeholder="예전 아이디" autocomplete="off" autocapitalize="none"><input id="adPw" type="text" maxlength="64" placeholder="새 비밀번호 (6자 이상)" autocomplete="off"><div class="row"><button id="adGo" class="ghost">비밀번호 초기화</button></div><p id="adMsg" class="mut"></p>`;
    box.appendChild(d);
    $('adGo').onclick = async () => {
      const id = $('adId').value.trim(), pw = $('adPw').value, m = $('adMsg');
      if (!id || pw.length < 6) { m.textContent = '아이디와 6자 이상의 새 비밀번호를 넣어 주세요'; return; }
      if (!confirm(`예전 계정 '${id}'의 비밀번호를 새로 정할까요?`)) return;
      m.textContent = '바꾸는 중...';
      try {
        const r = await Hub.resetRopePassword(id, pw);
        m.textContent = r && r.ok ? `'${r.id}' 계정의 비밀번호를 바꿨어요. 주인에게 새 비밀번호를 알려 주세요.`
          : ({ none: '그 아이디의 예전 계정이 없어요', linked: '이미 게임 모음 계정에 옮긴 계정이에요', password: '새 비밀번호는 6~64자로 정해 주세요' }[r && r.error] || '바꾸지 못했어요');
        if (r && r.ok) $('adPw').value = '';
      } catch (e) { m.textContent = '바꾸지 못했어요 (관리자만 할 수 있어요)'; }
    };
  }
  function renderAcct(msg) {
    const box = $('acBody'); if (!box) return;
    if (!acct && $('acId') && box.contains($('acId'))) { $('acMsg').textContent = typeof msg === 'string' ? msg : ''; return; } // 입력한 아이디는 그대로
    $('acctBtn').textContent = acct ? `👤 ${acct.name || acct.id}` : '👤 계정 (기록 동기화)';
    if (acct) box.innerHTML = `<p>👤 <b>${esc(acct.name || acct.id)}</b> 계정으로 로그인했어요</p><p class="mut">별·업적·설정·내 맵이 자동으로 저장돼요${lastSync ? ` · 마지막 저장 ${new Date(lastSync).toLocaleTimeString()}` : ''}</p><div class="row"><button id="acSync" class="ghost">☁ 지금 저장</button><button id="acOut" class="ghost">로그아웃</button></div>${IMPORT_OPEN() ? `<p class="mut" style="margin-top:14px"><b>예전 방탈출 계정 옮기기</b><br>예전에 방탈출에서 따로 만든 계정이 있다면 그 아이디·비밀번호로 별·업적·맵을 지금 계정으로 옮기세요. 옮긴 뒤 예전 계정은 지워져요. 2027년 1월 15일까지 옮기지 않은 예전 계정은 자동으로 삭제돼요.</p><input id="imId" maxlength="16" placeholder="예전 아이디" autocomplete="off" autocapitalize="none"><input id="imPw" type="password" maxlength="64" placeholder="예전 비밀번호" autocomplete="off"><div class="row"><button id="imGo" class="ghost">기록 옮기기</button></div>` : ''}`;
    else box.innerHTML = `<p class="mut">다른 기기에서 같은 아이디로 로그인하면 기록을 이어서 할 수 있어요</p><input id="acId" maxlength="12" placeholder="아이디 (2~12자)" autocomplete="username" autocapitalize="none"><input id="acPw" type="password" maxlength="64" placeholder="비밀번호 (6자 이상)" autocomplete="current-password"><div class="row"><button id="acIn">로그인</button><button id="acUp" class="ghost">가입하기</button></div>`;
    $('acMsg').textContent = typeof msg === 'string' ? msg : '';
    $('nick').value = nick;
    if (acct && $('imGo')) { $('imGo').onclick = importOld; addAdminBox(); }
    if (acct) { $('acSync').onclick = () => { renderAcct('저장하는 중...'); pushNow(); }; $('acOut').onclick = async () => { await pushNow(); acct = null; store.set('acct', null); if (window.Hub) await Hub.logout(); renderAcct('로그아웃했어요 · 이 기기의 기록은 그대로 남아요'); }; }
    else { $('acIn').onclick = () => login(false); $('acUp').onclick = () => login(true); $('acPw').onkeydown = e => { if (e.key === 'Enter') login(false); }; }
  }
  $('acctBtn').onclick = () => { $('account').hidden = false; renderAcct(); };
  $('acClose').onclick = () => { saveNick(); $('account').hidden = true; if ($('nickShow')) $('nickShow').textContent = nick; };
  function saveNick() { const v = cleanNick($('nick').value); if (v && v !== nick) { nick = v; store.set('nick', nick); toast('닉네임: ' + nick); } $('nick').value = nick; if ($('nickShow')) $('nickShow').textContent = nick; }
  $('nick').onchange = saveNick; $('nick').onkeydown = e => { if (e.key === 'Enter') saveNick(); };
  // 시작할 때 서버 기록과 합치기 (바뀌면 한 번 새로고침)
  if (acct && acct.token) rpc('rope_load', { p_token: acct.token }).then(r => {
    if (!r || !r.ok) { if (r && r.err === 'token') { acct = null; store.set('acct', null); renderAcct(); } return; }
    let reloaded = false; try { reloaded = sessionStorage.getItem('jul.synced') === '1'; } catch (e) {}
    const changed = applyData(merge(localData(), r.data || {}));
    lastSync = Date.now(); pushNow();
    if (changed && !reloaded && screen === 'menu') { try { sessionStorage.setItem('jul.synced', '1'); } catch (e) {} location.reload(); }
  }).catch(() => {});
  addEventListener('pagehide', () => { if (saveTimer && acct) { try { navigator.sendBeacon && fetch(SB + 'rpc/rope_save', { method: 'POST', keepalive: true, headers: { apikey: SBKEY, Authorization: 'Bearer ' + SBKEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_token: acct.token, p_data: localData() }) }); } catch (e) {} } });
  renderAcct();
  if (!acct && window.Hub && Hub.user()) connect().catch(() => {});

  // ── 업적 ──
  let stats = store.get('stats', {}); if (!stats || typeof stats !== 'object') stats = {};
  let achieved = store.get('ach', {}); if (!achieved || typeof achieved !== 'object') achieved = {};
  const allStars = () => ['solo', 'coop'].reduce((a, ln) => a + Object.values(progress[ln]).reduce((b, r) => b + (r.stars || 0), 0), 0);
  const hiddenStars = () => ['solo', 'coop'].reduce((a, ln) => a + Object.values(progress[ln]).filter(r => r.star).length, 0);
  const clears = () => ['solo', 'coop'].reduce((a, ln) => a + Object.keys(progress[ln]).length, 0);
  const tierDone = (ln, t) => LEVELS[ln].filter(l => l.tier === t).every(l => progress[ln][l.id]);
  const ACH = [
    ['first', '🚪', '첫 탈출', '방 하나를 탈출하기', () => clears() >= 1],
    ['c10', '🏃', '탈출 전문가', '방 10개 탈출하기', () => clears() >= 10],
    ['c50', '🏅', '탈출 달인', '방 50개 탈출하기', () => clears() >= 50],
    ['c100', '👑', '탈출 왕', '방 100개 탈출하기', () => clears() >= 100],
    ['s30', '⭐', '별 모으기', '별 30개 모으기', () => allStars() >= 30],
    ['s150', '🌟', '별 부자', '별 150개 모으기', () => allStars() >= 150],
    ['h1', '✨', '숨은 별 발견', '숨겨진 별 처음 줍기', () => hiddenStars() >= 1],
    ['h20', '💫', '보물 사냥꾼', '숨겨진 별 20개 줍기', () => hiddenStars() >= 20],
    ['gim', '🧩', '기믹 박사', '혼자 또는 협동의 기믹 방 모두 탈출', () => tierDone('solo', '기믹') || tierDone('coop', '기믹')],
    ['hell1', '🔥', '극악 입문', '극악 방 하나 탈출', () => (stats.hell || 0) >= 1],
    ['hellnd', '😈', '무결점 극악', '극악 방을 한 번도 안 죽고 탈출', () => !!stats.hellNoDeath],
    ['die100', '💀', '포기를 모르는', '누적 100번 죽기', () => (stats.deaths || 0) >= 100],
    ['online', '🌐', '함께라서', '온라인으로 방 탈출', () => (stats.online || 0) >= 1],
    ['public', '🤝', '처음 보는 친구', '공개 방에 참가하기', () => !!stats.publicJoin],
    ['speed', '⏱', '스피드러너', '연속 도전 하나 완주', () => (stats.speedruns || 0) >= 1],
    ['ping', '❗', '여기 봐!', '핑 10번 보내기', () => (stats.pings || 0) >= 10],
    ['flag', '🚩', '중간 저장', '깃발(체크포인트) 지나가기', () => (stats.flags || 0) >= 1],
    ['comp', '🏆', '승부사', '경쟁 모드에서 이기기', () => (stats.compWins || 0) >= 1],
  ];
  function stat(k, n = 1) { stats[k] = (stats[k] || 0) + n; store.set('stats', stats); checkAch(); }
  function checkAch() {
    for (const [id, icon, name, , ok] of ACH) if (!achieved[id]) {
      let got = false; try { got = ok(); } catch (e) {}
      if (got) { achieved[id] = Date.now(); store.set('ach', achieved); toast(`${icon} 업적 달성: ${name}`); Sfx.play('star', 2); }
    }
  }
  let toastTimer = null;
  function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.hidden = true), 3200); }
  function openAch() {
    showScreen('ach');
    const n = ACH.filter(a => achieved[a[0]]).length;
    $('achCount').textContent = `${n} / ${ACH.length}`;
    $('achList').innerHTML = ACH.map(([id, icon, name, desc]) => `<div class="ach${achieved[id] ? ' on' : ''}"><span>${achieved[id] ? icon : '🔒'}</span><div><b>${esc(name)}</b><small>${esc(desc)}</small></div></div>`).join('');
  }
  $('achBtn').onclick = openAch; $('achBack').onclick = () => showScreen('menu');

  // ── 경쟁 모드: 줄 없이 같은 방에서 열쇠를 먼저 줍고 문에 들어가면 승리, 3판 2선승 ──
  let race = null;
  const racePool = () => LEVELS.solo.map((l, i) => (['쉬움', '보통', '기믹', '어려움'].includes(l.tier) ? i : -1)).filter(i => i >= 0);
  function startRace() { const n = mode === 'host' ? assignPlayers() : 2; race = { n, score: Array(n).fill(0), round: 0, used: [] }; raceNext(); }
  function raceNext() {
    if (!race) return;
    const pool = racePool().filter(i => !race.used.includes(i)), i = pool[Math.floor(Math.random() * pool.length)];
    race.used.push(i); race.round++;
    if (mode === 'host') race.n = Math.min(race.n, assignPlayers(race.n));
    index = i; level = LEVELS.solo[i]; s = Engine.load(level, { race: true, players: race.n }); R.setLevel(s);
    resultShown = false; wonTick = 0; paused = false; overlay(null); showScreen('game'); applyColors(); tipAt = -1;
    buildTouch(); showHint(`⚔ ${race.round}판 · 먼저 열쇠를 줍고 문에 들어가면 승리!`); Sfx.play('click');
    if (mode === 'host') sendSnap();
  }
  function raceResult() {
    resultShown = true;
    const w = s.winner;
    const done = race.score.some(v => v >= 2), name = i => (mode === 'host' || mode === 'guest') ? (i === myIdx() ? '나' : netNames[i] || partnerName || '친구') : i + 1 + 'P';
    if (done && (mode === 'local' || w === myIdx())) stat('compWins');
    overlay(`<div class="res"><h2>${done ? '🏆 ' + esc(name(w)) + ' 최종 승리!' : esc(name(w)) + ' 이번 판 승리!'}</h2><div class="big">${race.score.join(' : ')}</div><p class="mut">${whoLine(name, race.score.length)}</p>
      ${done ? (mode === 'guest' ? '<p class="mut">방장이 다음을 고르는 중</p>' : '<div class="row"><button data-a="raceAgain">⚔ 다시 대결</button><button data-a="select" class="ghost">목록</button></div>') : '<p class="mut">곧 다음 판...</p>'}</div>`);
    if (done) Sfx.play('win');
    if (!done && mode !== 'guest') setTimeout(() => { if (race && resultShown) raceNext(); }, 2400);
  }
  $('raceBtn').onclick = () => startRace();

  // ── 파티 모드: 미니게임 6가지 중 5판 ──
  let party = null;
  const MINIS = ['coins', 'survive', 'tug', 'bomb', 'crown', 'climb'], ROUNDS = 5;
  function startParty() {
    const order = MINIS.slice().sort(() => Math.random() - 0.5).slice(0, ROUNDS);
    const n = mode === 'host' ? assignPlayers() : 2;
    race = null; speed = null; party = { n, order, round: 0, score: Array(n).fill(0), mini: null }; partyNext();
  }
  function partyNext() {
    if (!party) return;
    party.round++; party.mini = party.order[party.round - 1];
    if (mode === 'host') party.n = Math.min(party.n, assignPlayers(party.n));
    level = LEVELS.mini[party.mini]; index = 0; s = Engine.load(level, { mini: party.mini, players: party.n }); R.setLevel(s);
    resultShown = false; wonTick = 0; paused = false; overlay(null); showScreen('game'); applyColors(); tipAt = -1;
    buildTouch(); showHint(`🎉 ${party.round}/${ROUNDS} · ${miniHint()}`); Sfx.play('click');
    if (mode === 'host') sendSnap();
  }
  function partyResult() {
    resultShown = true;
    const w = s.winner;
    const sc = party.score, last = party.round >= ROUNDS, online = mode === 'host' || mode === 'guest';
    const name = i => (online ? (i === myIdx() ? '나' : netNames[i] || partnerName || '친구') : i + 1 + 'P');
    const top = Math.max(...sc), champ = sc.filter(v => v === top).length === 1 ? sc.indexOf(top) : -1;
    let title = w >= 0 ? `${esc(name(w))} 승리!` : '무승부!';
    if (last) title = champ < 0 ? '🤝 공동 우승!' : `🏆 ${esc(name(champ))} 파티 우승!`;
    if (last && champ >= 0 && (mode === 'local' || champ === myIdx())) stat('compWins');
    overlay(`<div class="res"><h2>${title}</h2><p class="mut">${party.round}/${ROUNDS} · ${esc(level.name)}</p><div class="big">${sc.join(' : ')}</div><p class="mut">${whoLine(name, sc.length)}</p>
      ${last ? (mode === 'guest' ? '<p class="mut">방장이 다음을 고르는 중</p>' : '<div class="row"><button data-a="partyAgain">🎉 다시 파티</button><button data-a="select" class="ghost">목록</button></div>') : '<p class="mut">곧 다음 미니게임...</p>'}</div>`);
    Sfx.play(last ? 'win' : 'star', 1);
    if (!last && mode !== 'guest') setTimeout(() => { if (party && resultShown) partyNext(); }, 2600);
  }
  $('partyBtn').onclick = () => startParty();
  const whoLine = (name, n) => Array.from({ length: n }, (_, i) => `${i + 1}P ${esc(name(i))}`).join(' · ');
  const miniHint = () => (party && party.mini === 'tug' && party.n > 2 ? '점프를 마구 연타! 가운데 매듭을 내 색 동그라미까지 끌어와요' : level.hint);

  // ── 연속 도전(스피드런): 한 단계의 방을 쉬지 않고 이어서, 전체 시간 기록 ──
  let speed = null;
  function startSpeed(tier) {
    const idx = list().map((l, i) => (l.tier || '입문') === tier ? i : -1).filter(i => i >= 0);
    if (!idx.length) return;
    speed = { tier, idx, pos: 0, ticks: 0, deaths: 0 };
    startLevel(idx[0]); toast(`⏱ 연속 도전 시작: ${tier} ${idx.length}개 방`);
  }
  function speedNext() {
    record(); speed.deaths += s.deaths;
    if (++speed.pos < speed.idx.length) { resultShown = false; toast(`${speed.pos} / ${speed.idx.length} 통과!`); return startLevel(speed.idx[speed.pos]); }
    const key = listName() + ':' + speed.tier, best = store.get('speed', {}), old = best[key];
    const isBest = !old || speed.ticks < old; if (isBest) { best[key] = speed.ticks; store.set('speed', best); }
    stat('speedruns');
    overlay(`<div class="res"><h2>연속 도전 완주!</h2><p>${esc(speed.tier)} · 방 ${speed.idx.length}개</p><div class="big">${fmt(speed.ticks)}</div>
      <p>실패 ${speed.deaths}회${isBest ? ' · <b>최고 기록!</b>' : ' · 최고 ' + fmt(old)}</p>
      <div class="row"><button data-a="speedAgain" data-tier="${esc(speed.tier)}" class="ghost">다시 도전</button><button data-a="select">목록</button></div></div>`);
    speed = null;
  }
  $('levels').addEventListener('click', e => { const b = e.target.closest('[data-sr]'); if (b) startSpeed(b.dataset.sr); });

  // ── 게임 루프 ──
  function fx(e) {
    R.fx(e, s); Sfx.play(e[0]);
    if (e[0] === 'die') stat('deaths'); else if (e[0] === 'flag') stat('flags');
  }
  function onClear() {
    if (level.tier === '극악') { stats.hell = (stats.hell || 0) + 1; if (s.deaths === 0) stats.hellNoDeath = 1; }
    if (mode === 'host' || mode === 'guest') stats.online = (stats.online || 0) + 1;
    store.set('stats', stats); setTimeout(checkAch, 1200);
  }
  function update() {
    tick++;
    if (screen !== 'game' || !s) return;
    if (paused && (mode === 'solo' || mode === 'local')) return;
    if (mode === 'guest') {
      const k = myInput(); predQ++; predHist.push({ q: predQ, k }); if (predHist.length > 90) predHist.shift();
      fastSend(conn, { t: 'i', k: pack(k), q: predQ });
      if (predicting() && !s.won) Engine.step(s, predInputs(k));
      R.tick(s); return;
    }
    if (!netPaused() && !resultShown && !s.won) {
      const inp = mode === 'local' ? [or(read(P1), touchState(0), pad(0)), or(read(P2), touchState(1), pad(1))]
        : mode === 'solo' ? [myInput()] : [myInput(), ...s.players.slice(1).map((_, k) => (guests.find(g => g.pidx === k + 1) || {}).input || {})];
      Engine.step(s, inp); if (mode === 'host') hostInp[0] = pack(inp[0]);
      for (const e of s.ev) { fx(e); if (mode === 'host') pending.push(e); }
      if (speed) speed.ticks++;
      checkTips();
      if (s.won) { wonTick = tick; if (!race && !party) onClear(); else if (s.winner >= 0) (party || race).score[s.winner]++; }
    }
    if (s.won && !resultShown && tick - wonTick > 50) showResult();
    R.tick(s);
    if (mode === 'host' && tick % 2 === 0) sendSnap();
  }
  let barCache = '';
  function updateBar() {
    const ppl = mode === 'host' ? 1 + liveGuests().length : netNames.filter(Boolean).length;
    const net = mode === 'host' || mode === 'guest' ? (online() ? `📶 ${pingMs}ms · ${ppl > 2 ? '👥 ' + ppl + '명' : (mode === 'host' ? netNames[1] || '' : partnerName)}` : '📵') : '';
    const txt = [`${index + 1}. ${level.name}`, party ? party.round + ':' + party.score.join() : '', fmt(s.time), speed ? speed.ticks : 0, race ? race.score.join() + race.round : '', `💀 ${s.deaths}`, net, s.hasStar].join('|');
    if (txt === barCache) return; barCache = txt;
    $('gTitle').textContent = party ? `🎉 ${party.round}/${ROUNDS} · ${level.name} · ${party.score.join(' : ')}` : race ? `⚔ ${race.round}판 · ${race.score.join(' : ')}` : `${index + 1}. ${level.name}`;
    $('gClock').textContent = speed ? `⏱ 연속 ${fmt(speed.ticks)} · ${speed.pos + 1}/${speed.idx.length}` : '⏱ ' + fmt(s.time) + ` / ${level.par}초`;
    $('gDeaths').textContent = `💀 ${s.deaths}` + (s.star ? (s.hasStar ? ' · ⭐' : ' · ☆') : '');
    $('gNet').textContent = net;
  }
  let last = performance.now(), acc = 0;
  const pump = now => { acc = Math.min(acc + now - last, 250); last = now; while (acc >= STEP) { update(); acc -= STEP; } };
  // 탭이 뒤로 가거나 창을 내려도 온라인 게임은 계속 계산·전송 (화면 그리기만 멈춤)
  try {
    const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),16)'], { type: 'text/javascript' })));
    w.onmessage = () => { if (document.hidden && (mode === 'host' || mode === 'guest')) pump(performance.now()); };
  } catch (e) {}
  function frame(now) {
    pump(now);
    if (screen === 'game' && s && level) {
      try {
        const pr = predicting();
        if (mode === 'guest') { if (!pr) guestView(now); checkTips(); }
        R.viewer = mode === 'host' || mode === 'guest' ? myIdx() : -1;
        if (pr) s.players.forEach((p, i) => { const o = predOff[i]; if (o) { o[0] *= 0.82; o[1] *= 0.82; p.x += o[0]; p.y += o[1]; } });
        R.draw(s, { paused: netPaused() });
        if (pr) s.players.forEach((p, i) => { const o = predOff[i]; if (o) { p.x -= o[0]; p.y -= o[1]; } });
        updateBar();
      } catch (e) { console.error(e); }
    }
    requestAnimationFrame(frame);
  }
  $('langBtn').textContent = I18N.lang === 'en' ? '🌐 한국어' : '🌐 English';
  $('langBtn').onclick = () => I18N.setLang(I18N.lang === 'en' ? 'ko' : 'en');
  I18N.start();
  renderThemes(); checkAch();
  requestAnimationFrame(frame);
  window.__game = { get R() { return R; }, get s() { return s; }, get mode() { return mode; }, get screen() { return screen; }, get net() { return { turn: iceTurn, fast: conn && conn._fast ? conn._fast.readyState : '-', guests: guests.map(g => (g.c && g.c._fast ? g.c._fast.readyState : '-')), pred: predicting() }; }, startLevel, setMode: m => { mode = m; } };
})();
