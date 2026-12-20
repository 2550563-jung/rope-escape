// 중계 연결: 직접 연결(P2P)이 막힌 네트워크에서 Supabase 실시간 채널로 메시지를 대신 전달
// PeerJS 연결과 같은 모양(send / on('open'|'data'|'close'|'error') / open / close())이라 게임 코드는 그대로 씀
(function () {
  'use strict';
  const KEY = 'sb_publishable_u7M3MApb_n-h-5gAUe4rTg_fN2kj4yW';
  const URL_WS = 'wss://nkeeayhodmauifevmaga.supabase.co/realtime/v1/websocket?apikey=' + KEY + '&vsn=1.0.0';
  const rid = () => Math.random().toString(36).slice(2, 10);
  class Emitter {
    constructor() { this._h = {}; }
    on(n, f) { (this._h[n] = this._h[n] || []).push(f); return this; }
    emit(n, ...a) { (this._h[n] || []).forEach(f => { try { f(...a); } catch (e) { console.error(e); } }); }
  }
  // 채널 하나 = 웹소켓 하나. 방 아이디마다 주제(topic)를 따로 씀
  class Chan {
    constructor(room, onMsg, onState) {
      this.topic = 'realtime:rope-' + room; this.onMsg = onMsg; this.onState = onState; this.ref = 0; this.ready = false; this.dead = false; this.q = [];
      this.open();
    }
    open() {
      if (this.dead) return;
      let ws; try { ws = new WebSocket(URL_WS); } catch (e) { this.onState('lost'); return; }
      this.ws = ws; this.ready = false;
      ws.onopen = () => {
        this.raw({ topic: this.topic, event: 'phx_join', payload: { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: false } }, ref: 'join' });
        clearInterval(this.hb); this.hb = setInterval(() => this.raw({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++this.ref) }), 25000);
      };
      ws.onmessage = e => {
        let m; try { m = JSON.parse(e.data); } catch (er) { return; }
        if (m.event === 'phx_reply' && m.ref === 'join') {
          if (m.payload && m.payload.status === 'ok') { this.ready = true; const q = this.q; this.q = []; q.forEach(p => this.send(p)); this.onState('ready'); }
          else this.fail();
        } else if (m.event === 'broadcast' && m.payload && m.payload.payload) this.onMsg(m.payload.payload);
        else if (m.event === 'phx_error' || m.event === 'phx_close') this.fail();
      };
      ws.onclose = () => this.fail();
      ws.onerror = () => {};
    }
    fail() {
      const ws = this.ws; if (!ws) return; this.ws = null;
      ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
      clearInterval(this.hb); this.ready = false;
      try { ws.close(); } catch (e) {}
      if (!this.dead) this.onState('lost');
    }
    raw(m) { if (this.ws && this.ws.readyState === 1) try { this.ws.send(JSON.stringify(m)); } catch (e) {} }
    send(p) {
      if (!this.ready) { if (this.q.length < 50) this.q.push(p); return; }
      this.raw({ topic: this.topic, event: 'broadcast', payload: { type: 'broadcast', event: 'm', payload: p }, ref: String(++this.ref) });
    }
    close() { this.dead = true; this.fail(); }
  }

  class Conn extends Emitter {
    constructor(side, cid, sendRaw) { super(); this.side = side; this.cid = cid; this._sendRaw = sendRaw; this.open = false; this.relay = true; this._ik = -1; this._it = 0; }
    send(d) {
      if (!this.open) throw new Error('not open');
      // 메시지 수를 줄이기: 입력은 바뀌었을 때 + 0.12초마다만, 화면 상태는 방장 쪽에서 묶어서 보냄
      if (this.side === 'g' && d && d.t === 'i') { const now = Date.now(); if (d.k === this._ik && now - this._it < 120) return; this._ik = d.k; this._it = now; }
      if (this.side === 'h' && d && d.t === 's' && this._hub) return this._hub.snap(d);
      this._sendRaw({ k: 'd', cid: this.cid, to: this.side === 'h' ? 'g' : 'h', d });
    }
    close() { if (!this.open && this._closed) return; this._closed = true; const was = this.open; this.open = false; try { this._sendRaw({ k: 'x', cid: this.cid, to: this.side === 'h' ? 'g' : 'h' }); } catch (e) {} if (was) setTimeout(() => this.emit('close'), 0); if (this._end) this._end(); }
    _gone() { if (this._closed) return; this._closed = true; const was = this.open; this.open = false; this.emit(was ? 'close' : 'error', { type: 'relay' }); if (this._end) this._end(); }
  }

  // 방장: 방 아이디로 채널을 열어 두고, 들어오는 참가자마다 연결을 만들어 줌
  function host(room, onConnection) {
    const conns = new Map();
    let lastSnap = 0, snapT = null, snapPending = null;
    const ch = new Chan(room, p => {
      if (!p || p.to !== 'h') return;
      if (p.k === 'conn') {
        const old = conns.get(p.cid); if (old) return ch.send({ k: 'acc', cid: p.cid, to: 'g' });
        const c = new Conn('h', p.cid, x => ch.send(x)); c.metadata = p.meta || null; c._hub = hub; c._end = () => conns.delete(p.cid);
        conns.set(p.cid, c); onConnection(c);
        ch.send({ k: 'acc', cid: p.cid, to: 'g' });
        c.open = true; setTimeout(() => c.emit('open'), 0);
        return;
      }
      const c = conns.get(p.cid); if (!c) return;
      if (p.k === 'd' && c.open) c.emit('data', p.d);
      else if (p.k === 'x') c._gone();
    }, st => {
      if (st === 'lost') { conns.forEach(c => c._gone()); conns.clear(); if (!ch.dead) setTimeout(() => ch.open(), 2000); }
    });
    const hub = {
      // 모든 참가자가 같은 화면 상태를 받으므로 한 번만, 초당 최대 20번
      snap(d) {
        snapPending = d; const now = Date.now();
        if (now - lastSnap >= 50) { lastSnap = now; ch.send({ k: 's', to: 'g', d: snapPending }); snapPending = null; }
        else if (!snapT) snapT = setTimeout(() => { snapT = null; if (snapPending) { lastSnap = Date.now(); ch.send({ k: 's', to: 'g', d: snapPending }); snapPending = null; } }, 50 - (now - lastSnap));
      },
      close() { conns.forEach(c => { try { c.close(); } catch (e) {} }); ch.close(); },
    };
    return hub;
  }

  // 참가자: 방 채널에 들어가 방장에게 '연결해 주세요'를 보내고 답을 기다림
  function connect(room, opts) {
    const cid = rid();
    let ch = null;
    const c = new Conn('g', cid, x => ch && ch.send(x)); c.metadata = (opts && opts.metadata) || null;
    c._end = () => setTimeout(() => ch && ch.close(), 300);
    let asked = 0;
    const ask = () => { if (c.open || c._closed) return; ch.send({ k: 'conn', cid, to: 'h', meta: c.metadata }); if (++asked < 6) setTimeout(ask, 1500); };
    ch = new Chan(room, p => {
      if (!p || p.to !== 'g') return;
      if (p.k === 's') { if (c.open) c.emit('data', p.d); return; }
      if (p.cid !== cid) return;
      if (p.k === 'acc') { if (!c.open && !c._closed) { c.open = true; c.emit('open'); } }
      else if (p.k === 'd' && c.open) c.emit('data', p.d);
      else if (p.k === 'x') c._gone();
    }, st => { if (st === 'ready') ask(); else if (st === 'lost') c._gone(); });
    return c;
  }

  window.RopeRelay = { host, connect };
})();
