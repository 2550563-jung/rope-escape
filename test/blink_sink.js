// 깜빡이 블록이 켜져 있는 동안 그 위에 올라선 캐릭터가 블록 속으로 가라앉지 않는지
require('../js/engine.js'); const { Engine } = globalThis;
const rows = ['##########', '#........#', '#........#', '#........#', '#........#', '#...1....#', '#..YYYY..#', '#........#', '#........#', '#^^^^^^^^#', '##########'];
let sinks = 0, runs = 0, landings = 0;
for (let seed = 0; seed < 3000; seed++) {
  const s = Engine.load({ rows, par: 60, name: 't' }, { players: 1 });
  let r = seed * 9301 + 49297;
  const rnd = () => (r = (r * 233280 + 12345) % 2147483647) / 2147483647;
  runs++; let landed = false;
  for (let t = 0; t < 1500; t++) {
    const k = { left: rnd() < 0.15, right: rnd() < 0.15, jump: rnd() < 0.08, hold: false };
    Engine.step(s, [k]);
    const p = s.players[0], top = 6 * 32, b = p.y + p.h, onX = p.x + p.w > 3 * 32 + 1 && p.x < 7 * 32 - 1;
    if (!Engine.blinkOn(s, 'Y') || s.dying || !onX) { landed = false; continue; }
    if (Math.abs(b - top) < 0.5) { if (!landed) landings++; landed = true; }
    else if (b < top - 0.5) landed = false;
    else if (landed && b > top + 1) { sinks++; console.log('  가라앉음 seed', seed, 't', t, 'bottom-top', (b - top).toFixed(3)); break; }
  }
}
console.log(`착지 ${landings}번 중 가라앉음 ${sinks} (판 ${runs})`); process.exit(sinks ? 1 : 0);
