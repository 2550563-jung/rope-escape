// 극악 단계만 새 기믹을 넣어 더 어렵게 다시 만듦: node tools/regen-hell.js
const fs = require('fs'), path = require('path');
const { gen } = require('./generate.js');
const { solve } = require('../test/solve.js');
const { nameLevel } = require('./naming.js');
const P = path.join(__dirname, '../js/levels-gen.js');
const src = fs.readFileSync(P, 'utf8'), json = src.match(/const G = (\{.*\});\n/s)[1], G = JSON.parse(json);
const MAX_MS = +(process.argv[2] || 240) * 1000;
for (const [mode, coop] of [['coop', true], ['solo', false]]) {
  const need = G[mode].filter(l => l.tier === '극악').length, found = [], t0 = Date.now();
  let seed = coop ? 70000 : 50000, tried = 0;
  while (Date.now() - t0 < MAX_MS && found.length < need * 3) {
    tried++;
    const diff = 1 + Math.random() * 0.35, g = gen(seed++, diff, coop, true);
    if (!g || g.used.length < 4) continue;
    const lv = { rows: g.rows, movers: g.movers, saws: g.saws, laserShift: g.laserShift };
    const r = solve(lv, coop ? 9000 : 25000);
    if (!r.ok) continue;
    found.push({ ...lv, n: r.n, ticks: r.ticks });
    process.stdout.write(`\r${mode}: 극악 후보 ${found.length}개 / 시도 ${tried}개 (${((Date.now() - t0) / 1000) | 0}초)   `);
  }
  console.log();
  found.sort((a, b) => b.n - a.n);
  const pick = found.slice(0, need).reverse();
  if (pick.length < need) { console.log(mode, '후보 부족 — 기존 극악 유지 일부'); }
  let k = 0;
  G[mode] = G[mode].map((lv, i) => {
    if (lv.tier !== '극악' || k >= pick.length) return lv;
    const c = pick[k++], nm = nameLevel(c, i * 7 + 5);
    return { name: nm.name, tier: '극악', hint: nm.hint, par: Math.ceil(c.ticks / 60 * 1.6 + 4), rows: c.rows, movers: c.movers, saws: c.saws, laserShift: c.laserShift };
  });
  console.log(mode, '극악 교체', k, '개');
}
fs.writeFileSync(P, src.replace(json, JSON.stringify(G)));
