// 맵 에디터의 "검증" 버튼: 화면이 멈추지 않게 따로 탐색
importScripts('engine.js', 'solver.js');
onmessage = e => {
  const { level, limit } = e.data;
  try { const r = self.Solver.solve(level, limit); postMessage({ ok: r.ok, ticks: r.ticks || 0 }); }
  catch (err) { postMessage({ ok: false, error: String(err) }); }
};
