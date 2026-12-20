// 화면과 무관한 게임 물리 (브라우저와 테스트에서 함께 사용)
//
// 타일 기호
//   # 벽   ^ 가시   K 열쇠   k 열쇠 조각   * 숨겨진 별   D 문   1 2 시작점
//   S 스프링   / \ 대각선 발사대   C 무너지는 발판   z 레이저   I 얼음   m 진흙
//   ( ) 컨베이어(왼쪽/오른쪽)   - 한쪽 통과 발판   = 사다리   ~ 물   N 거꾸로 구역
//   > < U 바람(오른쪽/왼쪽/위)   O Q 포털 한 쌍   X 상자   o 2단 점프 구슬   + 줄 늘리기
//   Y y 깜빡이 블록(번갈아)   Z 색 스위치 → r 빨강 블록 / u 파랑 블록
//   { } 화살 발사기(왼쪽/오른쪽으로 쏨)   v 고드름
//   a b 발판 스위치 → A B 철문   L 레버 → G 철문   T 시간제한 버튼 → H 철문
// level.movers: 움직이는 발판, level.saws: 움직이는 톱날
(function (g) {
  'use strict';
  const T = 32, PW = 22, PH = 28, BOX = 28, GRAV = 0.6, JUMP = 12, SPEED = 3.6, MAXFALL = 11,
    ROPE = 160, ROPE_LONG = 250, ROPE_MIN = 16, REEL = 2.2, SPRING = 16.5, COYOTE = 6, BUFFER = 7,
    CRUMBLE = 48, REGROW = 210, LASER = 180, LASER_ON = 100, DEATH = 50, TIMER = 300, WIND = 1.8,
    BLINK = 240, BLINK_ON = 120, ARROW_EVERY = 110, ARROW_SPEED = 5, ORB_BACK = 50, ICE_BACK = 200;

  const moverPos = (m, t) => { const o = (1 - Math.cos(2 * Math.PI * t / m.period)) / 2; return [(m.x + m.dx * o) * T, (m.y + m.dy * o) * T]; };
  const laserPhase = (s, x, t = s.tick) => (((Math.floor(t) + x * s.laserShift) % LASER) + LASER) % LASER;
  // 3명일 때는 줄이 길어 지나가기 어려우니 레이저가 꺼진 시간·무너지는 시간·버튼 시간을 늘려 줌 (2명은 그대로)
  const big = s => s.players.length >= 3 && !s.race;
  const laserOnLen = s => (big(s) ? 70 : LASER_ON);
  const laserOn = (s, x, t) => laserPhase(s, x, t) < laserOnLen(s);
  // 3명이면 깜빡이 블록도 1.5배 느리게
  const blinkPhase = (s, t = s.tick) => { const k = s.players && s.players.length >= 3 && !s.race ? 1.5 : 1, f = Math.floor(Math.floor(t) / k); return ((f % BLINK) + BLINK) % BLINK; };
  const GATES = ['A', 'B', 'G', 'H'];
  const SOLID = new Set(['#', 'I', 'm', '(', ')', '{', '}']);

  // opts.race: 경쟁 모드 — 줄 없음, 열쇠는 각자, 먼저 문에 들어간 사람이 승리
  function load(level, opts = {}) {
    const s = {
      rows: level.rows, W: level.rows[0].length, H: level.rows.length, players: [], boxes: [], key: null, door: null, star: null,
      plates: [], springs: [], lasers: [], crumbles: [], cmap: {}, portals: [], pieces: [], orbs: [], extenders: [], shooters: [], icicles: [],
      laserShift: level.laserShift || 0, arrows: [],
      movers: (level.movers || []).map(m => ({ ...m, w: m.w * T, h: 16, px: 0, py: 0 })),
      saws: (level.saws || []).map(m => ({ ...m, w: 0, px: 0, py: 0 })),
      tick: 0, time: 0, deaths: 0, dying: 0, won: false, hasKey: false, hasStar: false, lever: false, timer: 0, red: true, zDown: false,
      rope: ROPE, ropeMax: ROPE, open: { A: false, B: false, G: false, H: false }, ev: [],
      cp: level.cp ? { x: level.cp[0], y: level.cp[1] } : null, cpOn: false,
    };
    level.rows.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '1' || c === '2') s.players[+c - 1] = { w: PW, h: PH, sx: x * T + (T - PW) / 2, sy: y * T + T - PH };
      else if (c === 'K') s.key = { x, y };
      else if (c === 'k') s.pieces.push({ x, y, got: false });
      else if (c === '*') s.star = { x, y };
      else if (c === 'D') s.door = { x, y };
      else if (c === 'a' || c === 'b' || c === 'L' || c === 'T' || c === 'Z') s.plates.push({ x, y, c });
      else if (c === 'S' || c === '/' || c === '\\') s.springs.push({ x, y, c });
      else if (c === 'z') s.lasers.push({ x, y });
      else if (c === 'O' || c === 'Q') s.portals.push({ x, y, c });
      else if (c === 'o') s.orbs.push({ x, y, back: 0 });
      else if (c === '+') s.extenders.push({ x, y, got: false });
      else if (c === '{' || c === '}') s.shooters.push({ x, y, dir: c === '{' ? -1 : 1 });
      else if (c === 'v') s.icicles.push({ x, y, st: 0, t: 0, py: y * T, vy: 0 });
      else if (c === 'X') s.boxes.push({ box: true, w: BOX, h: BOX, sx: x * T + (T - BOX) / 2, sy: y * T + T - BOX });
      else if (c === 'C') { s.cmap[x + ',' + y] = s.crumbles.length; s.crumbles.push({ x, y, t: 0, gone: 0 }); }
    }));
    s.players = s.players.filter(Boolean);
    // 파티 미니게임: coins(동전 모으기) / survive(끝까지 버티기) / tug(줄다리기)
    s.mini = opts.mini || null; s.score = [0, 0]; s.coins = []; s.tug = 0; s.rng = 12345;
    s.left = { coins: 1800, survive: 3600, tug: 1800, crown: 2700, climb: 3600 }[s.mini] || 0;
    s.zone = level.zone || null; s.bomb = -1; s.passCd = 0;
    if (s.mini === 'bomb') { s.rng = 777 + level.rows.join('').length; s.left = 1200 + Math.floor(rand(s) * 900); s.bomb = rand(s) < 0.5 ? 0 : 1; }
    if (s.mini === 'coins') s.coinSpots = coinSpots(s);
    s.race = !!opts.race || (!!s.mini && s.mini !== 'tug'); s.winner = -1;
    if (s.race && s.players.length === 1) s.players.push({ ...s.players[0], sx: s.players[0].sx + 2 });
    // 3~4인 협동: 2P 옆 빈자리에 3P, 4P를 세움
    const want = Math.max(1, Math.min(4, opts.players || s.players.length));
    if (s.players.length >= 2) {
      const base = s.players[1], ex = level.ex || [], free = x => { const i = Math.floor((x + PW / 2) / T), j = Math.floor((base.sy + PH / 2) / T); if (SOLID.has(tile(s, Math.floor(x / T), j)) || SOLID.has(tile(s, Math.floor((x + PW - 1) / T), j))) return false; return !SOLID.has(tile(s, i, j)) && SOLID.has(tile(s, i, j + 1)) || tile(s, i, j + 1) === 'C'; };
      for (let k = s.players.length; k < want; k++) {
        const e = ex[k - 2];
        if (e) { s.players.push({ w: PW, h: PH, sx: e[0] * T + (T - PW) / 2, sy: e[1] * T + T - PH }); continue; }
        let x = null;
        for (const d of [26, 52, 78, -26, -52, -78, 104, -104, -64, 64, -40, 40, -90, 90, 130, -130]) { const cx = base.sx + d; if (free(cx) && !s.players.some(p => Math.abs(p.sx - cx) < 22)) { x = cx; break; } }
        s.players.push({ w: PW, h: PH, sx: x == null ? base.sx : x, sy: base.sy });
      }
      s.players.length = Math.max(2, want);
    }
    s.collide = s.players.length > 1;
    s.score = s.players.map(() => 0); s.tugv = [0, 0];
    if (s.mini === 'bomb') { s.bomb = Math.floor(rand(s) * s.players.length) % s.players.length; if (s.players.length > 2) s.left = 600 + Math.floor(rand(s) * 600); }
    placeMovers(s, 0);
    respawn(s);
    return s;
  }
  function coinSpots(s) {
    const out = [];
    for (let y = 2; y < s.H - 1; y++) for (let x = 1; x < s.W - 1; x++) {
      if (tile(s, x, y) !== '.') continue;
      for (let d = 1; d <= 3; d++) { const c = tile(s, x, y + d); if (c === '^') break; if (SOLID.has(c)) { out.push([x, y]); break; } if (c !== '.') break; }
    }
    return out;
  }
  const rand = s => { s.rng = (Math.imul(s.rng ^ (s.rng >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return s.rng / 4294967296; };
  // 3명 이상 줄다리기: 가운데 매듭을 각자 자기 쪽으로 당김 (사방 줄다리기)
  const tugDir = (s, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / s.players.length; return [Math.cos(a), Math.sin(a)]; };
  const TUG_C = [480, 300], TUG_R = [300, 140], TUG_WIN = 70;
  const topIdx = a => { const m = Math.max(...a); return a.filter(v => v === m).length === 1 ? a.indexOf(m) : -1; };
  function tugStep(s, inputs) {
    if (s.players.length > 2) {
      s.time++;
      const v = s.tugv;
      s.players.forEach((p, i) => {
        const k = inputs[i] || {}, edge = k.jump && !p.jumpHeld, d = tugDir(s, i);
        p.jumpHeld = !!k.jump;
        if (edge) { v[0] += d[0] * 4; v[1] += d[1] * 4; p.face = d[0] < -0.1 ? -1 : 1; ev(s, 'pull', p.x + PW / 2, p.y + PH, i); }
      });
      const m = Math.hypot(v[0], v[1]); if (m > 100) { v[0] *= 100 / m; v[1] *= 100 / m; }
      s.players.forEach((p, i) => { const d = tugDir(s, i); p.x = TUG_C[0] + d[0] * TUG_R[0] - PW / 2; p.y = TUG_C[1] + d[1] * TUG_R[1] - PH / 2; p.vx = 0; p.vy = 0; p.ground = true; });
      const pr = s.players.map((p, i) => { const d = tugDir(s, i); return v[0] * d[0] + v[1] * d[1]; });
      s.score = pr.map(x => Math.max(0, Math.round(x)));
      const best = Math.max(...pr), w = pr.indexOf(best);
      if (best >= TUG_WIN || --s.left <= 0) { s.won = true; s.winner = best > 0 && pr.filter(x => x === best).length === 1 ? w : -1; ev(s, 'win', TUG_C[0], TUG_C[1], s.winner); }
      s.tick++; return;
    }
    s.time++;
    s.players.forEach((p, i) => {
      const k = inputs[i] || {}, edge = k.jump && !p.jumpHeld;
      p.jumpHeld = !!k.jump;
      if (edge) { s.tug += i === 0 ? -4 : 4; p.face = i === 0 ? -1 : 1; ev(s, 'pull', p.x + PW / 2, p.y + PH, i); }
    });
    s.tug = Math.max(-100, Math.min(100, s.tug));
    const c = s.W * T / 2 + s.tug * 3.6;
    s.players.forEach((p, i) => { p.x = c + (i === 0 ? -60 : 38) - PW / 2 + (i === 0 ? 0 : PW); p.vx = 0; p.ground = true; });
    s.ropes = [100]; s.rope = 100;
    if (--s.left <= 0 || Math.abs(s.tug) >= 100) { s.won = true; s.winner = s.tug < 0 ? 0 : s.tug > 0 ? 1 : -1; ev(s, 'win', c, 300, s.winner); }
    s.tick++;
  }
  function placeMovers(s, t) { for (const m of s.movers) [m.px, m.py] = moverPos(m, t); for (const m of s.saws) [m.px, m.py] = moverPos(m, t); }
  function respawn(s, died) {
    // 깃발(체크포인트)을 지났으면 깃발에서 다시 시작하고, 주운 것과 시간은 그대로
    if (died && s.cpOn && s.cp) {
      s.players.forEach((p, i) => Object.assign(p, { x: s.cp.x * T + (T - PW) / 2 - i * 24, y: s.cp.y * T + T - PH, vx: 0, vy: 0, ground: true, hold: false, jumpHeld: true, coyote: 0, buf: 0, cut: false, inPortal: false, launch: 0, airJump: 0 }));
      s.dying = 0; s.timer = 0; s.ropes = s.ropes.map(() => s.ropeMax); s.rope = s.ropeMax; s.arrows = [];
      s.crumbles.forEach(c => { c.t = 0; c.gone = 0; });
      s.orbs.forEach(o => (o.back = 0));
      s.icicles.forEach(c => Object.assign(c, { st: 0, t: 0, py: c.y * T, vy: 0 }));
      return;
    }
    s.cpOn = false; s.winner = -1;
    s.players.forEach(p => Object.assign(p, { key: false, dead: 0, x: p.sx, y: p.sy, vx: 0, vy: 0, ground: true, hold: false, jumpHeld: true, coyote: 0, buf: 0, cut: false, face: 1, inPortal: false, launch: 0, airJump: 0 }));
    s.boxes.forEach(b => Object.assign(b, { x: b.sx, y: b.sy, vx: 0, vy: 0, ground: true, inPortal: false, launch: 0 }));
    s.gateT = { A: 0, B: 0 };
    s.hasKey = false; s.hasStar = false; s.lever = false; s.timer = 0; s.rope = s.ropeMax = ROPE; s.ropes = s.players.slice(1).map(() => ROPE); s.dying = 0; s.red = true; s.zDown = false;
    s.time = 0; // 죽으면 시간도 처음부터
    s.open = { A: false, B: false, G: false, H: false };
    s.crumbles.forEach(c => { c.t = 0; c.gone = 0; });
    s.pieces.forEach(k => (k.got = false));
    s.orbs.forEach(o => (o.back = 0));
    s.extenders.forEach(e => (e.got = false));
    s.icicles.forEach(c => Object.assign(c, { st: 0, t: 0, py: c.y * T, vy: 0 }));
    s.arrows = [];
  }

  const tile = (s, x, y) => (y >= 0 && y < s.H && x >= 0 && x < s.W ? s.rows[y][x] : '#');
  const blinkOn = (s, c) => (blinkPhase(s) < BLINK_ON) === (c === 'Y');
  function dynSolid(s, c) {
    if (c === 'Y' || c === 'y') return blinkOn(s, c);
    if (c === 'r') return s.red;
    if (c === 'u') return !s.red;
    return false;
  }
  function solidAt(s, x, y) {
    const c = tile(s, x, y);
    if (SOLID.has(c)) return true;
    if (c === 'A' || c === 'B' || c === 'G' || c === 'H') return !s.open[c];
    if (c === 'C') return !s.crumbles[s.cmap[x + ',' + y]].gone;
    return dynSolid(s, c);
  }
  const hit = (x, y, w, h, r) => x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y;
  const hitM = (x, y, w, h, m) => x < m.px + m.w && x + w > m.px && y < m.py + m.h && y + h > m.py;
  const bodies = s => s.players.concat(s.boxes);
  const overTile = (b, i, j) => b.x < i * T + T && b.x + b.w > i * T && b.y < j * T + T && b.y + b.h > j * T;
  // b가 (x, y)로 가면 무엇에 막히는지. 상자면 그 상자를 돌려줌
  function blocker(s, b, x, y, skip, down) {
    for (let j = Math.floor(y / T); j <= Math.floor((y + b.h - 0.01) / T); j++)
      for (let i = Math.floor(x / T); i <= Math.floor((x + b.w - 0.01) / T); i++) {
        const c = tile(s, i, j);
        if (c === '-') { if (down && b.y + b.h <= j * T + 0.01) return true; continue; }
        // 나중에 생기는 벽(깜빡이, 색 블록)은 이미 안에 있으면 빠져나갈 수 있게 함
        if ((c === 'Y' || c === 'y' || c === 'r' || c === 'u') && overTile(b, i, j)) continue;
        if (solidAt(s, i, j)) return true;
      }
    for (const m of s.movers) if (m !== skip && hitM(x, y, b.w, b.h, m)) return true;
    for (const o of s.boxes) if (o !== b && o !== skip && hit(x, y, b.w, b.h, o)) return o;
    for (const o of s.players) {
      if (o === b || o === skip) continue;
      // 캐릭터끼리는 부딪힘 (이미 겹쳐 있으면 빠져나갈 수 있게 무시)
      if ((b.box || s.collide) && hit(x, y, b.w, b.h, o) && (b.box || !hit(b.x, b.y, b.w, b.h, o))) return true;
    }
    return false;
  }
  const blocked = (s, b, x, y, skip) => !!blocker(s, b, x, y, skip, false);
  // 깜빡이·색 블록이 켜지는 순간 발이 윗부분에 살짝(최대 12px) 걸쳐 있으면 블록 위로 올려 줌 (그냥 두면 '이미 안에 있음'으로 보고 통과해 버림)
  const LIFT = 12;
  function liftDyn(s, b) {
    if (b.dead || b.vy < 0) return;
    const j = Math.floor((b.y + b.h - 0.001) / T), depth = b.y + b.h - j * T;
    if (depth <= 0 || depth > LIFT) return;
    let need = false;
    for (let i = Math.floor(b.x / T); i <= Math.floor((b.x + b.w - 0.01) / T); i++) { const c = tile(s, i, j); if ((c === 'Y' || c === 'y' || c === 'r' || c === 'u') && dynSolid(s, c)) need = true; }
    if (!need) return;
    const ny = j * T - b.h;
    if (blocked(s, b, b.x, ny)) return;
    b.y = ny; b.vy = 0; b.ground = true;
  }
  const overlapX = (a, b) => a.x < b.x + b.w - 0.01 && a.x + a.w - 0.01 > b.x;
  const onTile = (p, x, y) => p.x < x * T + T && p.x + p.w > x * T && p.y < y * T + T && p.y + p.h > y * T;
  const cTile = (s, b) => tile(s, Math.floor((b.x + b.w / 2) / T), Math.floor((b.y + b.h / 2) / T));
  const centerIn = (p, x, y) => { const cx = p.x + p.w / 2, cy = p.y + p.h / 2; return cx >= x * T && cx < x * T + T && cy >= y * T && cy < y * T + T; };

  // 1px 단위로 움직여서 벽을 뚫지 않음. 옆으로 상자에 막히면 상자를 밀어 봄
  function move(s, b, dx, dy, skip, depth = 0) {
    for (const axis of ['x', 'y']) {
      const d = axis === 'x' ? dx : dy, sg = Math.sign(d), down = axis === 'y' && sg > 0;
      let left = Math.abs(d);
      while (left > 1e-6) {
        let st = Math.min(1, left);
        const at = v => [b.x + (axis === 'x' ? v * sg : 0), b.y + (axis === 'y' ? v * sg : 0)];
        let bl = blocker(s, b, ...at(st), skip, down);
        if (bl && bl !== true && axis === 'x' && depth < 2) {
          const bx = bl.x; move(s, bl, st * sg, 0, null, depth + 1);
          if (bl.x !== bx) bl = blocker(s, b, ...at(st), skip, down);
        }
        if (bl) {
          for (let k = 0; k < 4 && st > 0.05; k++) { st /= 2; if (!blocker(s, b, ...at(st), skip, down)) [b.x, b.y] = at(st); }
          if (axis === 'y') { if (sg > 0) b.ground = true; b.vy = 0; } else b.vx = 0;
          break;
        }
        [b.x, b.y] = at(st); left -= st;
      }
    }
  }
  const ev = (s, type, x, y, i = -1) => s.ev.push([type, Math.round(x), Math.round(y), i]);
  function kill(s) {
    if (s.dying || s.won) return;
    s.deaths++; s.dying = DEATH;
    const p = s.players[0]; ev(s, 'die', p.x + PW / 2, p.y + PH / 2);
  }

  function updateMovers(s, frozen) {
    for (const m of s.saws) [m.px, m.py] = moverPos(m, s.tick + 1);
    for (const m of s.movers) {
      const [nx, ny] = moverPos(m, s.tick + 1), dx = nx - m.px, dy = ny - m.py;
      let riders = [];
      if (!frozen) {
        const all = bodies(s);
        riders = all.filter(p => Math.abs(p.y + p.h - m.py) < 1.5 && p.x < m.px + m.w && p.x + p.w > m.px);
        for (let i = 0; i < riders.length; i++) for (const o of all) if (!riders.includes(o) && overlapX(o, riders[i]) && Math.abs(o.y + o.h - riders[i].y) < 1.5) riders.push(o);
      }
      m.px = nx; m.py = ny;
      if (frozen) continue;
      for (const p of riders) { move(s, p, dx, 0, m); move(s, p, 0, dy, m); }
      for (const p of bodies(s)) if (!riders.includes(p) && hitM(p.x, p.y, p.w, p.h, m)) {
        move(s, p, dx, 0, m); move(s, p, 0, dy, m);
        if (hitM(p.x, p.y, p.w, p.h, m)) { if (p.box) Object.assign(p, { x: p.sx, y: p.sy, vx: 0, vy: 0 }); else return kill(s); }
      }
    }
  }

  // 줄: 1-2, 2-3, 3-4처럼 이웃끼리 묶임
  function ropes(s) {
    for (let j = 0; j < s.players.length - 1; j++) s.ropes[j] = rope(s, s.players[j], s.players[j + 1], s.ropes[j] ?? ROPE);
    s.rope = s.ropes[0];
  }
  function rope(s, a, b, len) {
    if (a.hold !== b.hold) {
      len = Math.max(ROPE_MIN, len - REEL);
      // 당기는 사람은 줄을 당기며 뒤로 조금씩 물러남 (아래 친구가 올라올 자리)
      const [h, o] = a.hold ? [a, b] : [b, a];
      if (o.y > h.y + 8 && Math.abs(o.x - h.x) < 34) move(s, h, (h.x >= o.x ? 1 : -1) * 0.9, 0);
    }
    else if (!a.hold && !b.hold) len = Math.min(s.ropeMax, len + 4);
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d <= len || d < 1e-6) return len;
    const nx = dx / d, ny = dy / d, ex = d - len;
    // 버티는 쪽은 움직이지 않고, 땅에 선 쪽이 매달린 쪽보다 무거움
    const weight = p => (p.hold ? 0 : p.ground ? 0.25 : 1);
    let wa = weight(a), wb = weight(b);
    if (wa + wb === 0) return len;
    const sum = wa + wb; wa /= sum; wb /= sum;
    const pull = (p, w, sx, sy) => {
      if (!w) return;
      const k = Math.min(ex * w, 8), keep = p.ground;
      const x0 = p.x;
      move(s, p, sx * k, sy * k);
      p.ground = sy < 0 && k * -sy > 0.05 ? false : p.ground || keep;
      // 줄에 끌려 벽 모서리 바로 아래에 걸리면 모서리 위로 올려줌
      if (Math.abs(sx) > 0.2 && Math.abs(p.x - x0) < Math.abs(sx * k) * 0.5) {
        const col = sx > 0 ? Math.floor((p.x + PW + 0.5) / T) : Math.floor((p.x - 0.5) / T), row = Math.floor((p.y + PH - 0.5) / T);
        if (solidAt(s, col, row) && !solidAt(s, col, row - 1) && p.y + PH - row * T <= 16 && !blocked(s, p, p.x, row * T - PH)) {
          p.y = row * T - PH; p.vy = 0; move(s, p, sx * 3, 0); p.ground = true;
        }
      }
      const away = -(p.vx * sx + p.vy * sy);
      if (away > 0) { p.vx += sx * away; p.vy += sy * away; }
    };
    pull(a, wa, nx, ny); pull(b, wb, -nx, -ny);
    // 4명: 끌어당기는 줄에 벽에 붙어 매달린 사람은 벽을 타고 올라옴
    if (s.players.length >= 4 && !s.race && a.hold !== b.hold) {
      const [h, o] = a.hold ? [a, b] : [b, a], dir = h.x > o.x ? 1 : -1;
      const col = dir > 0 ? Math.floor((o.x + PW + 1) / T) : Math.floor((o.x - 1) / T), row = Math.floor((o.y + PH / 2) / T);
      if (!o.ground && Math.hypot(b.x - a.x, b.y - a.y) >= len - 1 && solidAt(s, col, row) && !blocked(s, o, o.x, o.y - 2.5)) { o.y -= 2.5; o.vy = Math.min(o.vy, 0); }
    }
    return len;
  }

  const groundC = (s, b) => tile(s, Math.floor((b.x + b.w / 2) / T), Math.floor((b.y + b.h + 1) / T));
  function push(s, b) { // 바람 + 컨베이어
    const c = cTile(s, b), gc = b.ground ? groundC(s, b) : '';
    let x = c === '>' ? WIND : c === '<' ? -WIND : 0;
    const y = c === 'U' ? -1.15 : 0;
    if (gc === ')') x += 2; else if (gc === '(') x -= 2;
    return [x, y];
  }
  function portals(s) {
    const P = s.portals.find(p => p.c === 'O'), Q = s.portals.find(p => p.c === 'Q');
    if (!P || !Q) return;
    for (const b of bodies(s)) {
      const inP = centerIn(b, P.x, P.y), inQ = centerIn(b, Q.x, Q.y);
      if (!inP && !inQ) { b.inPortal = false; continue; }
      if (b.inPortal) continue;
      const to = inP ? Q : P, group = b.box || !s.collide || s.race ? [b] : s.players;
      // 줄로 묶여 있어서 둘이 같이 빨려 들어감
      for (const o of group) {
        o.x = to.x * T + (T - o.w) / 2; o.y = to.y * T + T - o.h; o.inPortal = true;
        if (o !== b) { o.vx = b.vx; o.vy = b.vy; }
      }
      ev(s, 'portal', to.x * T + 16, to.y * T + 16, b.box ? -1 : s.players.indexOf(b));
    }
  }

  function hazards(s) { // 화살, 고드름
    for (const sh of s.shooters) if ((s.tick + sh.x * 13) % ARROW_EVERY === 0) {
      s.arrows.push({ x: sh.x * T + (sh.dir > 0 ? T : -14), y: sh.y * T + 13, dir: sh.dir });
      ev(s, 'shoot', sh.x * T + 16, sh.y * T + 16);
    }
    s.arrows = s.arrows.filter(a => {
      a.x += a.dir * ARROW_SPEED;
      const tx = Math.floor((a.x + (a.dir > 0 ? 14 : 0)) / T), ty = Math.floor((a.y + 3) / T);
      if (solidAt(s, tx, ty) || a.x < -20 || a.x > s.W * T + 20) return false;
      return !s.boxes.some(b => hit(a.x, a.y, 14, 6, b));
    });
    for (const c of s.icicles) {
      if (c.st === 0) {
        if (s.players.some(p => p.x + p.w > c.x * T + 2 && p.x < c.x * T + T - 2 && p.y > c.y * T && p.y < c.y * T + 7 * T)) { c.st = 1; c.t = 24; ev(s, 'crack', c.x * T + 16, c.y * T + 8); }
      } else if (c.st === 1) { if (--c.t <= 0) { c.st = 2; c.vy = 0; } }
      else if (c.st === 2) {
        c.vy = Math.min(c.vy + 0.7, 12); c.py += c.vy;
        const ty = Math.floor((c.py + 30) / T);
        if (solidAt(s, c.x, ty) || s.boxes.some(b => hit(c.x * T + 8, c.py, 16, 30, b)) || c.py > s.H * T) { c.st = 3; c.t = ICE_BACK; ev(s, 'break', c.x * T + 16, c.py + 20); }
      } else if (--c.t <= 0) { c.st = 0; c.py = c.y * T; }
    }
  }

  // inputs[i] = {left,right,jump,hold}
  function step(s, inputs) {
    s.ev.length = 0;
    if (s.won) return;
    if (s.mini === 'tug') return tugStep(s, inputs);
    if (s.dying) { updateMovers(s, true); s.tick++; if (--s.dying === 0) respawn(s, true); return; }
    s.time++;
    updateMovers(s, false);
    if (s.dying) { s.tick++; return; }
    for (const b of bodies(s)) liftDyn(s, b);
    const before = s.players.map(p => p.x);
    const standOn = s.players.map(p => s.players.findIndex(o => o !== p && overlapX(p, o) && Math.abs(p.y + PH - o.y) < 0.6));

    if (s.race) for (const p of s.players) if (p.dead && --p.dead === 0)
      Object.assign(p, { x: p.sx, y: p.sy, vx: 0, vy: 0, ground: true, key: false, jumpHeld: true, buf: 0, airJump: 0, launch: 0, inPortal: false });
    s.players.forEach((p, i) => {
      if (p.dead) return;
      const k = inputs[i] || {}, wasGround = p.ground, here = cTile(s, p), gc = p.ground ? groundC(s, p) : '';
      const water = here === '~', ladder = here === '=', mud = gc === 'm', ice = gc === 'I';
      const edge = k.jump && !p.jumpHeld;
      p.coyote = p.ground ? COYOTE : Math.max(0, p.coyote - 1);
      p.buf = edge ? BUFFER : Math.max(0, p.buf - 1);
      p.jumpHeld = !!k.jump;
      p.hold = !!k.hold && p.ground && s.players.length > 1 && !s.race; // 끌어당기기: 줄이 있는 협동에서만
      let dir = p.hold ? 0 : (k.right ? 1 : 0) - (k.left ? 1 : 0);
      if (here === 'N') dir = -dir; // 거꾸로 구역
      if (dir) p.face = dir;
      const speed = SPEED * (mud ? 0.45 : water ? 0.7 : 1);
      if (p.launch > 0) { p.launch--; p.vx += (dir * speed - p.vx) * 0.05; }
      else if (ice) p.vx += (dir * speed - p.vx) * (dir ? 0.045 : 0.012); // 얼음: 잘 미끄러짐
      else if (p.ground || dir) p.vx = dir * speed; else p.vx *= 0.96;
      if (water) {
        if (edge) { p.vy = -6.2; ev(s, 'swim', p.x + PW / 2, p.y + 4, i); }
        p.vy = Math.min(p.vy + 0.22, 2.6); p.buf = 0;
      } else if (ladder && !p.ground) {
        p.vy = k.jump ? -3 : Math.min(p.vy + GRAV, 1.6); p.buf = 0; p.cut = false;
      } else {
        if (p.buf && (p.coyote || p.airJump) && !p.hold) {
          if (!p.coyote) { p.airJump = 0; ev(s, 'orbjump', p.x + PW / 2, p.y + PH, i); }
          p.vy = -JUMP * (mud ? 0.62 : 1); p.buf = 0; p.coyote = 0; p.cut = true; p.launch = 0;
          ev(s, 'jump', p.x + PW / 2, p.y + PH, i);
        }
        if (p.cut && !k.jump && p.vy < -4) { p.vy = -4; p.cut = false; } // 짧게 누르면 낮게 점프
        if (p.vy >= 0) p.cut = false;
      }
      const [wx, wy] = push(s, p);
      if (!water && !(ladder && !p.ground)) { p.vy = Math.min(p.vy + GRAV + wy, MAXFALL); if (wy < 0) p.vy = Math.max(p.vy, -8); }
      const fall = p.vy;
      p.ground = false;
      move(s, p, p.vx + wx, p.vy);
      if (p.ground) { p.airJump = 0; p.launch = 0; }
      if (p.ground && !wasGround && fall > 5) ev(s, 'land', p.x + PW / 2, p.y + PH, i);
    });
    for (const b of s.boxes) {
      const [wx, wy] = push(s, b), water = cTile(s, b) === '~';
      b.vy = water ? Math.min(b.vy + 0.15, 2) : Math.min(b.vy + GRAV + wy, MAXFALL); if (wy < 0) b.vy = Math.max(b.vy, -8);
      b.ground = false;
      move(s, b, wx + (b.launch ? b.vx : 0), b.vy);
      if (b.launch && (--b.launch <= 0 || b.ground)) { b.launch = 0; b.vx = 0; }
      if (b.y > s.H * T) Object.assign(b, { x: b.sx, y: b.sy, vx: 0, vy: 0, launch: 0 });
    }
    // 친구 머리 위에 서 있으면 같이 움직임
    standOn.forEach((j, i) => { if (j >= 0) { const dx = s.players[j].x - before[j]; if (dx) move(s, s.players[i], dx, 0); } });
    if (s.players.length >= 2 && !s.race) ropes(s);
    portals(s);

    for (const b of bodies(s)) {
      for (const sp of s.springs) if (b.vy >= 0 && b.x < sp.x * T + T - 4 && b.x + b.w > sp.x * T + 4 && b.y + b.h > sp.y * T + 18 && b.y + b.h <= sp.y * T + T + 0.5) {
        if (sp.c === 'S') b.vy = -SPRING;
        else { b.vy = -13; b.vx = sp.c === '/' ? 8 : -8; b.launch = 34; }
        b.ground = false; b.cut = false; b.coyote = 0;
        ev(s, 'spring', sp.x * T + T / 2, sp.y * T + T, b.box ? -1 : s.players.indexOf(b));
      }
    }

    for (const c of s.crumbles) {
      if (c.gone) {
        if (c.gone > 1 || !bodies(s).some(p => onTile(p, c.x, c.y))) c.gone--;
        continue;
      }
      if (c.t) { if (++c.t > (big(s) ? 84 : CRUMBLE)) { c.t = 0; c.gone = s.mini === 'survive' ? 1e9 : REGROW; ev(s, 'break', c.x * T + 16, c.y * T + 16); } continue; }
      if (bodies(s).some(p => p.ground && Math.abs(p.y + p.h - c.y * T) < 1.01 && p.x < c.x * T + T && p.x + p.w > c.x * T)) {
        // 붙어 있는 무너지는 발판은 한꺼번에 흔들림
        for (let x = c.x; tile(s, x, c.y) === 'C'; x--) { const o = s.crumbles[s.cmap[x + ',' + c.y]]; if (!o.gone && !o.t) o.t = 1; }
        for (let x = c.x + 1; tile(s, x, c.y) === 'C'; x++) { const o = s.crumbles[s.cmap[x + ',' + c.y]]; if (!o.gone && !o.t) o.t = 1; }
        ev(s, 'crack', c.x * T + 16, c.y * T);
      }
    }

    if (s.timer > 0) { s.timer--; if (s.timer % 60 === 0 && s.timer > 0) ev(s, 'tick', 0, 0); }
    const open = { A: false, B: false, G: s.lever, H: false };
    let zNow = false;
    for (const pl of s.plates) if (bodies(s).some(p => onTile(p, pl.x, pl.y))) {
      if (pl.c === 'L') { if (!s.lever) ev(s, 'lever', pl.x * T + 16, pl.y * T + 16); s.lever = true; open.G = true; }
      else if (pl.c === 'T') { const tt = big(s) ? TIMER * 1.6 : TIMER; if (s.timer < tt - 30) ev(s, 'button', pl.x * T + 16, pl.y * T + 28); s.timer = tt; }
      else if (pl.c === 'Z') zNow = true;
      else open[pl.c.toUpperCase()] = true;
    }
    if (zNow && !s.zDown) { s.red = !s.red; ev(s, 'switch', 0, 0); }
    s.zDown = zNow;
    if (s.timer > 0) open.H = true;
    // 3명일 때는 발판에서 내려와도 철문이 2.5초 동안 열려 있음
    if (big(s)) { s.gateT = s.gateT || { A: 0, B: 0 }; for (const c of ['A', 'B']) { if (open[c]) s.gateT[c] = 150; else if (s.gateT[c] > 0) { s.gateT[c]--; open[c] = true; } } }
    // 게이트 자리에 누가 있으면 닫히지 않음
    for (const c of ['A', 'B', 'H']) if (s.open[c] && !open[c]) {
      if (bodies(s).some(p => [[p.x, p.y], [p.x + p.w - 0.01, p.y], [p.x, p.y + p.h - 0.01], [p.x + p.w - 0.01, p.y + p.h - 0.01]]
        .some(([x, y]) => tile(s, Math.floor(x / T), Math.floor(y / T)) === c))) open[c] = true;
    }
    for (const c of GATES) if (open[c] !== s.open[c]) ev(s, 'gate', 0, 0);
    s.open = open;

    // 줍는 것들
    const touch = (x, y) => s.players.findIndex(p => onTile(p, x, y));
    for (const k of s.pieces) if (!k.got && touch(k.x, k.y) >= 0) { k.got = true; ev(s, 'piece', k.x * T + 16, k.y * T + 16); }
    for (const o of s.orbs) { if (o.back) { o.back--; continue; } const i = touch(o.x, o.y); if (i >= 0 && !s.players[i].ground) { s.players[i].airJump = 1; o.back = ORB_BACK; ev(s, 'orb', o.x * T + 16, o.y * T + 16, i); } }
    for (const e of s.extenders) if (!e.got && touch(e.x, e.y) >= 0) { e.got = true; s.ropeMax = ROPE_LONG; ev(s, 'extend', e.x * T + 16, e.y * T + 16); }
    if (s.race && s.key) s.players.forEach((p, i) => { if (!p.key && !p.dead && onTile(p, s.key.x, s.key.y)) { p.key = true; ev(s, 'key', s.key.x * T + 16, s.key.y * T + 16, i); } });
    else if (s.key && !s.hasKey && touch(s.key.x, s.key.y) >= 0) { s.hasKey = true; ev(s, 'key', s.key.x * T + 16, s.key.y * T + 16); }
    if (s.cp && !s.cpOn && touch(s.cp.x, s.cp.y) >= 0) { s.cpOn = true; ev(s, 'flag', s.cp.x * T + 16, s.cp.y * T + 8); }
    if (s.star && !s.hasStar && touch(s.star.x, s.star.y) >= 0) { s.hasStar = true; ev(s, 'star', s.star.x * T + 16, s.star.y * T + 16); }

    hazards(s);
    const hurtP = p => {
      const y = Math.floor((p.y + PH - 4) / T);
      if ([p.x + 3, p.x + PW - 3].some(x => tile(s, Math.floor(x / T), y) === '^')) return true;
      for (const l of s.lasers) if (p.x < l.x * T + 20 && p.x + PW > l.x * T + 12 && p.y < l.y * T + T && p.y + PH > l.y * T && laserOn(s, l.x)) return true;
      for (const m of s.saws) if (Math.hypot(p.x + PW / 2 - (m.px + 16), p.y + PH / 2 - (m.py + 16)) < (m.r || 14) + 9) return true;
      for (const a of s.arrows) if (hit(a.x, a.y, 14, 6, p)) return true;
      for (const c of s.icicles) if (c.st === 2 && hit(c.x * T + 8, c.py + 4, 16, 26, p)) return true;
      return p.y > s.H * T;
    };
    if (s.race) {
      s.players.forEach((p, i) => { if (!p.dead && hurtP(p)) { p.dead = s.mini === 'survive' ? 1e9 : 45; s.deaths++; ev(s, 'die1', p.x + PW / 2, p.y + PH / 2, i); p.y = -999; } });
      if (s.mini === 'coins') {
        while (s.coins.length < 3 && s.coinSpots.length) { const [x, y] = s.coinSpots[Math.floor(rand(s) * s.coinSpots.length)]; if (!s.coins.some(c => c.x === x && c.y === y)) s.coins.push({ x, y }); }
        s.coins = s.coins.filter(c => { const i = s.players.findIndex(p => !p.dead && onTile(p, c.x, c.y)); if (i < 0) return true; s.score[i]++; ev(s, 'coin', c.x * T + 16, c.y * T + 16, i); return false; });
        if (--s.left <= 0) { s.won = true; s.winner = topIdx(s.score); ev(s, 'win', s.W * T / 2, 200, s.winner); }
        s.tick++; return;
      }
      if (s.mini === 'bomb') { // 폭탄 돌리기: 닿으면 폭탄이 넘어감, 터질 때 들고 있으면 패배
        if (s.passCd) s.passCd--;
        const h0 = s.players[s.bomb];
        if (!s.passCd && h0 && !h0.dead) for (let j = 0; j < s.players.length; j++) {
          const b = s.players[j]; if (j === s.bomb || b.dead) continue;
          if (h0.x < b.x + PW + 3 && h0.x + PW + 3 > b.x && h0.y < b.y + PH + 3 && h0.y + PH + 3 > b.y) { s.bomb = j; s.passCd = 45; ev(s, 'pass', b.x, b.y, j); break; }
        }
        if (--s.left <= 0) {
          const hi = s.bomb, h = s.players[hi]; ev(s, 'boom', h.x + PW / 2, h.y + PH / 2, hi);
          const rest = s.players.map((p, i) => i).filter(i => i !== hi && !(s.players[i].dead > 1e8));
          if (rest.length <= 1) { s.won = true; s.winner = rest.length ? rest[0] : -1; }
          else { // 3명 이상: 터진 사람은 탈락, 남은 사람끼리 다시
            h.dead = 1e9; h.y = -999; s.bomb = rest[Math.floor(rand(s) * rest.length) % rest.length]; s.left = 600 + Math.floor(rand(s) * 600); s.passCd = 60;
          }
        }
        s.tick++; return;
      }
      if (s.mini === 'crown') { // 왕관 지키기: 혼자 구역 안에 있는 시간 모으기
        const z = s.zone, inZ = s.players.map(p => !p.dead && p.x + PW > z[0] * T && p.x < (z[0] + z[2]) * T && p.y + PH > z[1] * T && p.y < (z[1] + z[3]) * T);
        if (inZ.filter(Boolean).length === 1) { const i = inZ.indexOf(true); s.score[i]++; if (s.score[i] % 60 === 0) ev(s, 'tick', 0, 0); }
        const done = s.score.some(v => v >= 600) || --s.left <= 0;
        if (done) { s.won = true; s.winner = topIdx(s.score); ev(s, 'win', s.W * T / 2, 200, s.winner); }
        s.tick++; return;
      }
      if (s.mini === 'climb' && --s.left <= 0) { s.won = true; s.winner = -1; s.tick++; return; }
      if (s.mini === 'survive') {
        const alive = s.players.filter(p => !p.dead);
        if (alive.length <= 1 || --s.left <= 0) { s.won = true; s.winner = alive.length === 1 ? s.players.indexOf(alive[0]) : -1; ev(s, 'win', s.W * T / 2, 200, s.winner); }
        s.tick++; return;
      }
      const w = s.players.findIndex(p => !p.dead && (!s.key || p.key) && s.pieces.every(k => k.got) && s.door && onTile(p, s.door.x, s.door.y));
      if (w >= 0) { s.won = true; s.winner = w; ev(s, 'win', s.door.x * T + 16, s.door.y * T, w); }
      s.tick++; return;
    }
    if (s.players.some(hurtP)) { kill(s); s.tick++; return; }

    if (doorReady(s) && s.players.every(p => onTile(p, s.door.x, s.door.y))) { s.won = true; ev(s, 'win', s.door.x * T + 16, s.door.y * T); }
    s.tick++;
  }
  const doorReady = s => !!s.door && (!s.key || s.hasKey) && s.pieces.every(k => k.got);

  // 온라인용 상태 압축
  const r2 = v => Math.round(v * 100) / 100;
  const bits = a => a.reduce((n, v, i) => n | (v ? 1 << i : 0), 0);
  function snap(s) {
    return {
      tk: s.tick, tm: s.time, d: s.deaths, dy: s.dying, w: s.won ? 1 : 0, k: s.hasKey ? 1 : 0, st: s.hasStar ? 1 : 0, l: s.lever ? 1 : 0, ti: s.timer,
      o: bits(GATES.map(c => s.open[c])), r: s.ropes.map(r2), rm: s.ropeMax, red: s.red ? 1 : 0,
      c: s.crumbles.map(c => (c.gone ? -c.gone : c.t)),
      b: s.boxes.map(b => [r2(b.x), r2(b.y)]),
      pc: bits(s.pieces.map(k => k.got)), ex: bits(s.extenders.map(e => e.got)), ob: s.orbs.map(o => o.back),
      ic: s.icicles.map(c => [c.st, r2(c.py)]), cp: s.cpOn ? 1 : 0, wn: s.winner, mi: s.mini ? [s.score.slice(), 0, s.mini === 'bomb' ? 0 : s.left, s.tug, s.coins.map(c => [c.x, c.y]), s.bomb, s.mini === 'bomb' ? Math.min(s.left, 180) : 0, s.tugv.map(r2)] : 0, ar: s.arrows.map(a => [r2(a.x), a.y, a.dir]),
      p: s.players.map(p => [r2(p.x), r2(p.y), r2(p.vx), r2(p.vy), p.ground ? 1 : 0, p.hold ? 1 : 0, p.face, p.key ? 1 : 0, p.dead | 0]),
    };
  }
  function apply(s, n) {
    s.tick = n.tk; s.time = n.tm; s.deaths = n.d; s.dying = n.dy; s.won = !!n.w; s.hasKey = !!n.k; s.hasStar = !!n.st; s.lever = !!n.l; s.timer = n.ti | 0;
    s.ropes = Array.isArray(n.r) ? n.r : [n.r]; s.rope = s.ropes[0]; s.ropeMax = n.rm || ROPE; s.red = n.red !== 0; s.cpOn = !!n.cp;
    s.open = {}; GATES.forEach((c, i) => (s.open[c] = !!(n.o & (1 << i))));
    (n.c || []).forEach((v, i) => { const c = s.crumbles[i]; if (c) { c.gone = v < 0 ? -v : 0; c.t = v > 0 ? v : 0; } });
    (n.b || []).forEach((a, i) => { const b = s.boxes[i]; if (b) { b.x = a[0]; b.y = a[1]; } });
    s.pieces.forEach((k, i) => (k.got = !!(n.pc & (1 << i))));
    s.extenders.forEach((e, i) => (e.got = !!(n.ex & (1 << i))));
    (n.ob || []).forEach((v, i) => { if (s.orbs[i]) s.orbs[i].back = v; });
    (n.ic || []).forEach((a, i) => { const c = s.icicles[i]; if (c) { c.st = a[0]; c.py = a[1]; } });
    s.arrows = (n.ar || []).map(a => ({ x: a[0], y: a[1], dir: a[2] }));
    (n.p || []).forEach((a, i) => { const p = s.players[i]; if (p) Object.assign(p, { x: a[0], y: a[1], vx: a[2], vy: a[3], ground: !!a[4], hold: !!a[5], face: a[6], key: !!a[7], dead: a[8] | 0 }); });
    s.winner = n.wn ?? -1;
    if (n.mi) { s.score = Array.isArray(n.mi[0]) ? n.mi[0].slice() : [n.mi[0], n.mi[1]]; s.tugv = n.mi[7] || [0, 0]; s.left = n.mi[2]; s.tug = n.mi[3]; s.coins = (n.mi[4] || []).map(c => ({ x: c[0], y: c[1] })); s.bomb = n.mi[5] ?? -1; if (s.mini === 'bomb') s.left = n.mi[6] || 999; }
    placeMovers(s, s.tick);
  }
  const clone = s => ({
    ...s, gateT: s.gateT ? { ...s.gateT } : s.gateT, ropes: s.ropes.slice(), score: s.score.slice(), tugv: s.tugv.slice(), coins: s.coins.map(c => ({ ...c })), players: s.players.map(p => ({ ...p })), boxes: s.boxes.map(b => ({ ...b })), open: { ...s.open }, crumbles: s.crumbles.map(c => ({ ...c })),
    movers: s.movers.map(m => ({ ...m })), saws: s.saws.map(m => ({ ...m })), pieces: s.pieces.map(k => ({ ...k })), orbs: s.orbs.map(o => ({ ...o })),
    extenders: s.extenders.map(e => ({ ...e })), icicles: s.icicles.map(c => ({ ...c })), arrows: s.arrows.map(a => ({ ...a })), ev: [],
  });

  g.Engine = { tugDir, TUG_C, TUG_R, TUG_WIN, load, step, respawn, snap, apply, clone, tile, laserOn, laserOnLen, laserPhase, blinkPhase, blinkOn, doorReady, placeMovers, T, PW, PH, BOX, ROPE, LASER, LASER_ON, CRUMBLE, REGROW, DEATH, TIMER, BLINK, BLINK_ON };
})(typeof window !== 'undefined' ? window : globalThis);
