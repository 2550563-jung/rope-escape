// 방마다 숨겨진 별(*)을 어려운 자리에 놓고, 자동 탐색으로 주울 수 있는지 확인: node tools/place-stars.js coop|solo [시작] [끝]
const fs = require('fs');
require('../js/levels.js'); require('../js/levels-gen.js'); require('../js/engine.js');
const { solve } = require('../test/solve.js');
const { LEVELS, Engine } = globalThis;
const mode = process.argv[2], from = +(process.argv[3] || 0), to = +(process.argv[4] || 999);
const out = {}, t0 = Date.now();
const keyOf = lv => LEVELS.hashOf(lv);
const done = new Set(); for (const f of fs.readdirSync('/tmp').filter(f => /^stars-.*\.json$/.test(f))) Object.keys(JSON.parse(fs.readFileSync('/tmp/' + f, 'utf8'))).forEach(k => done.add(k));
LEVELS[mode].slice(from, to).forEach((lv, k) => {
  if (done.has(keyOf(lv)) || lv.rows.some(r => r.includes('*'))) return;
  const i = from + k, s = Engine.load(lv), rows = lv.rows, H = rows.length, W = rows[0].length;
  const sp = s.players[0], spx = Math.floor(sp.sx / 32), door = s.door;
  const solid = (x, y) => '#IC-m(){}'.includes(rows[y][x]) || /[ABGHYyru]/.test(rows[y][x]);
  const cands = [];
  for (let y = 2; y <= 13; y++) for (let x = 1; x < W - 1; x++) {
    if (rows[y][x] !== '.') continue;
    let d = 1; while (y + d < H && rows[y + d][x] === '.') d++;
    const below = rows[y + d] ? rows[y + d][x] : '#';
    if (d < 2 || d > 6) continue;
    if (Math.abs(x - spx) + Math.abs(y - Math.floor(sp.sy / 32)) < 4) continue;
    if (door && Math.abs(x - door.x) + Math.abs(y - door.y) < 3) continue;
    if (s.key && Math.abs(x - s.key.x) + Math.abs(y - s.key.y) < 3) continue;
    let sc = d * 1.2 + (below === '^' ? 4 : 0) + (13 - y) * 0.3;
    if (s.lasers.some(l => Math.abs(l.x - x) <= 1)) sc += 2;
    if ((lv.saws || []).some(m => Math.abs(m.x - x) <= 1)) sc += 2;
    if (rows[y - 1][x] !== '.' || rows[y][x - 1] !== '.' || rows[y][x + 1] !== '.') sc += 1; // 구석
    cands.push({ x, y, sc });
  }
  cands.sort((a, b) => b.sc - a.sc);
  const tries = [];
  for (let n = 0; n < cands.length && tries.length < 7; n += Math.max(1, Math.floor(cands.length / 14))) tries.push(cands[n]);
  let got = null;
  for (const c of tries) {
    const r2 = rows.map((r, y) => (y === c.y ? r.slice(0, c.x) + '*' + r.slice(c.x + 1) : r));
    const r = solve({ ...lv, rows: r2 }, mode === 'coop' ? 5000 : 12000, { star: true });
    if (r.ok) { got = [c.x, c.y]; break; }
  }
  if (got) out[keyOf(lv)] = got;
  console.log(`${mode} ${i + 1}. ${lv.name}: ${got ? '별 ' + got.join(',') : '자리 못 찾음'} (${((Date.now() - t0) / 1000) | 0}초)`);
  fs.writeFileSync(`/tmp/stars-${mode}-more.json`, JSON.stringify(out));
});
