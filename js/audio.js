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
    portal: () => { tone(300, 0.3, 'sine', 3, 0.25); tone(600, 0.3, 'sine', 0.5, 0.15, 0.05); },
    shoot: () => noise(0.06, 0.25, 3000),
    swim: () => noise(0.12, 0.25, 900),
    orb: () => tone(880, 0.12, 'sine', 1.5, 0.2),
    orbjump: () => tone(660, 0.15, 'triangle', 2, 0.2),
    extend: () => [523, 784].forEach((f, i) => tone(f, 0.15, 'triangle', 1, 0.25, i * 0.08)),
    piece: () => [880, 1175].forEach((f, i) => tone(f, 0.12, 'triangle', 1, 0.25, i * 0.06)),
    star: () => [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.18, 'triangle', 1, 0.28, i * 0.07)),
    switch: () => { tone(400, 0.08, 'square', 1, 0.15); tone(600, 0.08, 'square', 1, 0.15, 0.06); },
    button: () => tone(220, 0.12, 'square', 1.5, 0.2),
    boom: () => { noise(0.6, 0.6, 400); tone(90, 0.5, 'sawtooth', 0.4, 0.3); },
    pass: () => tone(500, 0.08, 'square', 1.5, 0.15),
    coin: () => { tone(988, 0.06, 'square', 1, 0.15); tone(1319, 0.12, 'square', 1, 0.15, 0.05); },
    pull: () => tone(160 + Math.random() * 40, 0.05, 'square', 1, 0.08),
    die1: () => { tone(420, 0.35, 'sawtooth', 0.3, 0.18); },
    flag: () => [659, 880, 1175].forEach((f, i) => tone(f, 0.12, 'square', 1, 0.15, i * 0.07)),
    tick: () => tone(1200, 0.03, 'square', 1, 0.08),
  };
  function play(name, arg) {
    if (!on || !ac || ac.state !== 'running' || !S[name]) return;
    if (name === 'land') { const n = ac.currentTime; if (n - lastLand < 0.08) return; lastLand = n; }
    try { S[name](arg); } catch (e) {}
  }
  function setVolume(v) { vol = Math.max(0, Math.min(1, v)); try { localStorage.setItem('jul.vol', String(vol)); } catch (e) {} if (master) master.gain.value = 0.38 * vol; }
  // ── 배경음악: 테마마다 짧은 곡을 계속 반복 (직접 합성) ──
  let mvol = 0.5, mGain = null, mTimer = null, mStep = 0, mNext = 0, song = null;
  try { const v = parseFloat(localStorage.getItem('jul.mvol')); if (v >= 0 && v <= 1) mvol = v; } catch (e) {}
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  const SONGS = {
    pixel: { bpm: 132, lead: 'square', bass: 'triangle', arp: true, prog: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], mel: [72, 76, 79, 76, 74, 72, 71, 72, 69, 72, 76, 72, 71, 74, 79, 74] },
    flat: { bpm: 100, lead: 'triangle', bass: 'sine', arp: false, prog: [[60, 64, 67], [65, 69, 72], [57, 60, 64], [55, 59, 62]], mel: [76, 74, 72, 74, 76, 76, 76, null, 74, 74, 74, null, 76, 79, 79, null] },
    dungeon: { bpm: 72, lead: 'sine', bass: 'sawtooth', arp: false, prog: [[45, 48, 52], [41, 45, 48], [43, 47, 50], [40, 44, 47]], mel: [69, null, 72, null, 71, null, 67, null, 64, null, null, 65, 64, null, null, null] },
  };
  function note(f, t, d, type, vol) {
    const o = ac.createOscillator(), gn = ac.createGain();
    o.type = type; o.frequency.value = f;
    gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(vol, t + 0.015); gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(gn).connect(mGain); o.start(t); o.stop(t + d + 0.05);
  }
  function schedule() {
    if (!ac || !song) return;
    const st = 60 / song.bpm / 2;
    while (mNext < ac.currentTime + 0.2) {
      const bar = Math.floor(mStep / 8) % 4, ch = song.prog[bar], i = mStep % 16;
      if (mStep % 2 === 0) note(hz(ch[0] - 12), mNext, st * 1.8, song.bass, 0.22);
      if (song.arp) note(hz(ch[mStep % 3] + 12), mNext, st * 0.9, 'square', 0.05);
      const m = song.mel[i]; if (m && (mStep >> 4) % 2 === 0) note(hz(m), mNext, st * 1.6, song.lead, 0.09);
      if (song === SONGS.dungeon && mStep % 16 === 0) note(hz(ch[0] - 24), mNext, st * 14, 'sine', 0.18);
      mStep++; mNext += st;
    }
  }
  const Music = {
    start(theme) {
      ensure(); if (!ac) return;
      if (!mGain) { mGain = ac.createGain(); mGain.connect(ac.destination); }
      mGain.gain.value = on ? mvol * 0.5 : 0;
      const next = SONGS[theme] || SONGS.pixel;
      if (mTimer && song === next) return;
      song = next; mStep = 0; mNext = ac.currentTime + 0.1;
      clearInterval(mTimer); mTimer = setInterval(schedule, 50);
    },
    stop() { clearInterval(mTimer); mTimer = null; song = null; },
    setVolume(v) { mvol = Math.max(0, Math.min(1, v)); try { localStorage.setItem('jul.mvol', String(mvol)); } catch (e) {} if (mGain) mGain.gain.value = on ? mvol * 0.5 : 0; },
    get volume() { return mvol; },
    refresh() { if (mGain) mGain.gain.value = on ? mvol * 0.5 : 0; },
  };
  g.Music = Music;
  g.Sfx = { ensure, play, setVolume, get volume() { return vol; }, get ctx() { return ac; }, get on() { return on; }, toggle() { on = !on; try { localStorage.setItem('jul.sound', on ? '1' : '0'); } catch (e) {} if (on) ensure(); Music.refresh(); return on; } };
})(window);
