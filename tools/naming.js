// 맵 모양을 보고 이름과 힌트를 붙임
const PH = {
  laser: ['레이저 복도', '붉은 광선', '레이저 감옥', '빛의 창살'],
  crumble: ['무너지는 다리', '부서지는 길', '모래 발판', '삐걱 다리'],
  mover: ['떠다니는 발판', '움직이는 섬', '흔들 다리', '공중 셔틀'],
  spring: ['스프링 탑', '높이뛰기', '튀어 오르는 방', '하늘 계단'],
  gate: ['둘이 여는 문', '철문 너머', '발판 스위치', '교대 근무'],
  lever: ['레버 감옥', '비밀 레버', '잠긴 철문', '당겨라'],
  spike: ['가시밭길', '가시 골짜기', '뾰족 계단', '바늘 언덕'],
  step: ['높은 계단', '절벽 오르기', '벽 타기', '들쭉날쭉'],
  pit: ['구덩이 건너기', '빈 틈', '낭떠러지', '징검다리'],
};
const HINT = {
  laser: '레이저가 꺼질 때를 노려요', crumble: '갈색 발판은 금방 무너져요', mover: '움직이는 발판을 타요',
  spring: '스프링으로 높이 뛰어요', gate: '발판을 밟는 동안 철문이 열려요', lever: '레버를 당겨 철문을 열어요',
  spike: '바닥의 가시를 뛰어넘어요', step: '높은 곳은 친구 머리를 밟거나 버티기로 끌어올려요', pit: '구덩이는 점프로 건너요',
};
function features(lv) {
  const rows = lv.rows, all = rows.join(''), f = [];
  if (all.includes('z')) f.push('laser');
  if (all.includes('C')) f.push('crumble');
  if ((lv.movers || []).length) f.push('mover');
  if (all.includes('S')) f.push('spring');
  if (all.includes('A')) f.push('gate');
  if (all.includes('L')) f.push('lever');
  if (rows.slice(1, 15).some(r => r.slice(1, -1).includes('^'))) f.push('spike');
  const tops = new Set(); for (let x = 1; x < 29; x++) for (let y = 1; y < 16; y++) if (rows[y][x] === '#') { tops.add(y); break; }
  if (tops.size >= 3) f.push('step');
  f.push('pit');
  return f;
}
function nameLevel(lv, n) {
  const f = features(lv), a = PH[f[0]][n % 4];
  const name = f.length > 2 ? `${a} · ${PH[f[1]][(n >> 2) % 4]}` : a;
  const hint = f.slice(0, 2).map(k => HINT[k]).join(' · ');
  return { name, hint };
}
module.exports = { nameLevel, features };
