// 모든 맵이 실제로 클리어 가능한지 탐색으로 확인: node test/solve.js
require('../js/levels.js'); require('../js/engine.js');
const { LEVELS, Engine } = globalThis;
const one = [{}, { left: 1 }, { right: 1 }, { jump: 1 }, { left: 1, jump: 1 }, { right: 1, jump: 1 }];
const two = [...one, { hold: 1 }];
function dist(s) { // 벽을 무시하지 않는 타일 거리
  const field = t => { const d = new Map([[t.x + ',' + t.y, 0]]), q = [[t.x, t.y]];
    for (let h = 0; h < q.length; h++) { const [x, y] = q[h];
      for (const [a, b] of [[1,0],[-1,0],[0,1],[0,-1]]) { const i = x + a, j = y + b, k = i + ',' + j, c = s.rows[j] && s.rows[j][i];
        if (!c || c === '#' || c === '^' || d.has(k)) continue; d.set(k, d.get(x + ',' + y) + 1); q.push([i, j]); } }
    return d; };
  return field;
}
function solve(level) {
  const s0 = Engine.load(level), f = dist(s0);
  const fk = f(s0.key), fd = f(s0.door), lever = s0.plates.find(p => p.c === 'L'), fl = lever && f(lever);
  const at = (m, p) => m.get(Math.floor((p.x + 11) / 32) + ',' + Math.floor((p.y + 14) / 32)) ?? 99;
  const score = s => {
    const P = s.players;
    if (lever && !s.lever) return 3000 + at(fl, P[0]);
    if (!s.hasKey) return 2000 + Math.min(...P.map(p => at(fk, p))) * 3 + P.reduce((a, p) => a + at(fk, p), 0);
    return P.reduce((a, p) => a + at(fd, p), 0) * 4;
  };
  const acts = s0.players.length === 2 ? two.flatMap(a => two.map(b => [a, b])) : one.map(a => [a]);
  const heap = [], push = n => { heap.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p].f <= heap[i].f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c+1].f < heap[c].f) c++; if (heap[i].f <= heap[c].f) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } } return top; };
  const clone = s => ({ ...s, players: s.players.map(p => ({ ...p })), open: { ...s.open } });
  const seen = new Set(); push({ s: s0, f: score(s0), g: 0 });
  for (let n = 0; heap.length && n < 150000; n++) {
    const cur = pop();
    for (const a of acts) {
      const s = clone(cur.s);
      for (let i = 0; i < 8 && !s.won && s.deaths === cur.s.deaths; i++) Engine.step(s, a.map(k => ({ ...k, jump: k.jump && i < 7 })));
      if (s.won) return { ok: true, n, steps: cur.g + 1 };
      if (s.deaths > cur.s.deaths) continue;
      const key = s.players.map(p => [p.x / 8 | 0, p.y / 8 | 0, Math.round(p.vy / 3), p.ground ? 1 : 0].join()).join('|') + s.hasKey + s.lever + (s.rope / 30 | 0);
      if (seen.has(key)) continue; seen.add(key);
      push({ s, g: cur.g + 1, f: score(s) + (cur.g + 1) * 0.3 });
    }
  }
  return { ok: false, best: heap[0] && heap[0].s };
}
let bad = 0;
for (const mode of ['solo', 'coop']) for (const lv of LEVELS[mode]) {
  const r = solve(lv); if (!r.ok) bad++;
  console.log(mode, lv.name, r.ok ? 'OK' : 'FAIL', r.ok ? r.steps : JSON.stringify(r.best && { k: r.best.hasKey, p: r.best.players.map(p => [p.x | 0, p.y | 0]) }));
}
process.exit(bad ? 1 : 0);
