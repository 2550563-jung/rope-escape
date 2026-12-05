// 테스트용 가짜 PeerJS: 같은 브라우저 안의 탭끼리 BroadcastChannel로 연결
(function () {
  const bc = new BroadcastChannel('fakepeer'), peers = new Set();
  bc.onmessage = e => peers.forEach(p => p._msg(e.data));
  const rid = () => Math.random().toString(36).slice(2, 10);
  class Emitter { constructor() { this._h = {}; } on(n, f) { (this._h[n] = this._h[n] || []).push(f); return this; } emit(n, ...a) { (this._h[n] || []).forEach(f => { try { f(...a); } catch (e) { console.error(e); } }); } }
  class Conn extends Emitter {
    constructor(peer, remote, cid) { super(); this.peer = peer; this.peerId = remote; this.cid = cid; this.open = false; }
    send(d) { if (!this.open) throw new Error('not open'); bc.postMessage({ type: 'data', cid: this.cid, to: this.peerId, data: JSON.parse(JSON.stringify(d)) }); }
    close() { if (!this.open && this._closed) return; this._closed = true; const was = this.open; this.open = false; bc.postMessage({ type: 'close', cid: this.cid, to: this.peerId }); if (was || true) setTimeout(() => this.emit('close'), 0); }
  }
  class Peer extends Emitter {
    constructor(id, opts) {
      super(); if (id && typeof id === 'object') id = null;
      this.id = id || rid(); this.conns = new Map(); this.destroyed = false; this.disconnected = false; this.open = false;
      peers.add(this); setTimeout(() => { this.open = true; this.emit('open', this.id); }, 30);
    }
    connect(to) {
      const c = new Conn(this, to, rid()); this.conns.set(c.cid, c);
      bc.postMessage({ type: 'conn', from: this.id, to, cid: c.cid });
      c._t = setTimeout(() => { if (!c.open) this.emit('error', { type: 'peer-unavailable' }); }, 800);
      return c;
    }
    _msg(m) {
      if (this.destroyed || m.to !== this.id) return;
      if (m.type === 'conn') { const c = new Conn(this, m.from, m.cid); this.conns.set(m.cid, c); this.emit('connection', c); bc.postMessage({ type: 'accept', cid: m.cid, to: m.from }); setTimeout(() => { c.open = true; c.emit('open'); }, 10); }
      const c = this.conns.get(m.cid); if (!c) return;
      if (m.type === 'accept') { clearTimeout(c._t); c.open = true; c.emit('open'); }
      if (m.type === 'data' && c.open) c.emit('data', m.data);
      if (m.type === 'close' && !c._closed) { c._closed = true; c.open = false; c.emit('close'); }
    }
    reconnect() { this.disconnected = false; }
    destroy() { this.destroyed = true; this.conns.forEach(c => { if (c.open) c.close(); }); peers.delete(this); }
  }
  window.Peer = Peer;
  // 네트워크가 갑자기 끊긴 상황 흉내 (작별 인사 없이 연결만 끊음)
  window.__fakeDrop = () => peers.forEach(p => p.conns.forEach(c => { if (c.open) c.close(); }));
})();
