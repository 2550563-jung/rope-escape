// 화면과 무관한 게임 물리 (브라우저와 테스트에서 함께 사용)
(function (g) {
  'use strict';
  const T = 32, PW = 22, PH = 28, GRAV = 0.6, JUMP = 12, SPEED = 3.6, MAXFALL = 11,
    ROPE = 160, ROPE_MIN = 16, REEL = 2.2, SPRING = 16.5, COYOTE = 6, BUFFER = 7,
    CRUMBLE = 48, REGROW = 210, LASER = 180, LASER_ON = 100, DEATH = 50;

  const moverPos = (m, t) => { const o = (1 - Math.cos(2 * Math.PI * t / m.period)) / 2; return [(m.x + m.dx * o) * T, (m.y + m.dy * o) * T]; };
  const laserPhase = (s, x, t = s.tick) => (((Math.floor(t) + x * s.laserShift) % LASER) + LASER) % LASER;
  const laserOn = (s, x, t) => laserPhase(s, x, t) < LASER_ON;

  function load(level) {
    const s = {
      rows: level.rows, W: level.rows[0].length, H: level.rows.length, players: [], key: null, door: null,
      plates: [], springs: [], lasers: [], crumbles: [], cmap: {}, laserShift: level.laserShift || 0,
      movers: (level.movers || []).map(m => ({ ...m, w: m.w * T, h: 16, px: 0, py: 0 })),
      tick: 0, time: 0, deaths: 0, dying: 0, won: false, hasKey: false, lever: false, rope: ROPE,
      open: { A: false, B: false, G: false }, ev: [],
    };
    level.rows.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '1' || c === '2') s.players[+c - 1] = { sx: x * T + (T - PW) / 2, sy: y * T + T - PH };
      else if (c === 'K') s.key = { x, y };
      else if (c === 'D') s.door = { x, y };
      else if (c === 'a' || c === 'b' || c === 'L') s.plates.push({ x, y, c });
      else if (c === 'S') s.springs.push({ x, y });
      else if (c === 'z') s.lasers.push({ x, y });
      else if (c === 'C') { s.cmap[x + ',' + y] = s.crumbles.length; s.crumbles.push({ x, y, t: 0, gone: 0 }); }
    }));
    s.players = s.players.filter(Boolean);
    placeMovers(s, 0);
    respawn(s);
    return s;
  }
  function placeMovers(s, t) { for (const m of s.movers) [m.px, m.py] = moverPos(m, t); }
  function respawn(s) {
    s.players.forEach(p => Object.assign(p, { x: p.sx, y: p.sy, vx: 0, vy: 0, ground: true, hold: false, jumpHeld: true, coyote: 0, buf: 0, cut: false, face: 1 }));
    s.hasKey = false; s.lever = false; s.rope = ROPE; s.dying = 0;
    s.open = { A: false, B: false, G: false };
    s.crumbles.forEach(c => { c.t = 0; c.gone = 0; });
  }

  const tile = (s, x, y) => (y >= 0 && y < s.H && x >= 0 && x < s.W ? s.rows[y][x] : '#');
  function solidAt(s, x, y) {
    const c = tile(s, x, y);
    if (c === '#') return true;
    if (c === 'A' || c === 'B' || c === 'G') return !s.open[c];
    if (c === 'C') return !s.crumbles[s.cmap[x + ',' + y]].gone;
    return false;
  }
  const hitsRect = (x, y, r) => x < r.px + r.w && x + PW > r.px && y < r.py + r.h && y + PH > r.py;
  function blocked(s, x, y, skip) {
    for (let j = Math.floor(y / T); j <= Math.floor((y + PH - 0.01) / T); j++)
      for (let i = Math.floor(x / T); i <= Math.floor((x + PW - 0.01) / T); i++) if (solidAt(s, i, j)) return true;
    for (const m of s.movers) if (m !== skip && hitsRect(x, y, m)) return true;
    return false;
  }
  const overlapX = (a, b) => a.x < b.x + PW - 0.01 && a.x + PW - 0.01 > b.x;
  const onTile = (p, x, y) => p.x < x * T + T && p.x + PW > x * T && p.y < y * T + T && p.y + PH > y * T;

  // 1px 단위로 움직여서 벽을 뚫지 않음. 아래로 떨어질 때는 친구 머리 위에 설 수 있음
  function move(s, p, dx, dy, skip) {
    for (const axis of ['x', 'y']) {
      const d = axis === 'x' ? dx : dy, sg = Math.sign(d);
      let left = Math.abs(d);
      while (left > 1e-6) {
        let st = Math.min(1, left);
        const at = v => [p.x + (axis === 'x' ? v * sg : 0), p.y + (axis === 'y' ? v * sg : 0)];
        const stop = v => {
          const [nx, ny] = at(v);
          if (blocked(s, nx, ny, skip)) return true;
          return axis === 'y' && sg > 0 && s.players.some(o => o !== p && overlapX(p, o) && p.y + PH <= o.y + 0.01 && ny + PH > o.y);
        };
        if (stop(st)) {
          for (let k = 0; k < 4 && st > 0.05; k++) { st /= 2; if (!stop(st)) { [p.x, p.y] = at(st); } }
          if (axis === 'y') { if (sg > 0) p.ground = true; p.vy = 0; } else p.vx = 0;
          break;
        }
        [p.x, p.y] = at(st); left -= st;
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
    for (const m of s.movers) {
      const [nx, ny] = moverPos(m, s.tick + 1), dx = nx - m.px, dy = ny - m.py;
      let riders = [];
      if (!frozen) {
        riders = s.players.filter(p => Math.abs(p.y + PH - m.py) < 1.5 && p.x < m.px + m.w && p.x + PW > m.px);
        for (const r of [...riders]) for (const o of s.players) if (!riders.includes(o) && overlapX(o, r) && Math.abs(o.y + PH - r.y) < 1.5) riders.push(o);
      }
      m.px = nx; m.py = ny;
      if (frozen) continue;
      for (const p of riders) { move(s, p, dx, 0, m); move(s, p, 0, dy, m); }
      for (const p of s.players) if (!riders.includes(p) && hitsRect(p.x, p.y, m)) {
        move(s, p, dx, 0, m); move(s, p, 0, dy, m);
        if (hitsRect(p.x, p.y, m)) return kill(s);
      }
    }
  }

  function rope(s) {
    const [a, b] = s.players;
    if (a.hold !== b.hold) s.rope = Math.max(ROPE_MIN, s.rope - REEL);
    else if (!a.hold && !b.hold) s.rope = Math.min(ROPE, s.rope + 4);
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d <= s.rope || d < 1e-6) return;
    const nx = dx / d, ny = dy / d, ex = d - s.rope;
    // 버티는 쪽은 움직이지 않고, 땅에 선 쪽이 매달린 쪽보다 무거움
    const weight = p => (p.hold ? 0 : p.ground ? 0.25 : 1);
    let wa = weight(a), wb = weight(b);
    if (wa + wb === 0) return;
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
        if (solidAt(s, col, row) && !solidAt(s, col, row - 1) && p.y + PH - row * T <= 16 && !blocked(s, p.x, row * T - PH)) {
          p.y = row * T - PH; p.vy = 0; move(s, p, sx * 3, 0); p.ground = true;
        }
      }
      const away = -(p.vx * sx + p.vy * sy);
      if (away > 0) { p.vx += sx * away; p.vy += sy * away; }
    };
    pull(a, wa, nx, ny); pull(b, wb, -nx, -ny);
  }

  // inputs[i] = {left,right,jump,hold}
  function step(s, inputs) {
    s.ev.length = 0;
    if (s.won) return;
    if (s.dying) { updateMovers(s, true); s.tick++; if (--s.dying === 0) respawn(s); return; }
    s.time++;
    updateMovers(s, false);
    if (s.dying) { s.tick++; return; }
    const before = s.players.map(p => p.x);
    const standOn = s.players.map(p => s.players.findIndex(o => o !== p && overlapX(p, o) && Math.abs(p.y + PH - o.y) < 0.6));

    s.players.forEach((p, i) => {
      const k = inputs[i] || {}, wasGround = p.ground;
      p.coyote = p.ground ? COYOTE : Math.max(0, p.coyote - 1);
      p.buf = k.jump && !p.jumpHeld ? BUFFER : Math.max(0, p.buf - 1);
      p.jumpHeld = !!k.jump;
      p.hold = !!k.hold && p.ground;
      const dir = p.hold ? 0 : (k.right ? 1 : 0) - (k.left ? 1 : 0);
      if (dir) p.face = dir;
      if (p.ground || dir) p.vx = dir * SPEED; else p.vx *= 0.96;
      if (p.buf && p.coyote && !p.hold) {
        p.vy = -JUMP; p.buf = 0; p.coyote = 0; p.cut = true;
        ev(s, 'jump', p.x + PW / 2, p.y + PH, i);
      }
      if (p.cut && !k.jump && p.vy < -4) { p.vy = -4; p.cut = false; } // 짧게 누르면 낮게 점프
      if (p.vy >= 0) p.cut = false;
      p.vy = Math.min(p.vy + GRAV, MAXFALL);
      const fall = p.vy;
      p.ground = false;
      move(s, p, p.vx, p.vy);
      if (p.ground && !wasGround && fall > 5) ev(s, 'land', p.x + PW / 2, p.y + PH, i);
    });
    // 친구 머리 위에 서 있으면 같이 움직임
    standOn.forEach((j, i) => { if (j >= 0) { const dx = s.players[j].x - before[j]; if (dx) move(s, s.players[i], dx, 0); } });
    if (s.players.length === 2) rope(s);

    s.players.forEach((p, i) => {
      for (const sp of s.springs) if (p.vy >= 0 && p.x < sp.x * T + T - 4 && p.x + PW > sp.x * T + 4 && p.y + PH > sp.y * T + 18 && p.y + PH <= sp.y * T + T + 0.5) {
        p.vy = -SPRING; p.ground = false; p.cut = false; p.coyote = 0;
        ev(s, 'spring', sp.x * T + T / 2, sp.y * T + T, i);
      }
    });

    for (const c of s.crumbles) {
      if (c.gone) {
        if (c.gone > 1 || !s.players.some(p => onTile(p, c.x, c.y))) c.gone--;
        continue;
      }
      if (c.t) { if (++c.t > CRUMBLE) { c.t = 0; c.gone = REGROW; ev(s, 'break', c.x * T + 16, c.y * T + 16); } continue; }
      if (s.players.some(p => p.ground && Math.abs(p.y + PH - c.y * T) < 1.01 && p.x < c.x * T + T && p.x + PW > c.x * T)) {
        // 붙어 있는 무너지는 발판은 한꺼번에 흔들림
        for (let x = c.x; tile(s, x, c.y) === 'C'; x--) { const o = s.crumbles[s.cmap[x + ',' + c.y]]; if (!o.gone && !o.t) o.t = 1; }
        for (let x = c.x + 1; tile(s, x, c.y) === 'C'; x++) { const o = s.crumbles[s.cmap[x + ',' + c.y]]; if (!o.gone && !o.t) o.t = 1; }
        ev(s, 'crack', c.x * T + 16, c.y * T);
      }
    }

    const open = { A: false, B: false, G: s.lever };
    for (const pl of s.plates) if (s.players.some(p => onTile(p, pl.x, pl.y))) {
      if (pl.c === 'L') { if (!s.lever) ev(s, 'lever', pl.x * T + 16, pl.y * T + 16); s.lever = true; open.G = true; }
      else open[pl.c.toUpperCase()] = true;
    }
    // 게이트 자리에 사람이 있으면 닫히지 않음
    for (const c of ['A', 'B']) if (s.open[c] && !open[c]) {
      if (s.players.some(p => [[p.x, p.y], [p.x + PW - 0.01, p.y], [p.x, p.y + PH - 0.01], [p.x + PW - 0.01, p.y + PH - 0.01]]
        .some(([x, y]) => tile(s, Math.floor(x / T), Math.floor(y / T)) === c))) open[c] = true;
    }
    for (const c of ['A', 'B', 'G']) if (open[c] !== s.open[c]) ev(s, 'gate', 0, 0);
    s.open = open;

    if (s.key && !s.hasKey && s.players.some(p => onTile(p, s.key.x, s.key.y))) { s.hasKey = true; ev(s, 'key', s.key.x * T + 16, s.key.y * T + 16); }

    const hurt = s.players.some(p => {
      const y = Math.floor((p.y + PH - 4) / T);
      if ([p.x + 3, p.x + PW - 3].some(x => tile(s, Math.floor(x / T), y) === '^')) return true;
      for (const l of s.lasers) if (p.x < l.x * T + 20 && p.x + PW > l.x * T + 12 && p.y < l.y * T + T && p.y + PH > l.y * T && laserOn(s, l.x)) return true;
      return p.y > s.H * T;
    });
    if (hurt) { kill(s); s.tick++; return; }

    if (s.hasKey && s.door && s.players.every(p => onTile(p, s.door.x, s.door.y))) { s.won = true; ev(s, 'win', s.door.x * T + 16, s.door.y * T); }
    s.tick++;
  }

  // 온라인용 상태 압축
  const r2 = v => Math.round(v * 100) / 100;
  function snap(s) {
    return {
      tk: s.tick, tm: s.time, d: s.deaths, dy: s.dying, w: s.won ? 1 : 0, k: s.hasKey ? 1 : 0, l: s.lever ? 1 : 0,
      o: (s.open.A ? 1 : 0) | (s.open.B ? 2 : 0) | (s.open.G ? 4 : 0), r: r2(s.rope),
      c: s.crumbles.map(c => (c.gone ? -c.gone : c.t)),
      p: s.players.map(p => [r2(p.x), r2(p.y), r2(p.vx), r2(p.vy), p.ground ? 1 : 0, p.hold ? 1 : 0, p.face]),
    };
  }
  function apply(s, n) {
    s.tick = n.tk; s.time = n.tm; s.deaths = n.d; s.dying = n.dy; s.won = !!n.w; s.hasKey = !!n.k; s.lever = !!n.l; s.rope = n.r;
    s.open = { A: !!(n.o & 1), B: !!(n.o & 2), G: !!(n.o & 4) };
    (n.c || []).forEach((v, i) => { const c = s.crumbles[i]; if (c) { c.gone = v < 0 ? -v : 0; c.t = v > 0 ? v : 0; } });
    (n.p || []).forEach((a, i) => { const p = s.players[i]; if (p) Object.assign(p, { x: a[0], y: a[1], vx: a[2], vy: a[3], ground: !!a[4], hold: !!a[5], face: a[6] }); });
    placeMovers(s, s.tick);
  }
  const clone = s => ({ ...s, players: s.players.map(p => ({ ...p })), open: { ...s.open }, crumbles: s.crumbles.map(c => ({ ...c })), movers: s.movers.map(m => ({ ...m })), ev: [] });

  g.Engine = { load, step, respawn, snap, apply, clone, tile, laserOn, laserPhase, placeMovers, T, PW, PH, ROPE, LASER, LASER_ON, CRUMBLE, REGROW, DEATH };
})(typeof window !== 'undefined' ? window : globalThis);
