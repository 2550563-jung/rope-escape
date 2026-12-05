// 그리기: 픽셀 / 플랫 / 던전 테마, 애니메이션, 파티클
(function (g) {
  'use strict';
  const T = 32, VW = 960, VH = 544;
  const THEMES = {
    pixel: { label: '픽셀', bg: ['#1b1733', '#2d2556'], wall: '#5f539c', wallHi: '#8579c9', wallLo: '#40376e', top: '#6fd67c', topLo: '#3f9e55', spike: '#ff5d73', spikeHi: '#ffc2cb', rope: '#ffd98a', ropeLo: '#a3824a', gate: '#ffb347', gateLo: '#9a5a1c', plateA: '#4ecdc4', plateB: '#c792ea', crumble: '#c49a6c', crumbleLo: '#7d5a36', mover: '#62c3a0', moverLo: '#2f7a62', laser: '#ff3b5c', p: ['#4aa3ff', '#ff8fc8'], pLo: ['#1f5fa8', '#b84d86'], text: '#ffffff', door: '#8a5a3b', round: 0, smooth: false, dark: false },
    flat: { label: '플랫', bg: ['#a9d6ff', '#eef7ff'], wall: '#3d5a80', wallHi: '#6b8fbf', wallLo: '#2b4262', top: '#6b8fbf', topLo: '#4a6a96', spike: '#e63946', spikeHi: '#ff8a93', rope: '#8a6a4a', ropeLo: '#4a3424', gate: '#f4a261', gateLo: '#b8672a', plateA: '#2a9d8f', plateB: '#9b5de5', crumble: '#d4a373', crumbleLo: '#a8774a', mover: '#52b788', moverLo: '#2d7a55', laser: '#ff006e', p: ['#3a86ff', '#ff5fa2'], pLo: ['#2563c9', '#d63f84'], text: '#1d2b3a', door: '#9c6644', round: 7, smooth: true, dark: false },
    dungeon: { label: '던전', bg: ['#0c0a10', '#18141f'], wall: '#3a3446', wallHi: '#5a5068', wallLo: '#1f1b26', top: '#5a5068', topLo: '#3f5a3a', spike: '#b9bcc8', spikeHi: '#eef0f6', rope: '#c9a66b', ropeLo: '#6e5530', gate: '#9a7a44', gateLo: '#4a3618', plateA: '#5fa8a0', plateB: '#a07ad0', crumble: '#6e5a45', crumbleLo: '#3e3123', mover: '#6b7f5e', moverLo: '#3c4934', laser: '#ff2a2a', p: ['#6fb7ff', '#ff9bd0'], pLo: ['#2f6aa8', '#b5568a'], text: '#f1e3c6', door: '#5e3d24', round: 4, smooth: true, dark: true },
  };
  function rnd(a, b, c = 0) { let h = Math.imul(a + 1013, 374761393) ^ Math.imul(b + 7, 668265263) ^ Math.imul(c + 3, -1948144775); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function rr(x, X, Y, W, H, r) {
    const [a, b, c, d] = (Array.isArray(r) ? r : [r, r, r, r]).map(v => Math.max(0, Math.min(v, W / 2, H / 2)));
    x.beginPath(); x.moveTo(X + a, Y); x.lineTo(X + W - b, Y);
    if (b) x.arcTo(X + W, Y, X + W, Y + b, b); x.lineTo(X + W, Y + H - c);
    if (c) x.arcTo(X + W, Y + H, X + W - c, Y + H, c); x.lineTo(X + d, Y + H);
    if (d) x.arcTo(X, Y + H, X, Y + H - d, d); x.lineTo(X, Y + a);
    if (a) x.arcTo(X, Y, X + a, Y, a); x.closePath();
  }
  function shade(hex, f) {
    const n = parseInt(hex.slice(1, 7), 16), t = f < 0 ? 0 : 255, p = Math.abs(f);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v + (t - v) * p));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }

  class Renderer {
    constructor(cv) { this.cv = cv; this.ctx = cv.getContext('2d'); this.k = 1; this.theme = 'pixel'; this.reset(); }
    static get themes() { return THEMES; }
    get th() { return THEMES[this.theme]; }
    pc(i) { return (this.colors && this.colors[i]) || this.th.p[i] || '#ffffff'; }
    plo(i) { return this.colors && this.colors[i] ? shade(this.colors[i], -0.4) : this.th.pLo[i] || '#333333'; }
    setColors(c) { this.colors = c; }
    mark(x, y, i) { this.marks = (this.marks || []).filter(m => this.frame - m.t < 150).slice(-5); this.marks.push({ x, y, i, t: this.frame }); }
    reset() { this.marks = []; this.parts = []; this.anim = []; this.springT = {}; this.shake = 0; this.flash = 0; this.frame = 0; }
    setTheme(t) { this.theme = THEMES[t] ? t : 'pixel'; this.cache = null; }
    setLevel() { this.cache = null; this.reset(); }
    resize(cssW, cssH, dpr) {
      const w = Math.max(1, Math.round(cssW * dpr)), h = Math.max(1, Math.round(cssH * dpr));
      if (w !== this.cv.width || h !== this.cv.height) { this.cv.width = w; this.cv.height = h; this.cache = null; }
      this.k = this.cv.width / VW;
    }

    // ── 고정된 배경과 벽은 한 번만 그려둠 ──
    build(s) {
      const th = this.th, c = document.createElement('canvas');
      c.width = this.cv.width; c.height = this.cv.height;
      const x = c.getContext('2d'); x.setTransform(this.k, 0, 0, this.k, 0, 0); x.imageSmoothingEnabled = th.smooth;
      const gr = x.createLinearGradient(0, 0, 0, VH); gr.addColorStop(0, th.bg[0]); gr.addColorStop(1, th.bg[1]);
      x.fillStyle = gr; x.fillRect(0, 0, VW, VH);
      const tile = (i, j) => g.Engine.tile(s, i, j), isW = (i, j) => tile(i, j) === '#';
      this.torches = [];
      if (this.theme === 'pixel') {
        for (let n = 0; n < 80; n++) { x.fillStyle = `rgba(255,255,255,${0.25 + rnd(n, 3) * 0.6})`; const z = rnd(n, 4) < 0.85 ? 2 : 3; x.fillRect(Math.floor(rnd(n, 1) * VW / 2) * 2, Math.floor(rnd(n, 2) * VH * 0.35) * 2, z, z); }
        x.fillStyle = '#f4f1c9'; [[0, 4, 6], [-2, 2, 10], [-3, 0, 12], [-3, -2, 12], [-2, -4, 10], [0, -6, 6]].forEach(([dx, dy, w]) => x.fillRect(840 + dx * 2, 90 + dy * 2, w * 2, 4));
        x.fillStyle = 'rgba(40,32,80,.9)';
        for (let i = 0; i < VW / 16; i++) { const h = 60 + Math.round((Math.sin(i * 0.35) + Math.sin(i * 0.13 + 1)) * 22 + rnd(i, 9) * 14); x.fillRect(i * 16, VH - h - 40, 16, h + 40); }
      } else if (this.theme === 'flat') {
        x.fillStyle = 'rgba(255,255,255,.65)';
        for (let n = 0; n < 6; n++) { const cx = rnd(n, 5) * VW, cy = 50 + rnd(n, 6) * 160, s2 = 0.7 + rnd(n, 7) * 0.6;
          [[0, 0, 26], [24, -10, 30], [52, 0, 24], [24, 8, 24]].forEach(([dx, dy, r]) => { x.beginPath(); x.arc(cx + dx * s2, cy + dy * s2, r * s2, 0, 7); x.fill(); }); }
        x.fillStyle = 'rgba(120,170,220,.25)';
        for (let n = 0; n < 5; n++) { x.beginPath(); x.arc(n * 240 + 60, VH + 40, 200 + rnd(n, 8) * 60, 0, 7); x.fill(); }
      } else {
        for (let j = 0; j < s.H; j++) for (let i = 0; i < s.W; i++) {
          const v = rnd(i, j, 5); x.fillStyle = `rgba(255,255,255,${0.015 + v * 0.025})`;
          x.fillRect(i * T + (j % 2) * 16, j * T, 30, 14); x.fillRect(i * T + ((j + 1) % 2) * 16, j * T + 16, 30, 14);
        }
        for (let i = 3; i < s.W - 2; i += 7) {
          const j = 3; if (tile(i, j) !== '.' || tile(i, j + 1) !== '.' || tile(i, j - 1) === 'z') continue;
          this.torches.push([i * T + 16, j * T + 10]);
          x.fillStyle = '#2a2018'; x.fillRect(i * T + 13, j * T + 12, 6, 14); x.fillStyle = '#4a3a2a'; x.fillRect(i * T + 9, j * T + 10, 14, 4);
        }
      }
      if (this.theme === 'flat') { x.fillStyle = 'rgba(20,40,80,.16)'; for (let j = 0; j < s.H; j++) for (let i = 0; i < s.W; i++) if (isW(i, j)) x.fillRect(i * T + 5, j * T + 7, T, T); }
      for (let j = 0; j < s.H; j++) for (let i = 0; i < s.W; i++) {
        const c0 = tile(i, j);
        if (c0 === '#') this.wall(x, i, j, th, isW);
        else if (c0 === '^') this.spike(x, i * T, j * T, th);
      }
      // 레이저 줄 묶음
      this.laserCols = [];
      for (const l of s.lasers) if (tile(l.x, l.y - 1) !== 'z') { let e = l.y; while (tile(l.x, e + 1) === 'z') e++; this.laserCols.push({ x: l.x, y0: l.y, y1: e }); }
      for (const L of this.laserCols) { x.fillStyle = '#555a66'; x.fillRect(L.x * T + 6, L.y0 * T, 20, 8); x.fillStyle = '#2a2d35'; x.fillRect(L.x * T + 10, L.y0 * T + 8, 12, 3); x.fillStyle = '#555a66'; x.fillRect(L.x * T + 6, (L.y1 + 1) * T - 6, 20, 6); }
      this.gates = [];
      for (let j = 0; j < s.H; j++) for (let i = 0; i < s.W; i++) { const c0 = tile(i, j); if (c0 === 'A' || c0 === 'B' || c0 === 'G') this.gates.push([i, j, c0]); }
      this.cache = c; this.cacheRows = s.rows; this.cacheTheme = this.theme;
    }
    wall(x, i, j, th, W) {
      const px = i * T, py = j * T, up = W(i, j - 1), dn = W(i, j + 1), lf = W(i - 1, j), rt = W(i + 1, j);
      if (this.theme === 'pixel') {
        x.fillStyle = th.wall; x.fillRect(px, py, T, T);
        x.fillStyle = th.wallLo; x.fillRect(px, py + 15, T, 2); x.fillRect(px + (j % 2 ? 8 : 22), py, 2, 15); x.fillRect(px + (j % 2 ? 22 : 8), py + 17, 2, 15);
        if (!lf) { x.fillStyle = th.wallHi; x.fillRect(px, py, 3, T); }
        if (!rt) { x.fillStyle = th.wallLo; x.fillRect(px + T - 3, py, 3, T); }
        if (!dn) { x.fillStyle = th.wallLo; x.fillRect(px, py + T - 4, T, 4); }
        if (!up) { x.fillStyle = th.top; x.fillRect(px, py, T, 6); x.fillStyle = th.topLo; for (let k = 0; k < 4; k++) x.fillRect(px + k * 8 + Math.floor(rnd(i, j, k) * 4), py + 6, 4, 2 + Math.floor(rnd(i, j, k + 9) * 3)); }
      } else if (this.theme === 'flat') {
        const r = 9;
        x.fillStyle = th.wall; rr(x, px, py, T, T, [!up && !lf ? r : 0, !up && !rt ? r : 0, !dn && !rt ? r : 0, !dn && !lf ? r : 0]); x.fill();
        if (!up) { x.fillStyle = th.top; rr(x, px, py, T, 7, [!lf ? r : 0, !rt ? r : 0, 0, 0]); x.fill(); }
      } else {
        const v = rnd(i, j);
        x.fillStyle = shade(th.wall, (v - 0.5) * 0.3); x.fillRect(px, py, T, T);
        x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 2; x.strokeRect(px + 1, py + 1, T - 2, T - 2);
        if (v > 0.65) { x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(px + 6 + v * 10, py + 4); x.lineTo(px + 14, py + 14); x.lineTo(px + 10 + v * 12, py + 26); x.stroke(); }
        if (!up) { x.fillStyle = th.wallHi; x.fillRect(px, py, T, 4); if (v < 0.35) { x.fillStyle = th.topLo; x.fillRect(px + Math.floor(v * 40), py + 3, 10, 4); } }
      }
    }
    spike(x, px, py, th) {
      for (let k = 0; k < 2; k++) {
        const sx = px + k * 16;
        if (this.theme === 'pixel') {
          x.fillStyle = th.spike; for (let s2 = 0; s2 < 5; s2++) { const w = 2 + s2 * 3; x.fillRect(sx + 8 - Math.ceil(w / 2), py + 12 + s2 * 4, w, 4); }
          x.fillStyle = th.spikeHi; x.fillRect(sx + 7, py + 12, 2, 6);
        } else {
          x.fillStyle = th.spike; x.beginPath(); x.moveTo(sx + 1, py + T); x.lineTo(sx + 8, py + 10); x.lineTo(sx + 15, py + T); x.closePath(); x.fill();
          x.fillStyle = th.spikeHi; x.beginPath(); x.moveTo(sx + 8, py + 10); x.lineTo(sx + 10, py + T); x.lineTo(sx + 8, py + T); x.closePath(); x.fill();
        }
      }
    }

    // ── 매 틱 갱신 (60fps 고정) ──
    tick(s) {
      this.frame++;
      s.players.forEach((p, i) => {
        const a = this.anim[i] || (this.anim[i] = { sx: 1, sy: 1, walk: 0, g: true, vy: 0 });
        if (p.ground && !a.g && a.vy > 3) { a.sx = 1.28; a.sy = 0.74; }
        if (!p.ground && a.g && p.vy < -5) { a.sx = 0.78; a.sy = 1.26; }
        a.g = p.ground; a.vy = p.vy;
        if (p.ground && Math.abs(p.vx) > 0.3) a.walk += Math.abs(p.vx) * 0.1; else a.walk *= 0.8;
        const tx = p.hold ? 1.12 : 1, ty = p.hold ? 0.86 : 1;
        a.sx += (tx - a.sx) * 0.2; a.sy += (ty - a.sy) * 0.2;
      });
      for (const q of this.parts) { q.x += q.vx; q.y += q.vy; q.vy += q.g; q.vx *= 0.98; q.life--; }
      this.parts = this.parts.filter(q => q.life > 0);
      if (this.theme === 'dungeon' && this.torches && this.frame % 9 === 0) for (const [tx, ty] of this.torches) if (Math.random() < 0.4) this.burst(tx, ty - 6, 1, ['#ffb347', '#ff7b2e'], { spd: 0.4, up: 0.8, g: -0.01, life: 40, size: 2 });
      this.shake *= 0.85; this.flash *= 0.88;
    }
    burst(x, y, n, cols, o = {}) {
      const { spd = 3, up = 0, g: gr = 0.15, life = 30, size = 3 } = o;
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2, v = (0.3 + Math.random()) * spd;
        this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, g: gr, life: life * (0.6 + Math.random() * 0.6) | 0, max: life, c: cols[k % cols.length], s: size });
      }
      if (this.parts.length > 600) this.parts.splice(0, this.parts.length - 600);
    }
    fx(e, s) {
      const [type, x, y, i] = e, th = this.th, pc = i >= 0 ? this.pc(i) : '#ffffff', dust = this.theme === 'flat' ? '#ffffff' : '#d8d0f0';
      if (type === 'jump') this.burst(x, y, 6, [dust], { spd: 1.5, up: 0.4, g: 0.04, life: 16, size: 3 });
      else if (type === 'land') this.burst(x, y - 2, 9, [dust], { spd: 2, up: 0.6, g: 0.06, life: 18, size: 3 });
      else if (type === 'spring') { this.springT[Math.floor(x / T) + ',' + Math.floor((y - 1) / T)] = this.frame; this.burst(x, y - 10, 14, ['#ffffff', pc, '#ffe08a'], { spd: 3.5, up: 1, life: 26 }); }
      else if (type === 'key') { this.burst(x, y, 30, ['#ffd166', '#fff3b0', '#ffffff'], { spd: 4.5, g: 0.04, life: 42 }); this.flash = 0.3; }
      else if (type === 'die') { s.players.forEach((p, j) => this.burst(p.x + 11, p.y + 14, 28, [this.pc(j), this.plo(j), '#ffffff'], { spd: 5, g: 0.25, life: 46, size: 4 })); this.shake = 13; }
      else if (type === 'win') { for (let k = 0; k < 90; k++) this.parts.push({ x: Math.random() * VW, y: -10 - Math.random() * 120, vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 2, g: 0.03, life: 160, max: 160, c: ['#ffd166', '#4ecdc4', '#ff8fc8', '#7aa7ff', '#ffffff'][k % 5], s: 5 }); this.burst(x, y, 24, ['#ffd166', '#ffffff'], { spd: 5, life: 40 }); }
      else if (type === 'crack') this.burst(x, y, 6, [th.crumble, th.crumbleLo], { spd: 1.2, g: 0.2, life: 20, size: 3 });
      else if (type === 'break') { this.burst(x, y, 14, [th.crumble, th.crumbleLo], { spd: 2.5, g: 0.35, life: 40, size: 5 }); this.shake = Math.max(this.shake, 3); }
      else if (type === 'lever') this.burst(x, y, 10, ['#ffd166', '#ffffff'], { spd: 2.5, life: 22 });
    }

    // ── 그리기 ──
    draw(s, opt = {}) {
      const th = this.th, x = this.ctx, k = this.k, t = s.tick, fr = this.frame;
      if (!this.cache || this.cacheRows !== s.rows || this.cacheTheme !== this.theme || this.cache.width !== this.cv.width) this.build(s);
      const sh = this.shake > 0.4 ? this.shake : 0, ox = sh ? (Math.random() - 0.5) * sh : 0, oy = sh ? (Math.random() - 0.5) * sh : 0;
      x.setTransform(1, 0, 0, 1, 0, 0); x.imageSmoothingEnabled = th.smooth;
      if (sh) { x.fillStyle = th.bg[0]; x.fillRect(0, 0, this.cv.width, this.cv.height); }
      x.drawImage(this.cache, ox * k, oy * k);
      x.setTransform(k, 0, 0, k, ox * k, oy * k);

      // 움직이는 발판
      for (const m of s.movers) {
        x.strokeStyle = this.theme === 'flat' ? 'rgba(40,60,90,.25)' : 'rgba(255,255,255,.12)'; x.setLineDash([6, 6]); x.lineWidth = 2;
        x.beginPath(); x.moveTo(m.x * T + m.w / 2, m.y * T + 8); x.lineTo((m.x + m.dx) * T + m.w / 2, (m.y + m.dy) * T + 8); x.stroke(); x.setLineDash([]);
        x.fillStyle = th.moverLo; rr(x, m.px, m.py, m.w, m.h, th.round ? 5 : 0); x.fill();
        x.fillStyle = th.mover; rr(x, m.px, m.py, m.w, m.h - 4, th.round ? 5 : 0); x.fill();
        x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(m.px + 4, m.py + 2, m.w - 8, 2);
        x.fillStyle = th.moverLo; for (let q = 8; q < m.w; q += 24) x.fillRect(m.px + q, m.py + 6, 3, 3);
      }
      // 레이저
      for (const L of this.laserCols || []) {
        const ph = g.Engine.laserPhase(s, L.x), on = ph < g.Engine.LASER_ON, warn = !on && g.Engine.LASER - ph < 30;
        const cx = L.x * T + 16, y0 = L.y0 * T + 8, y1 = (L.y1 + 1) * T - 6;
        if (on) {
          x.fillStyle = th.laser; x.globalAlpha = 0.3 + Math.random() * 0.15; x.fillRect(cx - 6, y0, 12, y1 - y0);
          x.globalAlpha = 1; x.fillStyle = th.laser; x.fillRect(cx - 3, y0, 6, y1 - y0); x.fillStyle = '#ffffff'; x.fillRect(cx - 1, y0, 2, y1 - y0);
        } else if (!warn || (fr >> 2) % 2) { x.fillStyle = th.laser; x.globalAlpha = warn ? 0.7 : 0.22; for (let yy = y0; yy < y1; yy += 10) x.fillRect(cx - 1, yy, 2, 5); x.globalAlpha = 1; }
        x.fillStyle = on ? th.laser : warn ? '#ffb347' : '#3a3d46'; x.fillRect(cx - 4, L.y0 * T + 2, 8, 4);
      }
      // 철문
      for (const [i, j, c0] of this.gates || []) {
        const px = i * T, py = j * T;
        if (s.open[c0]) { x.strokeStyle = th.gate; x.globalAlpha = 0.35; x.setLineDash([4, 4]); x.strokeRect(px + 5, py + 1, T - 10, T - 2); x.setLineDash([]); x.globalAlpha = 1; continue; }
        x.fillStyle = th.gateLo; x.fillRect(px + 3, py, T - 6, T);
        x.fillStyle = th.gate; for (let b = 0; b < 3; b++) x.fillRect(px + 6 + b * 8, py, 4, T);
        x.fillRect(px + 3, py + 13, T - 6, 5);
        x.fillStyle = c0 === 'B' ? th.plateB : c0 === 'A' ? th.plateA : '#ffd166'; x.fillRect(px + 13, py + 14, 6, 3);
      }
      // 무너지는 발판
      for (const c of s.crumbles) {
        const px = c.x * T, py = c.y * T;
        if (c.gone) {
          if (c.gone < 50 && (fr >> 2) % 2) { x.globalAlpha = 0.35; x.fillStyle = th.crumble; x.fillRect(px, py, T, T); x.globalAlpha = 1; }
          else { x.strokeStyle = th.crumble; x.globalAlpha = 0.25; x.setLineDash([3, 4]); x.strokeRect(px + 2, py + 2, T - 4, T - 4); x.setLineDash([]); x.globalAlpha = 1; }
          continue;
        }
        const p = c.t / g.Engine.CRUMBLE, j = c.t ? (Math.random() - 0.5) * 3 * p : 0;
        x.fillStyle = th.crumbleLo; rr(x, px + 1 + j, py + j, T - 2, T, th.round ? 4 : 0); x.fill();
        x.fillStyle = th.crumble; rr(x, px + 2 + j, py + j, T - 4, T - 6, th.round ? 4 : 0); x.fill();
        x.strokeStyle = th.crumbleLo; x.lineWidth = 2; x.beginPath(); x.moveTo(px + 8 + j, py + 4); x.lineTo(px + 13 + j, py + 14); x.lineTo(px + 9 + j, py + 22);
        if (p > 0.4) { x.moveTo(px + 22, py + 3); x.lineTo(px + 18, py + 13); x.lineTo(px + 25, py + 20); }
        x.stroke(); x.lineWidth = 1;
      }
      // 스위치, 레버
      for (const pl of s.plates) {
        const px = pl.x * T, py = pl.y * T;
        if (pl.c === 'L') {
          x.fillStyle = '#6b6f7a'; x.fillRect(px + 6, py + 24, 20, 8);
          x.save(); x.translate(px + 16, py + 26); x.rotate(s.lever ? 0.6 : -0.6);
          x.fillStyle = '#c9ccd6'; x.fillRect(-2, -18, 4, 18); x.fillStyle = s.lever ? '#7bd88f' : '#ff6b6b'; x.beginPath(); x.arc(0, -18, 5, 0, 7); x.fill(); x.restore();
        } else {
          const on = s.players.some(p => p.x < px + T && p.x + 22 > px && p.y < py + T && p.y + 28 > py), h = on ? 3 : 7;
          x.fillStyle = '#3a3d46'; x.fillRect(px + 2, py + T - 3, T - 4, 3);
          x.fillStyle = pl.c === 'a' ? th.plateA : th.plateB; rr(x, px + 4, py + T - 3 - h, T - 8, h, th.round ? 3 : 0); x.fill();
        }
      }
      // 스프링
      for (const sp of s.springs) {
        const px = sp.x * T, py = sp.y * T, dt = fr - (this.springT[sp.x + ',' + sp.y] ?? -99), ext = dt < 16 ? 10 * Math.sin(dt / 16 * Math.PI) : 0;
        x.fillStyle = '#6b6f7a'; x.fillRect(px + 4, py + T - 5, T - 8, 5);
        x.strokeStyle = '#c9ccd6'; x.lineWidth = 2; x.beginPath();
        const top = py + T - 14 - ext; for (let q = 0; q <= 4; q++) x.lineTo(px + (q % 2 ? 22 : 10), py + T - 5 - (q / 4) * (py + T - 5 - top));
        x.stroke(); x.lineWidth = 1;
        x.fillStyle = '#ff6b6b'; rr(x, px + 5, top - 4, T - 10, 5, th.round ? 2 : 0); x.fill();
      }
      // 문
      if (s.door) {
        const px = s.door.x * T, py = s.door.y * T - 18;
        x.fillStyle = '#2a1d14'; rr(x, px, py, T, 50, [12, 12, 0, 0]); x.fill();
        if (s.hasKey) {
          const gl = x.createRadialGradient(px + 16, py + 30, 2, px + 16, py + 30, 40); gl.addColorStop(0, 'rgba(255,236,160,.9)'); gl.addColorStop(1, 'rgba(255,236,160,0)');
          x.fillStyle = gl; x.fillRect(px - 30, py - 20, T + 60, 90);
          x.fillStyle = '#ffe9a8'; rr(x, px + 4, py + 4, T - 8, 46, [9, 9, 0, 0]); x.fill();
          x.fillStyle = th.text; x.font = 'bold 14px system-ui'; x.textAlign = 'center'; x.fillText('▼', px + 16, py - 6 + Math.sin(fr / 8) * 3);
        } else {
          x.fillStyle = th.door; rr(x, px + 4, py + 4, T - 8, 46, [9, 9, 0, 0]); x.fill();
          x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(px + 15, py + 6, 2, 44);
          x.fillStyle = '#ffd166'; x.fillRect(px + 12, py + 24, 8, 7); x.strokeStyle = '#ffd166'; x.lineWidth = 2; x.beginPath(); x.arc(px + 16, py + 24, 3, Math.PI, 0); x.stroke(); x.lineWidth = 1;
        }
      }
      // 열쇠
      if (s.key && !s.hasKey) {
        const kx = s.key.x * T + 16, ky = s.key.y * T + 16 + Math.sin(fr / 14) * 3;
        const gl = x.createRadialGradient(kx, ky, 1, kx, ky, 24); gl.addColorStop(0, 'rgba(255,209,102,.55)'); gl.addColorStop(1, 'rgba(255,209,102,0)');
        x.fillStyle = gl; x.fillRect(kx - 24, ky - 24, 48, 48);
        x.fillStyle = '#ffd166'; x.strokeStyle = '#b8860b'; x.lineWidth = 2;
        x.beginPath(); x.arc(kx - 6, ky, 6, 0, 7); x.fill(); x.stroke();
        x.fillRect(kx - 1, ky - 2, 13, 4); x.fillRect(kx + 7, ky + 2, 3, 5); x.fillRect(kx + 11, ky + 2, 2, 4);
        x.fillStyle = '#b8860b'; x.beginPath(); x.arc(kx - 6, ky, 2.2, 0, 7); x.fill(); x.lineWidth = 1;
      }
      // 줄
      if (s.players.length === 2 && !(s.dying && s.dying < 34)) {
        const [a, b] = s.players, ax = a.x + 11, ay = a.y + 15, bx = b.x + 11, by = b.y + 15;
        const d = Math.hypot(bx - ax, by - ay), sag = Math.max(0, s.rope - d) * 0.45, mx = (ax + bx) / 2, my = (ay + by) / 2 + sag;
        const taut = d >= s.rope - 2;
        if (this.theme === 'pixel') {
          const n = Math.max(8, Math.ceil(d / 6));
          for (let q = 0; q <= n; q++) { const u = q / n, px = (1 - u) * (1 - u) * ax + 2 * u * (1 - u) * mx + u * u * bx, py = (1 - u) * (1 - u) * ay + 2 * u * (1 - u) * my + u * u * by;
            x.fillStyle = q % 2 ? th.ropeLo : taut ? '#ffffff' : th.rope; x.fillRect(Math.round(px) - 2, Math.round(py) - 2, 4, 4); }
        } else {
          x.lineCap = 'round';
          for (const [w, c] of [[5, th.ropeLo], [2.5, taut ? shade(th.rope, 0.35) : th.rope]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(ax, ay); x.quadraticCurveTo(mx, my, bx, by); x.stroke(); }
          x.lineWidth = 1;
        }
      }
      // 캐릭터
      s.players.forEach((p, i) => this.player(x, s, p, i, th));
      // 파티클
      for (const q of this.parts) {
        x.globalAlpha = Math.min(1, q.life / (q.max * 0.5)); x.fillStyle = q.c;
        if (this.theme === 'flat') { x.beginPath(); x.arc(q.x, q.y, q.s / 2 + 0.5, 0, 7); x.fill(); } else x.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s);
      }
      x.globalAlpha = 1;
      if (th.dark) this.darkness(s, ox, oy);
      x.setTransform(k, 0, 0, k, ox * k, oy * k);
      for (const m of this.marks || []) {
        const age = fr - m.t; if (age > 150) continue;
        const a = Math.min(1, (150 - age) / 30), r = 14 + (age % 40) * 0.5, c = this.pc(m.i);
        x.globalAlpha = a; x.strokeStyle = c; x.lineWidth = 3; x.beginPath(); x.arc(m.x, m.y, r, 0, 7); x.stroke();
        x.globalAlpha = a * Math.max(0, 1 - (age % 40) / 40); x.beginPath(); x.arc(m.x, m.y, r + 10, 0, 7); x.stroke();
        x.globalAlpha = a; x.fillStyle = c; x.beginPath(); x.arc(m.x, m.y - 30 - Math.abs(Math.sin(age / 8)) * 6, 11, 0, 7); x.fill();
        x.fillStyle = '#ffffff'; x.font = 'bold 15px system-ui'; x.textAlign = 'center'; x.fillText('!', m.x, m.y - 25 - Math.abs(Math.sin(age / 8)) * 6);
        x.lineWidth = 1; x.globalAlpha = 1;
      }
      x.setTransform(k, 0, 0, k, 0, 0);
      if (th.dark) for (const [tx, ty] of this.torches || []) {
        const f = 0.8 + Math.random() * 0.3;
        x.fillStyle = '#ff7b2e'; x.beginPath(); x.ellipse(tx, ty - 4, 5 * f, 9 * f, 0, 0, 7); x.fill();
        x.fillStyle = '#ffe08a'; x.beginPath(); x.ellipse(tx, ty - 2, 2.5 * f, 5 * f, 0, 0, 7); x.fill();
      }
      if (this.flash > 0.02) { x.fillStyle = `rgba(255,255,255,${this.flash})`; x.fillRect(0, 0, VW, VH); }
      if (opt.paused) { x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, 0, VW, VH); }
    }
    player(x, s, p, i, th) {
      const a = this.anim[i] || { sx: 1, sy: 1, walk: 0 }, dying = s.dying > 0;
      const w = 22 * a.sx, h = 28 * a.sy, cx = p.x + 11, by = p.y + 28, bx = cx - w / 2, top = by - h, f = p.face || 1;
      if (dying) x.globalAlpha = Math.max(0, Math.min(1, (s.dying - 8) / 25));
      if (this.theme === 'flat' && p.ground) { x.fillStyle = 'rgba(20,40,80,.18)'; x.beginPath(); x.ellipse(cx, by + 1, 13, 3, 0, 0, 7); x.fill(); }
      const step = Math.sin(a.walk) * 2.5;
      x.fillStyle = this.plo(i);
      x.fillRect(cx - 8 + (step > 0 ? step : 0), by - 3, 6, 4); x.fillRect(cx + 2 - (step < 0 ? -step : 0), by - 3, 6, 4);
      rr(x, bx, top, w, h - 2, th.round); x.fill();
      x.fillStyle = this.pc(i); rr(x, bx + 2, top + 2, w - 4, h - 7, Math.max(0, th.round - 2)); x.fill();
      x.fillStyle = 'rgba(255,255,255,.28)'; x.fillRect(bx + 4, top + 4, 3, h * 0.35);
      const ey = top + h * 0.3, ex = cx + f * 2;
      if (dying) {
        x.strokeStyle = '#14121f'; x.lineWidth = 2;
        for (const e of [ex - 5, ex + 4]) { x.beginPath(); x.moveTo(e - 2, ey); x.lineTo(e + 2, ey + 5); x.moveTo(e + 2, ey); x.lineTo(e - 2, ey + 5); x.stroke(); }
        x.lineWidth = 1;
      } else if ((Math.floor(s.tick) + i * 97) % 230 < 6) {
        x.fillStyle = '#14121f'; x.fillRect(ex - 7, ey + 3, 5, 2); x.fillRect(ex + 2, ey + 3, 5, 2);
      } else {
        x.fillStyle = '#ffffff'; x.fillRect(ex - 7, ey, 5, 7); x.fillRect(ex + 2, ey, 5, 7);
        const ly = p.vy < -2 ? -1 : p.vy > 3 ? 2 : 1;
        x.fillStyle = '#14121f'; x.fillRect(ex - 6 + (f > 0 ? 2 : 0), ey + ly + 1, 2, 4); x.fillRect(ex + 3 + (f > 0 ? 2 : 0), ey + ly + 1, 2, 4);
      }
      if (p.hold && !dying) {
        x.fillStyle = this.plo(i); x.fillRect(bx - 4, by - 9, 5, 7); x.fillRect(bx + w - 1, by - 9, 5, 7);
        x.fillStyle = 'rgba(255,255,255,.8)'; x.fillRect(bx - 4, by - 2, 5, 2); x.fillRect(bx + w - 1, by - 2, 5, 2);
      }
      if (s.players.length > 1) {
        x.font = 'bold 11px system-ui'; x.textAlign = 'center';
        x.fillStyle = 'rgba(0,0,0,.45)'; x.fillText(i + 1 + 'P', cx + 1, top - 5);
        x.fillStyle = this.pc(i) === '#3a86ff' || this.theme !== 'flat' ? '#ffffff' : '#ffffff'; x.fillText(i + 1 + 'P', cx, top - 6);
      }
      x.globalAlpha = 1;
    }
    darkness(s, ox, oy) {
      const k = this.k;
      if (!this.dark || this.dark.width !== this.cv.width || this.dark.height !== this.cv.height) { this.dark = document.createElement('canvas'); this.dark.width = this.cv.width; this.dark.height = this.cv.height; }
      const d = this.dark.getContext('2d');
      d.globalCompositeOperation = 'source-over'; d.setTransform(1, 0, 0, 1, 0, 0); d.clearRect(0, 0, this.dark.width, this.dark.height);
      d.fillStyle = 'rgba(4,2,10,.93)'; d.fillRect(0, 0, this.dark.width, this.dark.height);
      d.setTransform(k, 0, 0, k, ox * k, oy * k); d.globalCompositeOperation = 'destination-out';
      const light = (lx, ly, r, a = 1) => { const gr = d.createRadialGradient(lx, ly, r * 0.15, lx, ly, r); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = gr; d.fillRect(lx - r, ly - r, r * 2, r * 2); };
      s.players.forEach(p => light(p.x + 11, p.y + 14, 150));
      for (const [tx, ty] of this.torches || []) light(tx, ty, 120 + Math.random() * 8, 0.95);
      if (s.key && !s.hasKey) light(s.key.x * T + 16, s.key.y * T + 16, 60, 0.8);
      if (s.door) light(s.door.x * T + 16, s.door.y * T, s.hasKey ? 90 : 45, 0.8);
      for (const L of this.laserCols || []) if (g.Engine.laserOn(s, L.x)) for (let yy = L.y0 * T; yy < (L.y1 + 1) * T; yy += 64) light(L.x * T + 16, yy + 32, 50, 0.7);
      for (const sp of s.springs) light(sp.x * T + 16, sp.y * T + 20, 30, 0.5);
      this.ctx.setTransform(1, 0, 0, 1, 0, 0); this.ctx.drawImage(this.dark, 0, 0);
    }
  }
  g.Renderer = Renderer;
})(window);
