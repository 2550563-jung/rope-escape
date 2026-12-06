// 자동 탐색: 맵을 깰 수 있는지 확인 (브라우저 맵 에디터와 테스트에서 함께 사용)
(function (g) {
  'use strict';
  const Engine = g.Engine;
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
    const s0 = opts.start ? Engine.clone(opts.start) : Engine.load(level, opts.players ? { players: opts.players } : {});
    const fk = s0.key && field(s0, s0.key), fd = field(s0, s0.door), lever = s0.plates.find(p => p.c === 'L'), fl = lever && field(s0, lever);
    const fp = s0.pieces.map(k => field(s0, k)), fs = opts.star && s0.star && field(s0, s0.star);
    const at = (m, p) => m.get(Math.floor((p.x + 11) / 32) + ',' + Math.floor((p.y + 14) / 32)) ?? 60;
    const score = s => {
      if (opts.score) return opts.score(s);
      const P = s.players;
      if (fs && !s.hasStar) return 6000 + Math.min(...P.map(p => at(fs, p))) * 6;
      const left = s.pieces.map((k, i) => (k.got ? null : fp[i])).filter(Boolean);
      if (left.length) return 4000 + left.length * 300 + Math.min(...left.flatMap(f => P.map(p => at(f, p)))) * 6;
      if (lever && !s.lever) return 3000 + at(fl, P[0]) * 4;
      if (fk && !s.hasKey) return 2000 + Math.min(...P.map(p => at(fk, p))) * 6 + P.reduce((a, p) => a + at(fk, p), 0);
      return P.reduce((a, p) => a + at(fd, p), 0) * 5;
    };
    const timed = s0.movers.length || s0.lasers.length || s0.saws.length || s0.shooters.length || s0.icicles.length || s0.rows.some(r => /[Yy]/.test(r));
    let acts;
    if (s0.players.length === 2) acts = two.flatMap(a => two.map(b => [a, b]));
    else if (s0.players.length >= 3) {
      // 3명 이상: 모든 조합은 너무 많아서, 같이 움직이기 / 한 명만 다르게 / 한 명만 쉬기 / 한 명 끌어당기기 조합만
      const N = s0.players.length, ids = [...Array(N).keys()];
      const set = new Map(), add = a => set.set(JSON.stringify(a), a);
      for (const a of one) add(ids.map(() => a));
      for (let i = 0; i < N; i++) for (const b of two) for (const a of [{}, ...one.slice(1, 3)]) add(ids.map(k => (k === i ? b : a)));
      for (let i = 0; i < N; i++) for (const a of one) add(ids.map(k => (k === i ? {} : a)));
      // 줄 가운데 매달린 사람은 양쪽이 같이 끌어당겨야 올라옴
      const H = { hold: 1 };
      add(ids.map(() => H));
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) add(ids.map(k => (k === i || k === j ? H : {})));
      acts = [...set.values()];
    } else acts = one.map(a => [a]);
    const heap = [];
    const push = n => { heap.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p].f <= heap[i].f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++; if (heap[i].f <= heap[c].f) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } } return top; };
    const seen = new Set();
    let best = s0, bestH = score(s0);
    push({ s: s0, f: score(s0), g: 0, path: null });
    for (let n = 0; heap.length && n < limit; n++) {
      const cur = pop();
      for (const a of acts) {
        const s = Engine.clone(cur.s);
        for (let i = 0; i < CHUNK && !s.won && !s.dying; i++) Engine.step(s, a);
        if ((s.won && (!opts.star || s.hasStar)) || (opts.goal && !s.dying && opts.goal(s))) return { ok: true, n, ticks: s.time, s, path: { a, prev: cur.path } };
        if (s.won) continue;
        if (s.dying || s.deaths) continue;
        const g = opts.grid || (s.players.length >= 3 ? (s.players.length >= 4 ? 12 : 10) : 6); // 3명은 상태가 너무 많아 더 크게 묶음
        const key = s.players.map(p => [p.x / g | 0, p.y / g | 0, p.ground ? 0 : Math.round(p.vy / 4), p.ground ? 1 : 0].join()).join('|') +
          (s.hasKey ? 'k' : '') + (s.hasStar ? 's' : '') + (s.lever ? 'l' : '') + (s.red ? 'r' : '') + (s.timer / 40 | 0) + (s.rope / 30 | 0) + s.ropeMax + s.crumbles.map(c => (c.gone ? 'g' : c.t ? 't' : '')).join('') +
          s.boxes.map(b => (b.x / 8 | 0) + ':' + (b.y / 8 | 0)).join(',') + s.pieces.map(k => (k.got ? 1 : 0)).join('') + s.orbs.map(o => (o.back ? 1 : 0)).join('') + s.players.map(p => p.airJump).join('') +
          (timed ? '@' + (Math.floor(s.tick / CHUNK) % (720 / CHUNK)) : '');
        if (seen.has(key)) continue; seen.add(key);
        const h = score(s);
        if (h < bestH) { // 이어 풀기용: 가만히 있어도 죽지 않는 상태만 '가장 좋은 상태'로 기억
          const c = Engine.clone(s), idle = s.players.map(() => ({}));
          for (let i = 0; i < 40 && !c.dying; i++) Engine.step(c, idle);
          if (!c.dying && !c.deaths) { bestH = h; best = s; }
        }
        push({ s, g: cur.g + 1, f: h + (cur.g + 1) * 0.4, path: { a, prev: cur.path } });
      }
    }
    return { ok: false, best, bestH };
  }
  g.Solver = { solve };
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
