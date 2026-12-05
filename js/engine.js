// 화면과 무관한 게임 물리 (브라우저와 테스트에서 함께 사용)
(function (g) {
  const T = 32, PW = 22, PH = 28, GRAV = 0.6, JUMP = 12, SPEED = 3.6, ROPE = 160, ROPE_MIN = 40, REEL = 2.2;

  function load(level) {
    const s = { rows: level.rows, players: [], key: null, hasKey: false, lever: false, open: { A: false, B: false, G: false },
      rope: ROPE, won: false, deaths: 0, plates: [] };
    level.rows.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '1' || c === '2') s.players[+c - 1] = { sx: x * T + 5, sy: y * T + T - PH };
      if (c === 'K') s.key = { x, y };
      if (c === 'D') s.door = { x, y };
      if (c === 'a' || c === 'b' || c === 'L') s.plates.push({ x, y, c });
    }));
    s.players = s.players.filter(Boolean);
    respawn(s);
    return s;
  }
  function respawn(s) {
    s.players.forEach(p => Object.assign(p, { x: p.sx, y: p.sy, vx: 0, vy: 0, ground: false, hold: false, jumpHeld: false }));
    s.hasKey = false; s.lever = false; s.rope = ROPE; s.open = { A: false, B: false, G: false };
  }
  const tile = (s, x, y) => (s.rows[y] && s.rows[y][x]) || '#';
  const solid = (s, c) => c === '#' || ((c === 'A' || c === 'B' || c === 'G') && !s.open[c]);
  function blocked(s, x, y) {
    for (let j = Math.floor(y / T); j <= Math.floor((y + PH - 0.01) / T); j++)
      for (let i = Math.floor(x / T); i <= Math.floor((x + PW - 0.01) / T); i++)
        if (solid(s, tile(s, i, j))) return true;
    return false;
  }
  const overlapX = (a, b) => a.x < b.x + PW && a.x + PW > b.x;
  // 1px 단위 이동. 아래로 내려올 때는 친구 머리 위에 설 수 있음
  function move(s, p, dx, dy) {
    for (const [axis, d] of [['x', dx], ['y', dy]]) {
      let left = Math.abs(d); const sg = Math.sign(d);
      while (left > 0) {
        const st = Math.min(1, left), nx = p.x + (axis === 'x' ? st * sg : 0), ny = p.y + (axis === 'y' ? st * sg : 0);
        const onHead = axis === 'y' && sg > 0 && s.players.some(o => o !== p && overlapX(p, o) && p.y + PH <= o.y + 0.01 && ny + PH > o.y);
        if (blocked(s, nx, ny) || onHead) {
          if (axis === 'y') { if (sg > 0) p.ground = true; p.vy = 0; } else p.vx = 0;
          break;
        }
        p.x = nx; p.y = ny; left -= st;
      }
    }
  }
  function rope(s) {
    const [a, b] = s.players;
    const reeling = (a.hold && !b.ground) || (b.hold && !a.ground);
    if (reeling) s.rope = Math.max(ROPE_MIN, s.rope - REEL);
    else if (!a.hold && !b.hold) s.rope = ROPE;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d <= s.rope) return;
    const nx = dx / d, ny = dy / d, ex = d - s.rope;
    // 버티는 쪽은 안 움직이고, 땅에 선 쪽은 매달린 쪽보다 무거움
    const weight = p => (p.hold ? 0 : p.ground ? 0.25 : 1);
    let wa = weight(a), wb = weight(b);
    if (wa + wb === 0) return;
    const sum = wa + wb; wa /= sum; wb /= sum;
    const pull = (p, w, sx, sy) => {
      if (!w) return;
      const k = Math.min(ex * w, 8);
      const keep = p.ground;
      move(s, p, sx * k, sy * k);
      if (sy < 0 && k * -sy > 0.05) p.ground = false; else p.ground = p.ground || keep;
      const away = -(p.vx * sx + p.vy * sy);
      if (away > 0) { p.vx += sx * away; p.vy += sy * away; }
    };
    pull(a, wa, nx, ny); pull(b, wb, -nx, -ny);
  }
  // inputs[i] = {left,right,jump,hold}
  function step(s, inputs) {
    if (s.won) return;
    s.players.forEach((p, i) => {
      const k = inputs[i] || {};
      p.hold = !!k.hold && p.ground;
      const dir = p.hold ? 0 : (k.right ? 1 : 0) - (k.left ? 1 : 0);
      if (p.ground || dir) p.vx = dir * SPEED; else p.vx *= 0.96;
      if (k.jump && !p.jumpHeld && p.ground && !p.hold) p.vy = -JUMP;
      p.jumpHeld = !!k.jump;
      p.vy = Math.min(p.vy + GRAV, 11);
      p.ground = false;
      move(s, p, p.vx, p.vy);
    });
    if (s.players.length === 2) rope(s);
    const touching = (p, t) => p.x < t.x * T + T && p.x + PW > t.x * T && p.y < t.y * T + T && p.y + PH > t.y * T;
    const open = { A: false, B: false, G: s.lever };
    for (const pl of s.plates) if (s.players.some(p => touching(p, pl))) {
      if (pl.c === 'L') { s.lever = true; open.G = true; } else open[pl.c.toUpperCase()] = true;
    }
    // 게이트 자리에 사람이 있으면 닫히지 않음
    for (const c of ['A', 'B']) if (s.open[c] && !open[c]) {
      const inside = s.players.some(p => [[p.x, p.y], [p.x + PW - 0.01, p.y], [p.x, p.y + PH - 0.01], [p.x + PW - 0.01, p.y + PH - 0.01]]
        .some(([x, y]) => tile(s, Math.floor(x / T), Math.floor(y / T)) === c));
      if (inside) open[c] = true;
    }
    s.open = open;
    if (s.key && !s.hasKey && s.players.some(p => touching(p, s.key))) s.hasKey = true;
    const dead = s.players.some(p => {
      const y = Math.floor((p.y + PH - 4) / T);
      return [p.x + 3, p.x + PW - 3].some(x => tile(s, Math.floor(x / T), y) === '^');
    });
    if (dead) { s.deaths++; respawn(s); return; }
    if (s.hasKey && s.players.every(p => touching(p, s.door))) s.won = true;
  }
  g.Engine = { load, step, respawn, T, PW, PH, ROPE };
})(typeof window !== 'undefined' ? window : globalThis);
