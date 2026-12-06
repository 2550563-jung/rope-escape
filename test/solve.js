// 모든 맵이 실제로 클리어 가능한지 탐색으로 확인: node test/solve.js [solo|coop] [번호]
require('../js/levels.js'); if (require('fs').existsSync(__dirname + '/../js/levels-gen.js')) require('../js/levels-gen.js'); if (require('fs').existsSync(__dirname + '/../js/stars.js')) require('../js/stars.js'); require('../js/engine.js');
const { LEVELS, Engine } = globalThis;
require('../js/solver.js');
const { solve } = globalThis.Solver;

if (require.main === module) {
  const [onlyMode, onlyIdx, pArg] = process.argv.slice(2);
  var PLAYERS = +(pArg || process.env.PLAYERS || 2);
  let bad = 0;
  for (const mode of ['solo', 'coop']) LEVELS[mode].forEach((lv, i) => {
    if (onlyMode && onlyMode !== mode) return;
    if (onlyIdx && +onlyIdx !== i + 1) return;
    const t0 = Date.now(), r = solve(lv, PLAYERS === 3 ? 120000 : 250000, PLAYERS === 3 && mode === 'coop' ? { players: 3 } : {});
    if (!r.ok) bad++;
    const sec = r.ok ? (r.ticks / 60).toFixed(1) : '-';
    console.log(`${mode} ${i + 1}. ${lv.name}: ${r.ok ? 'OK' : 'FAIL'} 탐색 ${sec}초 / 목표 ${lv.par}초 (${Date.now() - t0}ms)` +
      (r.ok ? '' : ' ' + JSON.stringify(r.best && { k: r.best.hasKey, p: r.best.players.map(p => [p.x | 0, p.y | 0]) })));
    if (r.ok && r.ticks / 60 > lv.par) console.log('  ⚠ 목표 시간이 탐색 결과보다 짧음');
  });
  process.exit(bad ? 1 : 0);
}
module.exports = { solve };
