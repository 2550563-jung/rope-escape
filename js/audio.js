// 효과음 (파일 없이 WebAudio로 직접 합성)
(function (g) {
  'use strict';
  let ac = null, master = null, on = true, lastLand = 0, vol = 0.8;
  try { on = localStorage.getItem('jul.sound') !== '0'; const v = parseFloat(localStorage.getItem('jul.vol')); if (v >= 0 && v <= 1) vol = v; } catch (e) {}
  function ensure() {
    try {
      if (!ac) { const A = g.AudioContext || g.webkitAudioContext; if (!A) return; ac = new A(); master = ac.createGain(); master.gain.value = 0.38 * vol; master.connect(ac.destination); }
      if (ac.state === 'suspended') ac.resume();
    } catch (e) {}
  }
  function tone(f, d, type = 'square', slide = 1, vol = 0.3, delay = 0) {
    const t = ac.currentTime + delay, o = ac.createOscillator(), gn = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + d);
    gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(gn).connect(master); o.start(t); o.stop(t + d + 0.03);
  }
  function noise(d, vol, freq, delay = 0) {
    const t = ac.currentTime + delay, len = Math.ceil(ac.sampleRate * d), buf = ac.createBuffer(1, len, ac.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource(), fl = ac.createBiquadFilter(), gn = ac.createGain();
    src.buffer = buf; fl.type = 'lowpass'; fl.frequency.value = freq; gn.gain.value = vol;
    src.connect(fl).connect(gn).connect(master); src.start(t);
  }
  const S = {
    jump: () => tone(300, 0.13, 'square', 1.9, 0.14),
    land: () => noise(0.07, 0.35, 500),
    spring: () => { tone(180, 0.35, 'triangle', 4, 0.35); tone(360, 0.25, 'sine', 3, 0.15, 0.03); },
    key: () => [784, 988, 1319].forEach((f, i) => tone(f, 0.14, 'triangle', 1, 0.3, i * 0.07)),
    die: () => { tone(420, 0.45, 'sawtooth', 0.25, 0.22); noise(0.3, 0.3, 900); },
    win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.2, 'square', 1, 0.13, i * 0.09)),
    gate: () => tone(140, 0.12, 'square', 0.7, 0.15),
    lever: () => { noise(0.06, 0.4, 2500); tone(600, 0.06, 'square', 1, 0.12); },
    crack: () => noise(0.18, 0.3, 1800),
    break: () => noise(0.35, 0.45, 700),
    click: () => tone(880, 0.04, 'square', 1, 0.1),
    star: i => tone(660 + i * 220, 0.2, 'triangle', 1.2, 0.3),
    ping: () => { tone(1046, 0.09, 'sine', 1, 0.3); tone(1568, 0.14, 'sine', 1, 0.25, 0.08); },
    pause: () => tone(520, 0.08, 'triangle', 0.8, 0.2),
  };
  function play(name, arg) {
    if (!on || !ac || ac.state !== 'running' || !S[name]) return;
    if (name === 'land') { const n = ac.currentTime; if (n - lastLand < 0.08) return; lastLand = n; }
    try { S[name](arg); } catch (e) {}
  }
  function setVolume(v) { vol = Math.max(0, Math.min(1, v)); try { localStorage.setItem('jul.vol', String(vol)); } catch (e) {} if (master) master.gain.value = 0.38 * vol; }
  g.Sfx = { ensure, play, setVolume, get volume() { return vol; }, get ctx() { return ac; }, get on() { return on; }, toggle() { on = !on; try { localStorage.setItem('jul.sound', on ? '1' : '0'); } catch (e) {} if (on) ensure(); return on; } };
})(window);
