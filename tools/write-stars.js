// /tmp/stars-*.json 결과를 모아 js/stars.js로 저장
const fs = require('fs');
const all = {};
for (const f of fs.readdirSync('/tmp').filter(f => /^stars-.*\.json$/.test(f))) Object.assign(all, JSON.parse(fs.readFileSync('/tmp/' + f, 'utf8')));
fs.writeFileSync(__dirname + '/../js/stars.js', `// tools/place-stars.js로 고른 숨겨진 별 자리 (방 고유 번호 → [x, y]), 모두 자동 탐색으로 주울 수 있음 확인
(function (g) {
  const S = ${JSON.stringify(all)};
  for (const m of ['coop', 'solo']) for (const lv of g.LEVELS[m]) {
    lv.id = lv.id || g.LEVELS.hashOf(lv);
    const p = S[lv.id];
    if (p && lv.rows[p[1]][p[0]] === '.') lv.rows = lv.rows.map((r, y) => (y === p[1] ? r.slice(0, p[0]) + '*' + r.slice(p[0] + 1) : r));
  }
})(typeof window !== 'undefined' ? window : globalThis);
`);
console.log('별 자리', Object.keys(all).length, '개 저장');
