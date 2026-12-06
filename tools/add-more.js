// 방이 모드마다 100개가 되도록 자동 생성 방을 단계별로 추가: node tools/add-more.js
const fs = require('fs'), path = require('path');
const { gen } = require('./generate.js');
const { solve } = require('../test/solve.js');
const { nameLevel } = require('./naming.js');
require('../js/levels-gen.js');
const { LEVELS } = globalThis;
const P = path.join(__dirname, '../js/levels-gen.js');
const src = fs.readFileSync(P, 'utf8'), json = src.match(/const G = (\{.*\});\n/s)[1], G = JSON.parse(json);
const TIERS = [['쉬움', 0, 0.25, false], ['보통', 0.25, 0.55, false], ['어려움', 0.55, 0.95, false], ['극악', 1, 1.35, true]];
for (const [mode, coop] of [['coop', true], ['solo', false]]) {
  const need = 100 - LEVELS[mode].length; if (need <= 0) continue;
  const per = TIERS.map((_, i) => Math.floor(need / 4) + (i < need % 4 ? 1 : 0));
  const seen = new Set(LEVELS[mode].map(l => l.rows.join('')));
  let seed = coop ? 90000 : 80000;
  TIERS.forEach(([tier, lo, hi, hell], ti) => {
    const got = [], t0 = Date.now();
    while (got.length < per[ti] && Date.now() - t0 < 240000) {
      const diff = lo + Math.random() * (hi - lo), g = gen(seed++, diff, coop, hell);
      if (!g || seen.has(g.rows.join('')) || (hell && g.used.length < 4)) continue;
      const lv = { rows: g.rows, movers: g.movers, saws: g.saws, laserShift: g.laserShift };
      const r = solve(lv, coop ? (hell ? 9000 : 6000) : (hell ? 25000 : 15000));
      if (!r.ok) continue;
      seen.add(g.rows.join('')); got.push({ ...lv, ticks: r.ticks });
      process.stdout.write(`\r${mode} ${tier}: ${got.length}/${per[ti]} (${((Date.now() - t0) / 1000) | 0}초)   `);
    }
    console.log();
    const at = G[mode].map(l => l.tier).lastIndexOf(tier) + 1;
    const add = got.map((c, k) => { const nm = nameLevel(c, (at + k) * 7 + 11); return { name: nm.name, tier, hint: nm.hint, par: Math.ceil(c.ticks / 60 * (hell ? 1.6 : 2) + (hell ? 4 : 5)), rows: c.rows, movers: c.movers, saws: c.saws, laserShift: c.laserShift }; });
    G[mode].splice(at, 0, ...add);
  });
}
fs.writeFileSync(P, src.replace(json, JSON.stringify(G)));
console.log('완료');
