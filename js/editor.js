// 맵 에디터: 타일을 칠해서 맵을 만들고, 해보고, 코드로 공유
(function (g) {
  'use strict';
  const W = 30, H = 17, T = 32;
  const $ = id => document.getElementById(id);
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const PALETTE = [
    ['지형', [['#', '벽'], ['I', '얼음'], ['m', '진흙'], ['-', '얇은 발판'], ['=', '사다리'], ['(', '컨베이어 ←'], [')', '컨베이어 →'], ['C', '무너지는 발판'], ['Y', '깜빡이 A'], ['y', '깜빡이 B'], ['r', '빨강 블록'], ['u', '파랑 블록']]],
    ['위험', [['^', '가시'], ['z', '레이저'], ['{', '화살 ←'], ['}', '화살 →'], ['v', '고드름']]],
    ['물건', [['1', '1P 시작'], ['2', '2P 시작'], ['D', '문'], ['K', '열쇠'], ['k', '열쇠 조각'], ['*', '숨겨진 별'], ['X', '상자'], ['o', '2단 점프 구슬'], ['+', '줄 늘리기'], ['S', '스프링'], ['/', '발사대 ↗'], ['\\', '발사대 ↖'], ['O', '포털 주황'], ['Q', '포털 파랑']]],
    ['장치', [['a', '발판 a'], ['A', '철문 A'], ['b', '발판 b'], ['B', '철문 B'], ['L', '레버'], ['G', '레버 철문'], ['T', '5초 버튼'], ['H', '5초 철문'], ['Z', '색 스위치']]],
    ['구역', [['~', '물'], ['>', '바람 →'], ['<', '바람 ←'], ['U', '바람 ↑'], ['N', '거꾸로']]],
    ['지우기', [['.', '지우개']]],
  ];
  const UNIQUE = '12DK*OQ';
  let rows, name, coop, brush = '#', R, hooks, painting = false, verifyGen = 0, dirty = false;

  function blank(isCoop) {
    const m = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (y === 0 || y >= 15 || x === 0 || x === W - 1 ? '#' : '.')));
    m[14][2] = '1'; if (isCoop) m[14][4] = '2'; m[14][27] = 'D'; m[14][15] = 'K';
    return m;
  }
  const level = () => ({ name: name || '내 맵', hint: '직접 만든 맵', par: 60, rows: rows.map(r => r.join('')), custom: true, tier: '내 맵' });

  // ── 공유 코드: 같은 글자가 이어지면 줄여서 저장 ──
  function rle(t) { let o = '', i = 0; while (i < t.length) { let j = i; while (j < t.length && t[j] === t[i]) j++; const n = j - i; o += n > 3 ? '!' + t[i] + n + '!' : t[i].repeat(n); i = j; } return o; }
  function unrle(t) { return t.replace(/!(.)(\d+)!/g, (_, c, n) => c.repeat(+n)); }
  const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
  function encode() { return 'JUL1-' + b64(JSON.stringify({ n: name, c: coop ? 1 : 0, r: rle(rows.map(r => r.join('')).join('')) })); }
  function decode(code) {
    const m = String(code).trim().match(/^JUL1-([A-Za-z0-9_-]+)$/);
    if (!m) throw new Error('코드 모양이 달라요');
    const d = JSON.parse(unb64(m[1])), flat = unrle(String(d.r || ''));
    if (flat.length !== W * H) throw new Error('맵 크기가 달라요');
    if (/[^#\^Kk*D12S\/\\Cz Im()\-=~N><UOQXo+YyZru{}vabABLGTH.]/.test(flat.replace(/ /g, ''))) throw new Error('모르는 타일이 있어요');
    return { name: String(d.n || '받은 맵').slice(0, 20), coop: !!d.c, rows: Array.from({ length: H }, (_, y) => [...flat.slice(y * W, y * W + W)]) };
  }
  function check() {
    const all = rows.map(r => r.join('')).join(''), errs = [];
    if (!all.includes('1')) errs.push('1P 시작점이 없어요');
    if (coop && !all.includes('2')) errs.push('협동 맵에는 2P 시작점이 필요해요');
    if (!all.includes('D')) errs.push('문이 없어요');
    if (all.includes('O') !== all.includes('Q')) errs.push('포털은 주황·파랑 한 쌍이 필요해요');
    return errs;
  }

  function draw() {
    if (!R) return;
    const lv = level(), s = g.Engine.load(coop ? lv : { ...lv, rows: lv.rows.map(r => r.replace('2', '.')) });
    const cv = $('ecv'), wrap = cv.parentElement.clientWidth, w = Math.min(wrap, 960), h = Math.round(w * 544 / 960);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    R.resize(w, h, Math.min(window.devicePixelRatio || 1, 2)); R.setView(960); R.cache = null;
    R.draw(s);
    const x = R.ctx, k = R.k; x.setTransform(k, 0, 0, k, 0, 0);
    x.strokeStyle = 'rgba(255,255,255,.08)'; x.lineWidth = 1;
    for (let i = 1; i < W; i++) { x.beginPath(); x.moveTo(i * T, 0); x.lineTo(i * T, H * T); x.stroke(); }
    for (let j = 1; j < H; j++) { x.beginPath(); x.moveTo(0, j * T); x.lineTo(W * T, j * T); x.stroke(); }
    // 그림이 없는 구역 타일은 글자로 표시
    x.font = 'bold 11px system-ui'; x.textAlign = 'center'; x.fillStyle = 'rgba(255,255,255,.55)';
    rows.forEach((r, j) => r.forEach((c, i) => { if ('aAbBLGTHZ12'.includes(c) && 'AB'.includes(c)) x.fillText(c, i * T + 16, j * T + 20); }));
  }
  let lastCell = null;
  function paint(e, first) {
    const r = $('ecv').getBoundingClientRect(), i = Math.floor((e.clientX - r.left) / r.width * W), j = Math.floor((e.clientY - r.top) / r.height * H);
    // 빠르게 끌어도 빈칸 없이 이어서 칠함
    if (!first && lastCell && !UNIQUE.includes(brush)) {
      const [a, b] = lastCell, n = Math.max(Math.abs(i - a), Math.abs(j - b));
      for (let k = 1; k < n; k++) put(Math.round(a + (i - a) * k / n), Math.round(b + (j - b) * k / n));
    }
    lastCell = [i, j];
    put(i, j); draw();
  }
  function put(i, j) {
    if (i <= 0 || j <= 0 || i >= W - 1 || j >= H - 1 || rows[j][i] === brush) return;
    if (UNIQUE.includes(brush)) rows.forEach(rw => rw.forEach((c, x) => { if (c === brush) rw[x] = '.'; }));
    rows[j][i] = brush; dirty = true; $('eStatus').textContent = '';
  }
  function renderPalette() {
    $('ePal').innerHTML = PALETTE.map(([grp, items]) => `<div class="pg"><small>${grp}</small><div>${items.map(([c, n]) => `<button class="pt${c === brush ? ' on' : ''}" data-t="${esc(c)}" title="${esc(n)}"><code>${esc(c === '.' ? '⌫' : c)}</code><span>${esc(n)}</span></button>`).join('')}</div></div>`).join('');
  }
  function renderSaved() {
    const maps = hooks.store.get('maps', []);
    $('eSaved').innerHTML = maps.length ? maps.map((m, i) => `<div class="room"><div><b>${esc(m.name)}</b><small>${m.coop ? '협동' : '혼자'}</small></div><button data-load="${i}" class="ghost">열기</button><button data-del="${i}" class="ghost">🗑</button></div>`).join('') : '<p class="mut">저장한 맵이 없어요</p>';
  }
  function set(d) { rows = d.rows; name = d.name; coop = d.coop; $('eName').value = name; $('eCoop').checked = coop; dirty = false; draw(); }

  function open() {
    if (!rows) set({ rows: blank(false), name: '내 맵', coop: false });
    hooks.show('editor'); renderPalette(); renderSaved(); requestAnimationFrame(draw);
  }
  function init(h) {
    hooks = h; R = new g.Renderer($('ecv'));
    R.setTheme(h.theme());
    const cv = $('ecv');
    cv.addEventListener('pointerdown', e => { painting = true; try { cv.setPointerCapture(e.pointerId); } catch (x) {} paint(e, true); });
    cv.addEventListener('pointermove', e => { if (painting) paint(e); });
    ['pointerup', 'pointercancel'].forEach(n => cv.addEventListener(n, () => (painting = false)));
    $('ePal').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { brush = b.dataset.t; renderPalette(); } };
    $('eName').onchange = () => { name = $('eName').value.slice(0, 20) || '내 맵'; };
    $('eCoop').onchange = () => { coop = $('eCoop').checked; if (coop && !rows.some(r => r.includes('2'))) { const r = rows.findIndex(r => r.includes('1')); const c = rows[r].indexOf('1'); if (rows[r][c + 1] === '.') rows[r][c + 1] = '2'; } draw(); };
    $('eBack').onclick = () => hooks.show('menu');
    $('eClear').onclick = () => { if (confirm('맵을 비울까요?')) set({ rows: blank(coop), name: '내 맵', coop }); };
    $('ePlay').onclick = () => { const er = check(); if (er.length) return ($('eStatus').textContent = '⚠ ' + er.join(' · ')); hooks.play(level(), coop); };
    $('eCode').onclick = () => {
      const er = check(); if (er.length) return ($('eStatus').textContent = '⚠ ' + er.join(' · '));
      const c = encode(); $('eCodeBox').value = c; $('eCodeBox').hidden = false; $('eCodeBox').select();
      $('eStatus').textContent = '아래 코드를 복사해서 친구에게 보내 주세요';
      try { navigator.clipboard.writeText(c).then(() => ($('eStatus').textContent = '코드를 복사했어요. 친구에게 보내 주세요!')).catch(() => {}); } catch (e) {}
    };
    $('eImport').onclick = () => {
      const c = prompt('받은 맵 코드를 붙여 넣으세요 (JUL1-로 시작)'); if (!c) return;
      try { set(decode(c)); $('eStatus').textContent = `"${name}" 맵을 불러왔어요`; } catch (e) { $('eStatus').textContent = '⚠ 코드를 읽지 못했어요: ' + e.message; }
    };
    $('eSave').onclick = () => {
      const maps = hooks.store.get('maps', []), i = maps.findIndex(m => m.name === name);
      const item = { name, coop, code: encode() }; if (i >= 0) maps[i] = item; else maps.unshift(item);
      hooks.store.set('maps', maps.slice(0, 50)); dirty = false; renderSaved(); $('eStatus').textContent = '💾 저장했어요';
    };
    $('eSaved').onclick = e => {
      const l = e.target.closest('[data-load]'), d = e.target.closest('[data-del]'), maps = hooks.store.get('maps', []);
      if (l) { try { set({ ...decode(maps[+l.dataset.load].code) }); } catch (x) {} }
      if (d && confirm('이 맵을 지울까요?')) { maps.splice(+d.dataset.del, 1); hooks.store.set('maps', maps); renderSaved(); }
    };
    $('eVerify').onclick = () => {
      const er = check(); if (er.length) return ($('eStatus').textContent = '⚠ ' + er.join(' · '));
      const gen = ++verifyGen, lv = level(); if (!coop) lv.rows = lv.rows.map(r => r.replace('2', '.'));
      $('eStatus').textContent = '🔍 컴퓨터가 깰 수 있는지 시험하는 중... (최대 30초)';
      const done = r => { if (gen !== verifyGen) return; $('eStatus').textContent = r.ok ? `✅ 깰 수 있어요! (컴퓨터 기록 ${(r.ticks / 60).toFixed(1)}초)` : '❓ 컴퓨터가 30초 안에 길을 못 찾았어요. 너무 어렵거나 깰 수 없는 맵일 수 있어요'; };
      let wk = null;
      try { wk = new Worker('js/solver-worker.js'); } catch (e) { wk = null; }
      if (wk) {
        const to = setTimeout(() => { wk.terminate(); done({ ok: false }); }, 30000);
        wk.onmessage = e => { clearTimeout(to); wk.terminate(); done(e.data); };
        wk.onerror = () => { clearTimeout(to); wk.terminate(); setTimeout(() => done(g.Solver.solve(lv, coop ? 8000 : 20000)), 50); };
        wk.postMessage({ level: lv, limit: coop ? 60000 : 150000 });
      } else setTimeout(() => done(g.Solver.solve(lv, coop ? 8000 : 20000)), 50);
    };
    addEventListener('resize', () => { if (!$('editor').hidden) draw(); });
    // 주소에 맵 코드가 있으면 바로 불러오기 (#map=JUL1-...)
    const m = location.hash.match(/map=(JUL1-[A-Za-z0-9_-]+)/);
    if (m) { try { set(decode(m[1])); setTimeout(open, 0); } catch (e) {} }
  }
  g.Editor = { init, open, decode, setTheme: t => { if (R) { R.setTheme(t); if (!$('editor').hidden) draw(); } } };
})(window);
