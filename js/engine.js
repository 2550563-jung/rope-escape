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
  const laserOn = (s, x, t) => laserPhase(s, x, t) < LASER_ON;
  const blinkPhase = (s, t = s.tick) => ((Math.floor(t) % BLINK) + BLINK) % BLINK;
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
    s.race = !!opts.race; s.winner = -1;
    if (s.race && s.players.length === 1) s.players.push({ ...s.players[0], sx: s.players[0].sx + 2 });
    // 3~4인 협동: 2P 옆 빈자리에 3P, 4P를 세움
    const want = Math.max(1, Math.min(4, opts.players || s.players.length));
    if (!s.race && s.players.length >= 2) {
      const base = s.players[1], free = x => { const i = Math.floor((x + PW / 2) / T), j = Math.floor((base.sy + PH / 2) / T); return !SOLID.has(tile(s, i, j)) && SOLID.has(tile(s, i, j + 1)) || tile(s, i, j + 1) === 'C'; };
      for (let k = s.players.length; k < want; k++) {
        let x = null;
        for (const d of [26, 52, 78, -26, -52, -78, 104, -104]) { const cx = base.sx + d; if (free(cx) && !s.players.some(p => Math.abs(p.sx - cx) < 22)) { x = cx; break; } }
        s.players.push({ w: PW, h: PH, sx: x == null ? base.sx : x, sy: base.sy });
      }
      s.players.length = Math.max(2, want);
    }
    s.collide = s.players.length > 1;
    placeMovers(s, 0);
    respawn(s);
    return s;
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
    if (a.hold !== b.hold) len = Math.max(ROPE_MIN, len - REEL);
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
    if (s.dying) { updateMovers(s, true); s.tick++; if (--s.dying === 0) respawn(s, true); return; }
    s.time++;
    updateMovers(s, false);
    if (s.dying) { s.tick++; return; }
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
      p.hold = !!k.hold && p.ground;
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
        p.vy = k.jump ? -3 : k.hold ? 0 : Math.min(p.vy + GRAV, 1.6); p.buf = 0; p.cut = false;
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
      if (c.t) { if (++c.t > CRUMBLE) { c.t = 0; c.gone = REGROW; ev(s, 'break', c.x * T + 16, c.y * T + 16); } continue; }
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
      else if (pl.c === 'T') { if (s.timer < TIMER - 30) ev(s, 'button', pl.x * T + 16, pl.y * T + 28); s.timer = TIMER; }
      else if (pl.c === 'Z') zNow = true;
      else open[pl.c.toUpperCase()] = true;
    }
    if (zNow && !s.zDown) { s.red = !s.red; ev(s, 'switch', 0, 0); }
    s.zDown = zNow;
    if (s.timer > 0) open.H = true;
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
      s.players.forEach((p, i) => { if (!p.dead && hurtP(p)) { p.dead = 45; s.deaths++; ev(s, 'die1', p.x + PW / 2, p.y + PH / 2, i); p.y = -999; } });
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
      ic: s.icicles.map(c => [c.st, r2(c.py)]), cp: s.cpOn ? 1 : 0, wn: s.winner, ar: s.arrows.map(a => [r2(a.x), a.y, a.dir]),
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
    placeMovers(s, s.tick);
  }
  const clone = s => ({
    ...s, ropes: s.ropes.slice(), players: s.players.map(p => ({ ...p })), boxes: s.boxes.map(b => ({ ...b })), open: { ...s.open }, crumbles: s.crumbles.map(c => ({ ...c })),
    movers: s.movers.map(m => ({ ...m })), saws: s.saws.map(m => ({ ...m })), pieces: s.pieces.map(k => ({ ...k })), orbs: s.orbs.map(o => ({ ...o })),
    extenders: s.extenders.map(e => ({ ...e })), icicles: s.icicles.map(c => ({ ...c })), arrows: s.arrows.map(a => ({ ...a })), ev: [],
  });

  g.Engine = { load, step, respawn, snap, apply, clone, tile, laserOn, laserPhase, blinkPhase, blinkOn, doorReady, placeMovers, T, PW, PH, BOX, ROPE, LASER, LASER_ON, CRUMBLE, REGROW, DEATH, TIMER, BLINK, BLINK_ON };
})(typeof window !== 'undefined' ? window : globalThis);
