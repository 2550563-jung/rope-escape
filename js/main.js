(() => {
  const $ = id => document.getElementById(id), cv = $('cv'), ctx = cv.getContext('2d');
  const { LEVELS, Engine } = window, T = Engine.T, PREFIX = 'jul-escape-';
  let mode = null, index = 0, s = null, peer = null, conn = null, remote = {}, wonAt = 0, tick = 0;
  const keys = {}, touch = {};
  const list = () => LEVELS[mode === 'solo' ? 'solo' : 'coop'];

  function show(playing) { $('menu').hidden = playing; $('game').hidden = !playing; }
  function loadLevel(i) {
    index = i; wonAt = 0;
    s = i < list().length ? Engine.load(list()[i]) : null;
    $('title').textContent = s ? list()[i].name : '모두 탈출 성공!';
    $('hint').textContent = s ? list()[i].hint : '메뉴로 돌아가 다른 모드도 해보세요';
  }
  function start(m) { mode = m; show(true); loadLevel(0); }
  function quit(msg = '') {
    mode = null; s = null; remote = {};
    const p = peer; peer = conn = null; if (p) p.destroy();
    show(false); $('status').textContent = msg;
  }
  function retry() {
    if (mode === 'guest') conn && conn.send({ retry: 1 });
    else if (s) { Engine.respawn(s); s.won = false; wonAt = 0; }
  }

  const P1 = { left: 'KeyA', right: 'KeyD', jump: 'KeyW', hold: 'KeyS' };
  const P2 = { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', hold: 'ArrowDown' };
  const read = map => Object.fromEntries(Object.entries(map).map(([a, c]) => [a, !!keys[c]]));
  // 한 사람이 조작할 때: WASD, 방향키, 터치 모두 사용
  const mine = () => { const a = read(P1), b = read(P2);
    return Object.fromEntries(Object.keys(P1).map(k => [k, a[k] || b[k] || !!touch[k] || (k === 'jump' && !!keys.Space)])); };

  addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    keys[e.code] = true;
    if (mode && (e.code.startsWith('Arrow') || e.code === 'Space')) e.preventDefault();
    if (e.code === 'KeyR' && mode) retry();
    if (e.code === 'Escape' && mode) quit();
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  document.querySelectorAll('[data-k]').forEach(b => {
    const set = v => e => { e.preventDefault(); touch[b.dataset.k] = v; };
    b.addEventListener('pointerdown', set(true));
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => b.addEventListener(n, set(false)));
    b.addEventListener('contextmenu', e => e.preventDefault());
  });
  document.querySelectorAll('[data-mode]').forEach(b => (b.onclick = () => start(b.dataset.mode)));
  $('quit').onclick = () => quit();
  $('retry').onclick = retry;

  // ── 온라인 (WebRTC, 방장이 물리 계산) ──
  const status = t => ($('status').textContent = t);
  function newPeer(id) {
    if (!window.Peer) { status('온라인 모듈을 불러오지 못했습니다. 인터넷 연결을 확인하세요.'); return null; }
    if (peer) peer.destroy();
    const p = id ? new Peer(id) : new Peer();
    p.on('error', e => { if (p === peer) quit('연결 실패: ' + e.type); });
    return (peer = p);
  }
  $('host').onclick = () => {
    const code = Array.from({ length: 5 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.random() * 31 | 0]).join('');
    const p = newPeer(PREFIX + code); if (!p) return;
    status('방 만드는 중...');
    p.on('open', () => status('방 코드: ' + code + ' — 친구를 기다리는 중'));
    p.on('connection', c => {
      if (conn) { c.on('open', () => c.close()); return; }
      conn = c;
      c.on('open', () => start('host'));
      c.on('data', d => { if (d.retry) retry(); else remote = d.input || {}; });
      c.on('close', () => { if (conn === c) quit('친구의 연결이 끊어졌습니다'); });
    });
  };
  $('join').onclick = () => {
    const code = $('code').value.trim().toUpperCase();
    if (code.length !== 5) return status('방 코드 5자리를 입력하세요');
    const p = newPeer(); if (!p) return;
    status('접속 중...');
    p.on('open', () => {
      const c = (conn = p.connect(PREFIX + code));
      c.on('open', () => { mode = 'guest'; show(true); });
      c.on('data', d => { if (d.index !== index || !$('title').textContent) loadLevel(d.index); s = d.state && { ...d.state }; });
      c.on('close', () => { if (conn === c) quit('방과의 연결이 끊어졌습니다'); });
    });
  };

  function update() {
    if (!mode) return;
    tick++;
    if (mode === 'guest') { if (conn && conn.open) conn.send({ input: mine() }); return; }
    if (s) {
      const inputs = mode === 'solo' ? [mine()] : mode === 'local' ? [read(P1), read(P2)] : [mine(), remote];
      Engine.step(s, inputs);
      if (s.won && !wonAt) wonAt = tick;
      if (wonAt && tick - wonAt > 90) loadLevel(index + 1);
    }
    if (mode === 'host' && conn && conn.open && tick % 2 === 0) conn.send({ index, state: s });
  }

  function box(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
  function text(t, x, y, size = 20, c = '#fff') { ctx.fillStyle = c; ctx.font = `bold ${size}px system-ui`; ctx.textAlign = 'center'; ctx.fillText(t, x, y); }
  function draw() {
    box(0, 0, cv.width, cv.height, '#221e36');
    if (!s) return text('🎉 탈출 성공!', 480, 280, 48);
    s.rows.forEach((row, y) => [...row].forEach((c, x) => {
      const px = x * T, py = y * T;
      if (c === '#') { box(px, py, T, T, '#5a5480'); box(px + 1, py + 1, T - 2, T - 2, '#6b6496'); }
      if (c === '^') { ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); for (let i = 0; i < 2; i++) { ctx.moveTo(px + i * 16, py + T); ctx.lineTo(px + i * 16 + 8, py + 10); ctx.lineTo(px + i * 16 + 16, py + T); } ctx.fill(); }
      if ('ABG'.includes(c)) { if (s.open[c]) { ctx.strokeStyle = '#e0a84e'; ctx.strokeRect(px + 4, py + 4, T - 8, T - 8); } else box(px + 4, py, T - 8, T, '#e0a84e'); }
    }));
    for (const p of s.plates) {
      const px = p.x * T, py = p.y * T;
      if (p.c === 'L') { box(px + 6, py + 26, 20, 6, '#999'); box(px + (s.lever ? 20 : 8), py + 10, 4, 18, '#ffd166'); }
      else box(px + 3, py + 27, 26, 5, '#4ecdc4');
    }
    const d = s.door; box(d.x * T + 2, d.y * T - 16, 28, 48, s.hasKey ? '#7bd88f' : '#8a5a3b'); text(s.hasKey ? '출구' : '잠김', d.x * T + 16, d.y * T - 22, 13);
    if (!s.hasKey) text('🔑', s.key.x * T + 16, s.key.y * T + 24, 24);
    const [a, b] = s.players;
    if (b) {
      const dist = Math.hypot(b.x - a.x, b.y - a.y), sag = Math.max(0, s.rope - dist) * 0.35;
      ctx.strokeStyle = sag ? '#d9c39a' : '#ffe9b0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a.x + 11, a.y + 16);
      ctx.quadraticCurveTo((a.x + b.x) / 2 + 11, (a.y + b.y) / 2 + 16 + sag, b.x + 11, b.y + 16); ctx.stroke(); ctx.lineWidth = 1;
    }
    s.players.forEach((p, i) => {
      box(p.x, p.y, Engine.PW, Engine.PH, ['#58a6ff', '#ff9ecb'][i]);
      box(p.x + 5, p.y + 7, 4, 5, '#14121f'); box(p.x + 13, p.y + 7, 4, 5, '#14121f');
      if (p.hold) { ctx.strokeStyle = '#fff'; ctx.strokeRect(p.x - 2, p.y - 2, Engine.PW + 4, Engine.PH + 4); }
      if (b) text(i + 1 + 'P', p.x + 11, p.y - 5, 12);
    });
    text('실패 ' + s.deaths, 90, 55, 16);
    if (s.won) text('방 탈출!', 480, 200, 44, '#ffd166');
  }

  // 화면 주사율과 관계없이 초당 60번 계산
  let last = performance.now(), acc = 0;
  function frame(now) {
    acc = Math.min(acc + now - last, 100); last = now;
    while (acc >= 1000 / 60) { update(); acc -= 1000 / 60; }
    if (mode) draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
