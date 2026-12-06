// 자동 맵 생성기: node tools/generate.js
// 무작위로 맵을 만들고, 자동 탐색으로 깰 수 있는 것만 골라 난이도 순으로 저장합니다.
const fs = require('fs'), path = require('path');
require('../js/levels.js'); require('../js/engine.js');
const { solve } = require('../test/solve.js');
const { LEVELS } = globalThis;
const TARGET = 50, W = 30, H = 17;

function rngFrom(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function gen(seed, diff, coop, hell = false) {
  const rng = rngFrom(seed), ri = (a, b) => a + Math.floor(rng() * (b - a + 1)), pick = a => a[Math.floor(rng() * a.length)];
  const m = Array.from({ length: H }, () => Array(W).fill('.'));
  for (let x = 0; x < W; x++) { m[0][x] = '#'; m[16][x] = '#'; }
  for (let y = 0; y < H; y++) { m[y][0] = '#'; m[y][W - 1] = '#'; }
  const surf = Array(W).fill(15), movers = [], used = new Set();
  const col = (x, sy) => { for (let y = sy; y <= 15; y++) m[y][x] = '#'; surf[x] = sy; };
  const pit = x => { m[15][x] = '^'; surf[x] = 16; };
  let x = 1, sy = 15 - (rng() < 0.4 ? ri(1, 3) : 0);
  for (let i = 0; i < 4; i++) col(x++, sy);
  m[sy - 1][1] = '1'; if (coop) m[sy - 1][3] = '2';
  const flat = n => { for (let i = 0; i < n && x < 26; i++) col(x++, sy); };
  const types = ['pit', 'step', 'spike', 'crumble', 'mover', 'laser', 'spring', coop ? 'gate' : 'lever'];
  const weights = [3, 3, 2 + diff * 2, 1 + diff * 3, 1 + diff * 2, 1 + diff * 3, 1 + diff, 1.2];
  if (hell) { types.push('ice', 'blink', 'orb', 'saw', 'conveyor', 'wind'); weights.push(2, 2.5, 2, 2.5, 2, 2); weights[0] = 1; weights[1] = 1.5; }
  const saws = [];
  const choose = () => { let r = rng() * weights.reduce((a, b) => a + b); for (let i = 0; i < types.length; i++) if ((r -= weights[i]) < 0) return types[i]; return 'pit'; };
  let laser = false;
  let stuck = 0;
  while (x < 24) {
    if (++stuck > 30) { flat(1); stuck = 0; continue; }
    const room = 25 - x, t = choose();
    if (used.has(t) && (t === 'gate' || t === 'lever' || t === 'spring')) continue;
    if (t === 'pit' && room >= 3) {
      const w = Math.min(room - 1, ri(2, 2 + Math.round(2 * diff)));
      for (let i = 0; i < w; i++) pit(x++);
      flat(ri(1, 2));
    } else if (t === 'step' && room >= 3) {
      const maxUp = coop ? (diff > 0.4 ? 4 : 3) : 3, up = rng() < 0.6;
      const ns = Math.max(7, Math.min(15, up ? sy - ri(1, maxUp) : sy + ri(1, 4)));
      sy = ns; flat(ri(2, 3));
    } else if (t === 'spike' && room >= 3) {
      const w = ri(1, 1 + Math.round(diff * 2));
      for (let i = 0; i < w && x < 25; i++) { col(x, sy); m[sy][x] = '^'; surf[x] = sy + 1; x++; }
      flat(ri(1, 2));
    } else if (t === 'crumble' && room >= 5) {
      const w = Math.min(room - 1, ri(3, 4 + Math.round(4 * diff)));
      if (sy >= 15) { flat(1); continue; } // 바닥 높이에서는 무너져도 안전하므로 만들지 않음
      for (let i = 0; i < w; i++) { pit(x); m[sy][x] = 'C'; x++; }
      flat(ri(1, 2));
    } else if (t === 'mover' && room >= 7 && sy < 15) {
      const pw = coop ? 4 : 3, w = Math.min(room - 1, ri(pw + 3, pw + 3 + Math.round(4 * diff)));
      movers.push({ x, y: sy, w: pw, dx: w - pw, dy: 0, period: ri(Math.round(400 - diff * 160), 420) });
      for (let i = 0; i < w; i++) pit(x++);
      flat(2);
    } else if (t === 'laser' && room >= 4) {
      flat(1); for (let y = 1; y < sy; y++) m[y][x] = 'z'; col(x++, sy); flat(2); laser = true;
    } else if (t === 'ice' && room >= 5) {
      const n = ri(2, 3); for (let i = 0; i < n; i++) { col(x, sy); m[sy][x] = 'I'; x++; }
      const w = Math.min(room - n - 1, ri(2, 3)); for (let i = 0; i < w; i++) pit(x++); flat(1);
    } else if (t === 'blink' && room >= 7 && sy <= 13) {
      const w = Math.min(room - 1, ri(4, 7)); for (let i = 0; i < w; i++) { pit(x); m[sy][x] = (Math.floor(i / 2) % 2) ? 'y' : 'Y'; x++; } flat(1);
    } else if (t === 'orb' && room >= 8) {
      const w = Math.min(room - 1, ri(6, 8)); m[sy - 2][x + Math.floor(w / 2)] = 'o'; for (let i = 0; i < w; i++) pit(x++); flat(1);
    } else if (t === 'saw' && room >= 6) {
      flat(1); saws.push({ x: x + 1, y: sy - 2, dx: 0, dy: -ri(3, 5), period: ri(90, 150), r: 14 }); flat(4);
    } else if (t === 'conveyor' && room >= 6) {
      const d = rng() < 0.5 ? ')' : '('; const n = ri(3, 5); for (let i = 0; i < n; i++) { col(x, sy); m[sy][x] = d; x++; }
      const w = Math.min(room - n - 1, ri(2, 3)); for (let i = 0; i < w; i++) pit(x++); flat(1);
    } else if (t === 'wind' && room >= 8) {
      const w = Math.min(room - 1, ri(6, 8)); const dch = '>';
      for (let i = 0; i < w; i++) { for (let y = Math.max(1, sy - 6); y < sy; y++) if (m[y][x] === '.') m[y][x] = dch; pit(x++); } flat(1);
    } else if (t === 'spring' && room >= 4 && sy >= 11) {
      col(x, sy); m[sy - 1][x] = 'S'; x++; flat(1); sy = Math.max(6, sy - ri(4, 6)); flat(2);
    } else if ((t === 'gate' || t === 'lever') && room >= 7) {
      const g0 = x;
      flat(7);
      const gx = g0 + 3;
      for (let y = 1; y < sy; y++) m[y][gx] = y >= sy - 3 ? (coop ? 'A' : 'G') : '#';
      if (coop) { m[sy - 1][g0 + 1] = 'a'; m[sy - 1][g0 + 5] = 'a'; } else m[sy - 1][g0 + 1] = 'L';
    } else continue;
    stuck = 0; used.add(t);
  }
  while (x < W - 1) col(x++, sy);
  m[sy - 1][27] = 'D';
  // 열쇠: 길 위 어딘가, 어려울수록 높게
  for (let tries = 0; tries < 40; tries++) {
    const kx = ri(6, 24), base = Math.min(surf[kx], 15), ky = base - 1 - ri(0, Math.round(diff * 3));
    if (ky >= 2 && m[ky][kx] === '.' && m[ky + 1] && !['z', 'A', 'G'].includes(m[ky + 1][kx])) { m[ky][kx] = 'K'; break; }
  }
  if (!m.some(r => r.includes('K'))) return null;
  return { rows: m.map(r => r.join('')), movers, saws, laserShift: laser ? ri(10, 50) : 0, used: [...used] };
}

const HINTS = {
  crumble: '갈색 발판은 금방 무너져요', mover: '움직이는 발판을 타요', laser: '레이저가 꺼질 때를 노려요',
  spring: '스프링으로 높이 뛰어요', gate: '발판을 밟으면 철문이 열려요', lever: '레버를 당겨 철문을 열어요', step: '높은 곳은 친구 머리를 밟고 올라가요',
};
const TIERS = [['쉬움', 0.25], ['보통', 0.5], ['어려움', 0.75], ['극악', 1]];

function build(coop) {
  const name = coop ? 'coop' : 'solo', hand = LEVELS[name], need = TARGET - hand.length, found = [];
  let seed = coop ? 1000 : 1, tried = 0;
  const t0 = Date.now();
  while (found.length < need * 1.4 && tried < need * 8) {
    tried++;
    const diff = Math.min(1, (found.length / (need * 1.4)) * 1.1);
    const g = gen(seed++, diff, coop);
    if (!g) continue;
    const lv = { name: 'x', hint: '', par: 99, rows: g.rows, movers: g.movers, laserShift: g.laserShift };
    const r = solve(lv, coop ? 6000 : 15000);
    if (!r.ok) continue;
    found.push({ ...lv, score: r.n + g.used.length * 400 + diff * 3000, ticks: r.ticks, used: g.used });
    process.stdout.write(`\r${name}: 검증 통과 ${found.length}개 / 시도 ${tried}개 (${((Date.now() - t0) / 1000).toFixed(0)}초)   `);
  }
  console.log();
  found.sort((a, b) => a.score - b.score);
  const pickN = found.filter((_, i) => i % Math.max(1, found.length / need) < 1).slice(0, need);
  while (pickN.length < need && found.length > pickN.length) pickN.push(found[found.length - 1 - (need - pickN.length)]);
  return pickN.map((lv, i) => {
    const n = hand.length + i + 1, tier = TIERS.find(t => (i + 1) / need <= t[1])[0];
    const { name, hint } = require('./naming.js').nameLevel(lv, i * 7 + (coop ? 3 : 0));
    return { name, tier, hint, par: Math.ceil(lv.ticks / 60 * 2 + 5), rows: lv.rows, movers: lv.movers, laserShift: lv.laserShift };
  });
}

if (require.main === module) {
const out = { coop: build(true), solo: build(false) };
fs.writeFileSync(path.join(__dirname, '../js/levels-gen.js'),
  '// tools/generate.js로 자동 생성된 맵 (모두 자동 탐색으로 클리어 확인됨)\n(function (g) {\n  const G = ' + JSON.stringify(out) +
  ';\n  g.LEVELS.coop.push(...G.coop); g.LEVELS.solo.push(...G.solo);\n})(typeof window !== \'undefined\' ? window : globalThis);\n');
console.log(`완료: 협동 ${LEVELS.coop.length + out.coop.length}개, 혼자 ${LEVELS.solo.length + out.solo.length}개`);
}
module.exports = { gen };
