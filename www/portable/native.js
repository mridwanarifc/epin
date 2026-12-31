// Jembatan ke kode Android: browser biasa tidak bisa mengirim header WebSocket ke server Xiaozhi
(function () {
if (!window.AndroidBridge) return;
const b64 = bytes => { let s = ''; for (const c of bytes) s += String.fromCharCode(c); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const pending = new Map(); let seq = 0, sock = null, audio = null;

const webFetch = window.fetch.bind(window);
window.fetch = (url, opt = {}) => {
  if (!String(url).startsWith('api/')) return webFetch(url, opt);
  return new Promise((ok, fail) => {
    const id = ++seq; pending.set(id, {ok, fail});
    AndroidBridge.request(id, url, JSON.stringify(opt.headers || {}), opt.body || '');
  });
};

class NativeSocket {
  constructor() { this.readyState = 0; this.id = ++seq; sock = this; AndroidBridge.wsOpen(this.id); }
  send(d) {
    if (typeof d === 'string') AndroidBridge.wsText(this.id, d); else AndroidBridge.wsBinary(this.id, b64(d));
  }
  close() { if (this.readyState < 2) { this.readyState = 3; AndroidBridge.wsClose(this.id); queueMicrotask(() => this.onclose?.()); } }
}
window.WebSocket = NativeSocket;

// Radio diputar MediaPlayer Android karena banyak siaran memakai http atau protokol Shoutcast
window.Audio = class {
  constructor() { this.url = ''; this.vol = 1; audio = this; }
  set src(v) { const m = /^radio\/(\d+)$/.exec(v); this.url = m ? STATIONS[+m[1]].url : v; }
  set volume(v) { this.vol = v; AndroidBridge.radioVolume(v); }
  play() { AndroidBridge.radioPlay(this.url, this.vol); return Promise.resolve(); }
  pause() { AndroidBridge.radioStop(); }
  removeAttribute() { this.url = ''; }
  load() {}
};

const hpCalls = new Map();
window.epinHp = (aksi, args) => new Promise(ok => {
  const id = ++seq; hpCalls.set(id, ok);
  AndroidBridge.hp(id, aksi, JSON.stringify(args));
});

window.__native = {
  hp(id, data) {
    const ok = hpCalls.get(id); if (!ok) return; hpCalls.delete(id);
    ok(new TextDecoder().decode(unb64(data)));
  },
  done(id, status, body) {
    const p = pending.get(id); if (!p) return; pending.delete(id);
    if (!status) return p.fail(new Error('tidak ada jaringan'));
    p.ok(new Response([204, 205, 304].includes(status) ? null : unb64(body), {status}));
  },
  ws(id, type, data) {
    if (!sock || sock.id !== id || sock.readyState === 3) return;
    if (type === 'open') { sock.readyState = 1; sock.onopen?.(); }
    else if (type === 'text') sock.onmessage?.({data: new TextDecoder().decode(unb64(data))});
    else if (type === 'binary') sock.onmessage?.({data: unb64(data).buffer});
    else { sock.readyState = 3; sock.onclose?.(); }
  },
  radio(type) {
    if (type === 'playing') audio?.onplaying?.(); else audio?.onerror?.();
  },
};
})();
