(function () {
'use strict';
const {GameCore, renderFace, faceFromEmotion, F, MENU, READY, PLAY, OVER, EXIT} = window.Epin;
const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const store = {
  get(k, d) { try { const v = localStorage.getItem('epin.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('epin.' + k, JSON.stringify(v)); } catch {} },
};
const log = (who, text) => console.debug(who + ': ' + text);
// kotak kecil ini hanya muncul saat ada kode aktivasi
const info = text => { $('info').textContent = text; $('info').hidden = !text; };

// ---------- identitas perangkat virtual (beda dari perangkat asli) ----------
const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0'));
const mac = store.get('mac') || ['02', ...hex(5)].join(':');
const uuid = store.get('uuid') || (() => {
  const h = hex(16).join('');
  return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20)}`;
})();
store.set('mac', mac); store.set('uuid', uuid);

// ---------- keadaan ----------
let state = 'starting', online = false, ws = null, sessionId = '', listeningMode = 'auto';
let systemText = false, noticeUntil = 0, thinking = false, emotion = F.NONE, emotionAt = 0;
let status = 'Initializing...', chat = '', volume = store.get('volume', 70), lamp = false;
const ACTIVE = ['connecting','listening','speaking'];
function setState(s) {
  if (state === s) return;
  state = s;
  if (s !== 'listening') thinking = false;
  status = {idle:'Standby', connecting:'Connecting...', listening:'Listening...', speaking:'Speaking...', activating:'Activation', starting:'Initializing...'}[s] || s;
  if (s === 'idle' || s === 'listening') chat = '';
}
function alertText(title, msg) { status = title; chat = msg; systemText = true; log(title, msg); }

// ---------- audio ----------
let actx, gain, analyser, contoh, micStream, micNode, encoder, decoder, playAt = 0, micTs = 0, decTs = 0, serverRate = 24000;
function audioCtx() {
  if (!actx) {
    actx = new AudioContext(); gain = actx.createGain(); gain.connect(actx.destination);
    analyser = actx.createAnalyser(); analyser.fftSize = 512; gain.connect(analyser); contoh = new Uint8Array(512);
  }
  gain.gain.value = volume / 100;
  actx.resume();
  return actx;
}
async function startMic() {
  if (micStream) return true;
  if (!window.AudioEncoder) { alertText('Error', 'Browser tidak mendukung Opus. Pakai Chrome terbaru.'); return false; }
  try {
    micStream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, channelCount: 1}});
  } catch (e) { alertText('Error', 'Mikrofon tidak bisa dipakai: ' + e.name); return false; }
  if (!powered) { micStream.getTracks().forEach(t => t.stop()); micStream = null; return false; }
  const ctx = new AudioContext({sampleRate: 16000});
  const code = 'class M extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(960);this.n=0}process(i){const c=i[0][0];if(c)for(const s of c){this.b[this.n++]=s;if(this.n===960){this.port.postMessage(this.b.slice());this.n=0}}return true}}registerProcessor("mic",M)';
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], {type: 'text/javascript'})));
  encoder = new AudioEncoder({
    output: chunk => {
      if (state !== 'listening' || ws?.readyState !== 1) return;
      const b = new Uint8Array(chunk.byteLength); chunk.copyTo(b); ws.send(b);
    },
    error: e => log('Audio', e.message),
  });
  encoder.configure({codec: 'opus', sampleRate: 16000, numberOfChannels: 1, bitrate: 24000, opus: {frameDuration: 60000}});
  micNode = new AudioWorkletNode(ctx, 'mic');
  micNode.port.onmessage = ({data}) => {
    if (state !== 'listening') return;
    const frame = new AudioData({format: 'f32', sampleRate: 16000, numberOfFrames: 960, numberOfChannels: 1, timestamp: micTs, data});
    micTs += 60000; encoder.encode(frame); frame.close();
  };
  ctx.createMediaStreamSource(micStream).connect(micNode);
  return true;
}
const sources = new Set();
function playOpus(buf) {
  if (state !== 'speaking' || !window.AudioDecoder) return;
  if (!decoder || decoder.state === 'closed') {
    decoder = new AudioDecoder({
      output: data => {
        const ctx = audioCtx(), b = ctx.createBuffer(1, data.numberOfFrames, data.sampleRate);
        data.copyTo(b.getChannelData(0), {planeIndex: 0, format: 'f32-planar'}); data.close();
        const s = ctx.createBufferSource(); s.buffer = b; s.connect(gain);
        playAt = Math.max(playAt, ctx.currentTime + 0.05); s.start(playAt); playAt += b.duration;
        sources.add(s); s.onended = () => sources.delete(s);
      },
      error: e => log('Audio', e.message),
    });
    decoder.configure({codec: 'opus', sampleRate: serverRate, numberOfChannels: 1});
  }
  decoder.decode(new EncodedAudioChunk({type: 'key', timestamp: decTs, data: buf})); decTs += 60000;
}
function stopPlayback() { for (const s of sources) { try { s.stop(); } catch {} } sources.clear(); playAt = 0; }

// ---------- protokol Xiaozhi ----------
const send = o => { if (ws?.readyState === 1) ws.send(JSON.stringify({session_id: sessionId, ...o})); };
function openChannel() {
  return new Promise(resolve => {
    if (ws?.readyState === 1) return resolve(true);
    if (!online) { alertText('Error', 'Belum tersambung ke server. Jalankan server.js dulu.'); return resolve(false); }
    const sock = new WebSocket(new URL(`ws?device=${mac}&client=${uuid}`, location.href.replace(/^http/, 'ws')));
    ws = sock; sock.binaryType = 'arraybuffer';
    const fail = () => { clearTimeout(timer); resolve(false); };
    const timer = setTimeout(() => { alertText('Error', 'Waktu respons habis'); sock.close(); fail(); }, 10000);
    sock.onopen = () => sock.send(JSON.stringify({type: 'hello', version: 1, features: {mcp: true}, transport: 'websocket',
      audio_params: {format: 'opus', sample_rate: 16000, channels: 1, frame_duration: 60}}));
    sock.onmessage = ({data}) => {
      if (ws !== sock) return;
      if (typeof data !== 'string') return playOpus(data);
      let m; try { m = JSON.parse(data); } catch { return; }
      if (m.type === 'hello') {
        sessionId = m.session_id || ''; serverRate = m.audio_params?.sample_rate || 24000;
        decoder?.state !== 'closed' && decoder?.close();
        clearTimeout(timer); resolve(true);
      } else onMessage(m);
    };
    sock.onclose = () => { fail(); if (ws === sock) { ws = null; stopPlayback(); if (ACTIVE.includes(state)) setState('idle'); } };
  });
}
function closeChannel() { const s = ws; ws = null; s?.close(); stopPlayback(); setState('idle'); }
function listen(mode) {
  listeningMode = mode; systemText = false;
  send({type: 'listen', state: 'start', mode});
  setState('listening');
}
function onMessage(m) {
  if (m.type === 'tts') {
    if (m.state === 'start' && (state === 'idle' || state === 'listening' || state === 'speaking')) setState('speaking');
    else if (m.state === 'sentence_start' && m.text) { thinking = false; chat = m.text; log('Xiaozhi', m.text); }
    else if (m.state === 'stop') {
      // tunggu audio habis diputar sebelum mendengarkan lagi
      const sock = ws, wait = actx ? Math.max(0, playAt - actx.currentTime) * 1000 : 0;
      setTimeout(() => {
        if (ws !== sock || state !== 'speaking') return;
        listeningMode === 'manual' ? setState('idle') : listen(listeningMode);
      }, wait + 120);
    }
  } else if (m.type === 'stt') { thinking = true; chat = m.text || ''; log('Anda', chat); }
  else if (m.type === 'llm' && m.emotion) { window.Avatar?.emosi(m.emotion); emotion = faceFromEmotion(m.emotion); emotionAt = performance.now(); }
  else if (m.type === 'mcp') onMcp(m.payload);
  else if (m.type === 'alert') alertText(m.status, m.message);
}

// ---------- kamera ----------
let vision = null, memotret = false;
async function potret(question, kamera) {
  if (!window.AndroidBridge?.terlihat()) return 'Gagal: buka aplikasi Epin di layar dulu, kamera tidak dipakai dari latar belakang.';
  if (!/^https?:\/\//.test(vision?.url || '')) return 'Gagal: server tidak menyediakan layanan penglihatan untuk perangkat ini.';
  if (memotret) return 'Kamera sedang dipakai, tunggu sebentar.';
  memotret = true;
  const kotak = $('jepret'), video = $('jepretVideo'), hasil = $('jepretFoto'), ket = $('jepretKet');
  const depan = String(kamera).toLowerCase() === 'depan';
  let stream = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({video: {
      facingMode: depan ? 'user' : 'environment', width: {ideal: 1280}, height: {ideal: 960}}});
    kotak.classList.toggle('depan', depan);
    hasil.hidden = true; video.hidden = false; kotak.hidden = false; ket.textContent = 'Siap-siap…';
    video.srcObject = stream; await video.play();
    await sleep(1500); // beri waktu mengarahkan kamera dan menyesuaikan cahaya
    if (!video.videoWidth) throw new Error('gambar kosong');
    const skala = Math.min(1, 800 / Math.max(video.videoWidth, video.videoHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(video.videoWidth * skala); c.height = Math.round(video.videoHeight * skala);
    c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', 0.8);
    stream.getTracks().forEach(t => t.stop()); stream = null;
    hasil.src = url; hasil.hidden = false; video.hidden = true; ket.textContent = 'Sedang melihat…';
    const r = await window.kirimFoto(vision.url, vision.token || '', String(question || 'Apa yang terlihat di foto ini?'), url.split(',')[1]);
    if (!r.ok) return 'Gagal: layanan penglihatan menjawab HTTP ' + r.status;
    return await r.text();
  } catch (e) {
    return e.name === 'NotAllowedError' ? 'Gagal: izin kamera ditolak. Izinkan Kamera di Info aplikasi E-Pin.' : 'Gagal memotret: ' + e.message;
  } finally {
    stream?.getTracks().forEach(t => t.stop());
    video.srcObject = null; kotak.hidden = true; memotret = false;
  }
}

// ---------- MCP ----------
async function onMcp(p) {
  if (!p || p.id === undefined) return;
  const sock = ws;
  const reply = body => { if (ws === sock) send({type: 'mcp', payload: {jsonrpc: '2.0', id: p.id, ...body}}); };
  if (p.method === 'initialize') vision = p.params?.capabilities?.vision || null;
  if (p.method === 'initialize') reply({result: {protocolVersion: '2024-11-05', capabilities: {tools: {}}, serverInfo: {name: 'epin', version: '2.6.1'}}});
  else if (p.method === 'tools/list') reply({result: {tools: window.TOOLS}});
  else if (p.method === 'tools/call') {
    const {name, arguments: a = {}} = p.params || {};
    log('Tool', name + ' ' + JSON.stringify(a));
    try {
      const out = await callTool(name, a);
      reply({result: {content: [{type: 'text', text: typeof out === 'string' ? out : JSON.stringify(out)}], isError: false}});
    } catch (e) { reply({error: {message: e.message}}); }
  } else reply({error: {message: 'Method not implemented: ' + p.method}});
}
async function epinPost(body) {
  try {
    const r = await fetch('api/epin', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
    return r.ok ? await r.text() : '';
  } catch { return ''; }
}
const NOREACH = '{"status":"error","message":"Server E-Pin tidak terjangkau"}';
async function callTool(name, a) {
  const device = store.get('device', '');
  switch (name) {
    case 'self.get_device_status': return {audio_speaker: {volume}, screen: {theme: 'light'}, network: {type: 'wifi', signal: 'strong'}};
    case 'self.audio_speaker.set_volume':
      volume = Math.max(0, Math.min(100, Math.round(+a.volume) || 0)); store.set('volume', volume); if (gain) gain.gain.value = volume / 100;
      noticeUntil = performance.now() + 3000; status = 'Volume ' + volume; return true;
    case 'self.camera.take_photo': return potret(a.question, a.kamera);
    case 'self.lamp.get_state': return {power: lamp};
    case 'self.lamp.turn_on': lamp = true; return true;
    case 'self.lamp.turn_off': lamp = false; return true;
    case 'self.epin.hubungkan': {
      const res = await epinPost({action: 'ptPair', code: String(a.kode || '')});
      let d; try { d = JSON.parse(res).device; } catch {}
      if (typeof d === 'string') { store.set('device', d); return 'Berhasil terhubung ke E-Pin'; }
      return 'Gagal: kode salah, kedaluwarsa, atau server tidak terjangkau';
    }
    case 'self.epin.keuangan': return device ? (await epinPost({action: 'ptData', device})) || NOREACH : window.PAIR_MSG;
    case 'self.epin.lihat': case 'self.epin.transaksi': case 'self.epin.kelola': case 'self.epin.harian': {
      if (!device) return window.PAIR_MSG;
      const args = {};
      for (const [k, v] of Object.entries(a)) if (v !== '') args[k] = String(v);
      return (await epinPost({action: 'ptCmd', device, cmd: name.split('.')[2], args})) ||
        '{"status":"error","message":"Tidak ada jawaban dari server. Data mungkin sudah tersimpan, periksa dulu dengan epin.lihat sebelum mengulang."}';
    }
    case 'self.game.mulai': {
      const i = ['dino','flappy','tumpuk','snake','breakout','meteor'].indexOf(a.jenis);
      return gameStart(i < 0 ? MENU : READY, Math.max(0, i)) ? 'Game dibuka. Tekan tombol untuk bermain.' : 'Game tidak bisa dibuka (mungkin sudah berjalan).';
    }
    case 'self.radio.putar': {
      const want = String(a.stasiun || '').toLowerCase();
      const i = want ? STATIONS.findIndex(s => s.name.toLowerCase().includes(want)) : -1;
      if (want && i < 0) return 'Stasiun tidak ada. Panggil self.radio.daftar.';
      radioStart(i); return 'Radio akan diputar setelah jawaban selesai. Klik tombol untuk berhenti.';
    }
    case 'self.radio.daftar': return STATIONS.map(s => s.name).join(', ');
    case 'self.radio.stop': radioStop(); return 'Radio dihentikan.';
    case 'self.hp.notifikasi': case 'self.hp.pesan': case 'self.hp.kontrol': case 'self.hp.layar': {
      if (!device) return window.PAIR_MSG;
      const body = {action: 'ptHp', device};
      for (const [k, v] of Object.entries(a)) if (v !== '') body[k] = String(v);
      return (await epinPost(body)) ||
        '{"status":"error","message":"Tidak ada jawaban. Perintah mungkin sudah dijalankan, periksa dulu sebelum mengulang."}';
    }
  }
  throw new Error('Unknown tool: ' + name);
}

// ---------- aksi percakapan ----------
async function connectThen(mode, before) {
  audioCtx(); systemText = false; setState('connecting');
  if (!(await startMic()) || !(await openChannel())) { if (state === 'connecting') setState('idle'); return; }
  if (!powered) { const s = ws; ws = null; s?.close(); return; }
  if (state !== 'connecting') return;
  before?.(); listen(mode);
}
function abort() { send({type: 'abort'}); stopPlayback(); }
function toggleChat() {
  if (state === 'activating') return;
  if (state === 'idle') { if (ws?.readyState === 1) { audioCtx(); listen('auto'); } else connectThen('auto'); }
  else if (state === 'speaking') abort();
  else if (state === 'listening') closeChannel();
}
function startListening() {
  if (state === 'activating') return setState('idle');
  if (state === 'idle') { if (ws?.readyState === 1) { audioCtx(); listen('manual'); } else connectThen('manual'); }
  else if (state === 'speaking') { abort(); listen('manual'); }
}
let touchHeld = false;
function stopListening() {
  if (state === 'listening') { send({type: 'listen', state: 'stop'}); thinking = true; setState('idle'); }
  else if (state === 'connecting') setState('idle');
}
function wakeWord() {
  if (state === 'idle') {
    const detect = () => send({type: 'listen', state: 'detect', text: '你好小智'});
    if (ws?.readyState === 1) { audioCtx(); detect(); listen('auto'); } else connectThen('auto', detect);
  } else if (state === 'speaking') abort();
  else if (state === 'listening') closeChannel();
}

// tombol Bicara di notifikasi
window.epinBicara = () => { if (powered) toggleChat(); };

// ---------- radio ----------
let radio = {wanted: false, station: store.get('stasiun', 0), status: '', started: 0, running: false};
const player = new Audio();
function radioStart(i = -1) {
  if (i < 0) i = store.get('stasiun', 0);
  radio.station = i >= 0 && i < STATIONS.length ? i : 0; radio.started = performance.now(); radio.wanted = true;
  if (!radio.running) radioRun();
}
function radioStop() { radio.wanted = false; player.pause(); }
async function radioRun() {
  radio.running = true; radio.status = 'MENUNGGU';
  let spoke = false, closing = false, ms = 0;
  for (; radio.wanted && state !== 'idle' && ms < 30000; ms += 100) {
    if (state === 'speaking') spoke = true;
    else if (state === 'listening' && !closing && (spoke || ms > 5000)) { closeChannel(); closing = true; }
    await sleep(100);
  }
  if (radio.wanted && state === 'idle') {
    const s = ws; ws = null; s?.close();
    let last = -1, failures = 0;
    while (radio.wanted && state === 'idle') {
      const i = radio.station;
      if (i !== last) { last = i; failures = 0; store.set('stasiun', i); }
      if (failures >= 3) {
        for (let w = 0; w < 60000 && radio.wanted && radio.station === i; w += 100) await sleep(100);
        if (radio.station === i) break;
        continue;
      }
      radio.status = 'MENYAMBUNG';
      const begin = performance.now();
      let ended = false;
      player.onplaying = () => { radio.status = 'MEMUTAR'; };
      player.onended = player.onerror = () => { ended = true; };
      player.src = online ? `radio/${i}` : STATIONS[i].url; player.volume = volume / 100;
      player.play().catch(() => { ended = true; });
      while (radio.wanted && radio.station === i && state === 'idle' && !ended) await sleep(100);
      player.pause(); player.removeAttribute('src'); player.load();
      if (!radio.wanted || radio.station !== i || state !== 'idle') continue;
      radio.status = 'GAGAL: PUTUS';
      failures = performance.now() - begin > 30000 ? 0 : failures + 1;
      await sleep(1500);
    }
  }
  radio.running = false; radio.wanted = false;
}

// ---------- game ----------
const core = new GameCore();
let game = {active: false, playing: false, queue: [], startMode: MENU, startGame: 0, settled: false, spoke: false, closing: false, wait: 0};
function gameStart(mode, g) {
  if (game.active) return false;
  radioStop(); Object.assign(game, {active: true, startMode: mode, startGame: g, queue: []}); return true;
}
function gameButton(down) { if (game.active) game.queue.push(down); }

// ---------- on/off ----------
let powered = true, bootUntil = 0;
function powerOff() {
  powered = false; clearTimeout(clickTimer); clicks = 0;
  radioStop(); Object.assign(game, {active: false, playing: false, queue: []});
  const s = ws; ws = null; s?.close(); stopPlayback();
  micStream?.getTracks().forEach(t => t.stop()); micNode?.context.close(); encoder?.close(); micStream = micNode = encoder = null;
  if (ACTIVE.includes(state)) setState('idle');
  systemText = false; noticeUntil = 0;
}
function powerOn() { powered = true; bootUntil = performance.now() + 1500; }

// aplikasi masuk latar belakang: percakapan dihentikan dan mikrofon dilepas
window.epinPause = () => {
  const s = ws; ws = null; s?.close(); stopPlayback();
  micStream?.getTracks().forEach(t => t.stop()); micNode?.context.close(); encoder?.close(); micStream = micNode = encoder = null;
  if (ACTIVE.includes(state)) setState('idle');
};

// ---------- tombol (waktu mengikuti komponen button ESP-IDF: klik ganda 180 ms, tekan lama 1,5 s) ----------
let clickTimer = 0, clicks = 0, downAt = 0;
const buttons = {
  boot: {
    down() { if (!powered) return; gameButton(true); clearTimeout(clickTimer); downAt = performance.now(); },
    up() {
      if (!powered) return;
      gameButton(false);
      if (performance.now() - downAt >= 1500) { clicks = 0; return; }
      ++clicks;
      clickTimer = setTimeout(() => {
        const n = clicks; clicks = 0;
        if (n === 2) { if (radio.wanted) radio.station = (radio.station + 1) % STATIONS.length; else if (state === 'idle') gameStart(MENU, 0); }
        else if (n === 1) {
          if (game.active) return;
          if (radio.wanted) { if (performance.now() - radio.started > 1000) radioStop(); return; }
          toggleChat();
        }
      }, 180);
    },
  },
  power: {down() {}, up() { powered ? powerOff() : powerOn(); }},
};
for (const [id, b] of Object.entries(buttons)) {
  const el = $(id); let pressed = false;
  b.press = v => (v ? down : up)();
  const down = () => { if (!pressed) { pressed = true; el.classList.add('on'); window.Casing?.cap(id, true); b.down(); } };
  const up = () => { if (pressed) { pressed = false; el.classList.remove('on'); window.Casing?.cap(id, false); b.up(); } };
  el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); down(); });
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('contextmenu', e => e.preventDefault());
  const key = {boot: 'Space', power: 'KeyP'}[id];
  addEventListener('keydown', e => { if (e.code === key) { e.preventDefault(); if (!e.repeat) down(); } });
  addEventListener('keyup', e => { if (e.code === key) { e.preventDefault(); up(); } });
}

window.epinPress = (id, v) => buttons[id].press(v);

// ---------- layar bulat GC9A01 240x240 (kanvas 2x) ----------
const cv = $('lcd'), g = cv.getContext('2d'), TEAL = '#5eead4';
const tmp = document.createElement('canvas'); tmp.width = 128; tmp.height = 64;
const tg = tmp.getContext('2d'), img = tg.createImageData(128, 64);
function bg() { g.fillStyle = '#05080f'; g.fillRect(0, 0, 480, 480); }
function blit(fb, scale = 3.3) {
  for (let y = 0; y < 64; ++y) for (let x = 0; x < 128; ++x) {
    const on = fb[x + (y >> 3) * 128] & (1 << (y % 8));
    img.data.set(on ? [94, 234, 212, 255] : [5, 8, 15, 255], (y * 128 + x) * 4);
  }
  tg.putImageData(img, 0, 0); bg(); g.imageSmoothingEnabled = false;
  g.drawImage(tmp, 240 - 64 * scale, 240 - 32 * scale, 128 * scale, 64 * scale);
}
function textScreen() {
  bg(); g.fillStyle = '#e6fffb'; g.textAlign = 'center';
  g.font = '600 38px system-ui,sans-serif'; g.fillText(status, 240, 110, 360);
  g.font = '110px sans-serif'; g.fillText('😶', 240, 280);
  g.font = '32px system-ui,sans-serif';
  const w = g.measureText(chat).width;
  if (w <= 340) g.fillText(chat, 240, 370);
  else {
    g.save(); g.beginPath(); g.rect(60, 330, 360, 60); g.clip(); g.textAlign = 'left';
    g.fillText(chat, 420 - ((performance.now() / 10) % (w + 360)), 370); g.restore();
  }
}
// Jam standby: detik berupa cincin melingkar
function clockScreen() {
  const t = wib(), ms = Date.now() % 1000, frac = (t.sec + ms / 1000) / 60;
  const DAYS = ['MINGGU','SENIN','SELASA','RABU','KAMIS','JUMAT','SABTU'];
  const MONTHS = ['JAN','FEB','MAR','APR','MEI','JUN','JUL','AGU','SEP','OKT','NOV','DES'];
  const two = n => String(n).padStart(2, '0'), start = -Math.PI / 2, end = start + frac * Math.PI * 2;
  bg(); g.lineCap = 'round';
  for (let i = 0; i < 60; ++i) {
    const a = start + i / 60 * Math.PI * 2, r = i % 5 ? 200 : 192;
    g.strokeStyle = i <= t.sec ? TEAL : '#27343f'; g.lineWidth = i % 5 ? 3 : 5;
    g.beginPath(); g.moveTo(240 + Math.cos(a) * r, 240 + Math.sin(a) * r); g.lineTo(240 + Math.cos(a) * 206, 240 + Math.sin(a) * 206); g.stroke();
  }
  g.lineWidth = 14; g.strokeStyle = '#16222c'; g.beginPath(); g.arc(240, 240, 224, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = TEAL; g.beginPath(); g.arc(240, 240, 224, start, end); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(240 + Math.cos(end) * 224, 240 + Math.sin(end) * 224, 11, 0, Math.PI * 2); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = TEAL; g.font = '600 30px system-ui,sans-serif'; g.fillText(DAYS[t.wday], 240, 145);
  g.fillStyle = '#fff'; g.font = '700 116px system-ui,sans-serif'; g.fillText(`${two(t.hour)}:${two(t.min)}`, 240, 240, 340);
  g.fillStyle = '#b6c6d2'; g.font = '30px system-ui,sans-serif'; g.fillText(`${t.mday} ${MONTHS[t.mon]} ${t.year}`, 240, 328);
  g.fillStyle = TEAL; for (let i = 0; i < 3; ++i) g.fillRect(224 + i * 13, 100 - (i + 1) * 8, 8, (i + 1) * 8);
  g.textBaseline = 'alphabetic';
}
const faceFb = new Uint8Array(1024);
let face = F.SIAGA, faceFrame = 3, idleMs = 0, lastState = '';
function wib() {
  const d = new Date(Date.now() + 7 * 3600e3);
  return {wday: d.getUTCDay(), mday: d.getUTCDate(), mon: d.getUTCMonth(), year: d.getUTCFullYear(), hour: d.getUTCHours(), min: d.getUTCMinutes(), sec: d.getUTCSeconds()};
}
function screenStep() {
  setTimeout(() => window.Casing?.refresh(), 0);
  if (state !== lastState) { lastState = state; idleMs = 0; }
  const system = state === 'starting' || state === 'activating';
  if (game.active && !game.playing) {
    core.best = store.get('best', [0,0,0,0,0,0]);
    core.open(game.startMode, game.startGame, crypto.getRandomValues(new Uint32Array(1))[0]);
    Object.assign(game, {playing: true, settled: false, spoke: false, closing: false, wait: 0});
  }
  if (game.playing) {
    while (game.queue.length) game.queue.shift() ? core.press() : core.release();
    const before = core.mode; core.tick();
    if (before === PLAY && core.mode === OVER) store.set('best', core.best);
    let leave = core.mode === EXIT || system;
    if (!game.settled) {
      game.wait += 50;
      if (state === 'idle') game.settled = true;
      else if (state === 'speaking') game.spoke = true;
      else if (state === 'listening' && !game.closing && (game.spoke || game.wait > 5000)) { closeChannel(); game.closing = true; }
    } else if (state !== 'idle') leave = true;
    if (leave) {
      game.playing = game.active = false; idleMs = 0;
      if (core.radioRequested && !system) { core.radioRequested = false; radioStart(); }
    }
  }
  const now = performance.now(), playing = game.playing;
  if (!powered) { g.fillStyle = '#000'; g.fillRect(0, 0, 480, 480); }
  else if (now < bootUntil) {
    bg(); g.fillStyle = TEAL; g.textAlign = 'center'; g.font = '800 96px system-ui,sans-serif'; g.fillText('epin', 240, 270);
  }
  else if (playing) blit(core.fb);
  else if (system || systemText || noticeUntil > now) textScreen();
  else if (radio.wanted) { core.drawRadio(STATIONS[radio.station].name, radio.status, faceFrame++); idleMs = 0; blit(core.fb); }
  else if (state === 'idle') { face = F.NONE; clockScreen(); }
  else {
    const em = now - emotionAt < 3000 ? emotion : F.NONE;
    const next = state === 'connecting' ? F.PIKIR : em !== F.NONE ? em : state === 'listening' ? (thinking ? F.PIKIR : F.DENGAR) : F.BICARA;
    if (next !== face) { face = next; faceFrame = 3; }
    renderFace(face, faceFrame++, faceFb); blit(faceFb, 3.5);
  }
  if (noticeUntil && noticeUntil <= now) { noticeUntil = 0; const s = state; state = ''; setState(s); }
  if (!powered) lamp = false;
  const period = playing || state === 'idle' ? 50 : 100;
  if (idleMs < 60000) idleMs += period;
  setTimeout(screenStep, period);
}

// ---------- sambungan ke tampilan (ui.js) ----------
window.EpinApp = {
  get terhubung() { return Boolean(store.get('device', '')); },
  async hubungkan(kode) { return callTool('self.epin.hubungkan', {kode}); },
  putus() { store.set('device', ''); },
  get state() { return state; }, get status() { return status; }, get chat() { return chat; }, get thinking() { return thinking; },
  get powered() { return powered; }, get lamp() { return lamp; }, get game() { return game.active || game.playing; }, get radio() { return radio.wanted; },
  get system() { return state === 'activating' || systemText || noticeUntil > performance.now(); },
  get volume() { return volume; },
  set volume(v) { volume = v; store.set('volume', v); if (gain) gain.gain.value = v / 100; },
  // keras suara yang sedang diputar, 0..1, untuk gerak bibir
  level() {
    if (!analyser || state !== 'speaking') return 0;
    analyser.getByteTimeDomainData(contoh);
    let n = 0; for (const c of contoh) n += (c - 128) ** 2;
    return Math.sqrt(n / contoh.length) / 128;
  },
  lepasMik() {
    if (!micStream) return;
    const s = ws; ws = null; s?.close();
    micStream.getTracks().forEach(t => t.stop()); micNode?.context.close(); encoder?.close(); micStream = micNode = encoder = null;
  },
  // dipanggil namanya: bunyi "ting", lalu percakapan dimulai seperti menekan tombol
  bangun(sapaan) {
    if (!powered || state !== 'idle' || game.active) return;
    const ctx = audioCtx(), o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 988; o.connect(g); g.connect(ctx.destination);
    g.gain.setValueAtTime(0.18 * volume / 100 + 0.001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    o.start(); o.stop(ctx.currentTime + 0.36);
    const detect = sapaan ? () => send({type: 'listen', state: 'detect', text: sapaan}) : undefined;
    connectThen('auto', detect);
  },
};

// ---------- menyalakan: OTA dan aktivasi ----------
async function boot() {
  screenStep();
  if (window.AndroidBridge) {
    // di dalam aplikasi E-Pin, sambungannya sudah disediakan oleh menu Kendali HP
    const bawaan = window.AndroidBridge.getDevice?.();
    if (bawaan) store.set('device', bawaan);
  }
  const headers = {'Content-Type': 'application/json', 'Device-Id': mac, 'Client-Id': uuid};
  for (;;) {
    let ota;
    try {
      const r = await fetch('api/ota', {method: 'POST', headers, body: '{}'});
      if (!r.ok) throw new Error('HTTP ' + r.status);
      ota = await r.json();
    } catch (e) {
      setState('idle');
      if (!window.AndroidBridge) return;
      await sleep(10000); continue;
    }
    online = true;
    if (!ota.activation?.code) break;
    setState('activating'); alertText('Activation', ota.activation.message || ota.activation.code);
    info(`Kode aktivasi ${ota.activation.code} · daftarkan di xiaozhi.me`);
    for (let i = 0; i < 10 && state === 'activating'; ++i) {
      const r = await fetch('api/ota/activate', {method: 'POST', headers, body: '{}'}).catch(() => null);
      if (r?.status === 200) break;
      await sleep(3000);
    }
    if (state !== 'activating') break;
  }
  systemText = false; state = ''; setState('idle'); info('');
  window.AndroidBridge?.ready();
}
boot();
})();
