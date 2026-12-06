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
  ice: ['빙판길', '얼음 미끄럼틀', '꽁꽁 언 길', '미끄덩'],
  blink: ['깜빡이 다리', '반짝 발판', '사라지는 길', '박자 맞추기'],
  orb: ['하늘 구슬', '공중 도약', '구슬 징검다리', '두 번 점프'],
  saw: ['톱날 복도', '회전 톱날', '위험한 톱니', '쓱싹 구간'],
  conveyor: ['컨베이어 공장', '움직이는 바닥', '벨트 위에서', '자동 길'],
  wind: ['바람 골짜기', '돌풍 구간', '바람 타기', '휘잉'],
};
const HINT = {
  laser: '레이저가 꺼질 때를 노려요', crumble: '갈색 발판은 금방 무너져요', mover: '움직이는 발판을 타요',
  spring: '스프링으로 높이 뛰어요', gate: '발판을 밟는 동안 철문이 열려요', lever: '레버를 당겨 철문을 열어요',
  ice: '얼음 위에서는 잘 멈추지 않아요', blink: '두 색 블록이 번갈아 나타나요', orb: '공중에서 구슬에 닿으면 한 번 더 점프해요',
  saw: '톱날이 올라갔을 때 지나가요', conveyor: '컨베이어는 위에 선 것을 옮겨요', wind: '바람을 타면 멀리 날아가요',
  spike: '바닥의 가시를 뛰어넘어요', step: '높은 곳은 친구 머리를 밟거나 끌어당기기로 끌어와요', pit: '구덩이는 점프로 건너요',
};
function features(lv) {
  const rows = lv.rows, all = rows.join(''), f = [];
  if (all.includes('z')) f.push('laser');
  if (/[Yy]/.test(all)) f.push('blink');
  if ((lv.saws || []).length) f.push('saw');
  if (all.includes('o')) f.push('orb');
  if (all.includes('>')) f.push('wind');
  if (/[()]/.test(all)) f.push('conveyor');
  if (all.includes('I')) f.push('ice');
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
