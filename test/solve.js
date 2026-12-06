// 모든 맵이 실제로 클리어 가능한지 탐색으로 확인: node test/solve.js [solo|coop] [번호]
require('../js/levels.js'); if (require('fs').existsSync(__dirname + '/../js/levels-gen.js')) require('../js/levels-gen.js'); if (require('fs').existsSync(__dirname + '/../js/stars.js')) require('../js/stars.js'); require('../js/engine.js');
const { LEVELS, Engine } = globalThis;
const CHUNK = 8;
const one = [{}, { left: 1 }, { right: 1 }, { jump: 1 }, { left: 1, jump: 1 }, { right: 1, jump: 1 }];
const two = [...one, { hold: 1 }];

function field(s, t) { // 벽·가시를 피한 타일 거리
  const d = new Map([[t.x + ',' + t.y, 0]]), q = [[t.x, t.y]];
  for (let h = 0; h < q.length; h++) {
    const [x, y] = q[h];
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const i = x + a, j = y + b, k = i + ',' + j, c = Engine.tile(s, i, j);
      if ('#^Im(){}'.includes(c) || d.has(k)) continue;
      d.set(k, d.get(x + ',' + y) + 1); q.push([i, j]);
    }
  }
  return d;
}

function solve(level, limit = 250000, opts = {}) {
  const s0 = Engine.load(level);
  const fk = s0.key && field(s0, s0.key), fd = field(s0, s0.door), lever = s0.plates.find(p => p.c === 'L'), fl = lever && field(s0, lever);
  const fp = s0.pieces.map(k => field(s0, k)), fs = opts.star && s0.star && field(s0, s0.star);
  const at = (m, p) => m.get(Math.floor((p.x + 11) / 32) + ',' + Math.floor((p.y + 14) / 32)) ?? 60;
  const score = s => {
    const P = s.players;
    if (fs && !s.hasStar) return 6000 + Math.min(...P.map(p => at(fs, p))) * 6;
    const left = s.pieces.map((k, i) => (k.got ? null : fp[i])).filter(Boolean);
    if (left.length) return 4000 + left.length * 300 + Math.min(...left.flatMap(f => P.map(p => at(f, p)))) * 6;
    if (lever && !s.lever) return 3000 + at(fl, P[0]) * 4;
    if (fk && !s.hasKey) return 2000 + Math.min(...P.map(p => at(fk, p))) * 6 + P.reduce((a, p) => a + at(fk, p), 0);
    return P.reduce((a, p) => a + at(fd, p), 0) * 5;
  };
  const timed = s0.movers.length || s0.lasers.length || s0.saws.length || s0.shooters.length || s0.icicles.length || s0.rows.some(r => /[Yy]/.test(r));
  const acts = s0.players.length === 2 ? two.flatMap(a => two.map(b => [a, b])) : one.map(a => [a]);
  const heap = [];
  const push = n => { heap.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p].f <= heap[i].f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++; if (heap[i].f <= heap[c].f) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } } return top; };
  const seen = new Set();
  push({ s: s0, f: score(s0), g: 0, path: null });
  for (let n = 0; heap.length && n < limit; n++) {
    const cur = pop();
    for (const a of acts) {
      const s = Engine.clone(cur.s);
      for (let i = 0; i < CHUNK && !s.won && !s.dying; i++) Engine.step(s, a);
      if (s.won && (!opts.star || s.hasStar)) return { ok: true, n, ticks: s.time, path: { a, prev: cur.path } };
      if (s.won) continue;
      if (s.dying || s.deaths) continue;
      const key = s.players.map(p => [p.x / 6 | 0, p.y / 6 | 0, Math.round(p.vy / 3), p.ground ? 1 : 0].join()).join('|') +
        (s.hasKey ? 'k' : '') + (s.hasStar ? 's' : '') + (s.lever ? 'l' : '') + (s.red ? 'r' : '') + (s.timer / 40 | 0) + (s.rope / 30 | 0) + s.ropeMax + s.crumbles.map(c => (c.gone ? 'g' : c.t ? 't' : '')).join('') +
        s.boxes.map(b => (b.x / 8 | 0) + ':' + (b.y / 8 | 0)).join(',') + s.pieces.map(k => (k.got ? 1 : 0)).join('') + s.orbs.map(o => (o.back ? 1 : 0)).join('') + s.players.map(p => p.airJump).join('') +
        (timed ? '@' + (Math.floor(s.tick / CHUNK) % (720 / CHUNK)) : '');
      if (seen.has(key)) continue; seen.add(key);
      push({ s, g: cur.g + 1, f: score(s) + (cur.g + 1) * 0.4, path: { a, prev: cur.path } });
    }
  }
  return { ok: false, best: heap[0] && heap[0].s };
}

if (require.main === module) {
  const [onlyMode, onlyIdx] = process.argv.slice(2);
  let bad = 0;
  for (const mode of ['solo', 'coop']) LEVELS[mode].forEach((lv, i) => {
    if (onlyMode && onlyMode !== mode) return;
    if (onlyIdx && +onlyIdx !== i + 1) return;
    const t0 = Date.now(), r = solve(lv);
    if (!r.ok) bad++;
    const sec = r.ok ? (r.ticks / 60).toFixed(1) : '-';
    console.log(`${mode} ${i + 1}. ${lv.name}: ${r.ok ? 'OK' : 'FAIL'} 탐색 ${sec}초 / 목표 ${lv.par}초 (${Date.now() - t0}ms)` +
      (r.ok ? '' : ' ' + JSON.stringify(r.best && { k: r.best.hasKey, p: r.best.players.map(p => [p.x | 0, p.y | 0]) })));
    if (r.ok && r.ticks / 60 > lv.par) console.log('  ⚠ 목표 시간이 탐색 결과보다 짧음');
  });
  process.exit(bad ? 1 : 0);
}
module.exports = { solve };
