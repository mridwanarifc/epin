// Port dari epin/game_core.cc dan epin/face_core.cc (repo epin-xiaozhi)
(function (root) {
const W = 128, H = 64, FRAME_MS = 50, T = Math.trunc;
const MENU = 0, READY = 1, PLAY = 2, OVER = 3, EXIT = 4;
const DINO = 0, FLAPPY = 1, STACK = 2, SNAKE = 3, BREAKOUT = 4, METEOR = 5, RADIO = 6, GAMES = 6;
const NAMES = ['DINO','FLAPPY','TUMPUK BALOK','SNAKE','BREAKOUT','METEOR','RADIO'];
const TITLES = ['LOMPAT DINO','FLAPPY BIRD','TUMPUK BALOK','SNAKE','BREAKOUT','HINDARI METEOR'];
const SHIP = [0xC0,0xF0,0xFF,0xFF,0xF0,0xC0], ROCK = [0x1C,0x3E,0x77,0x7F,0x6F,0x3E,0x1C];
const GROUND = 56, DX = 10, DW = 12, DH = 13, BX = 24, BW = 8, BH = 6, PW = 10, GAP = 24, SPACING = 60;
const DINOB = [0x03F,0x02F,0x03F,0x038,0x83E,0xC78,0xFFC,0xFF8,0x7F8,0x3F0,0x1E0];
const LEGA = [0x130,0x180], LEGB = [0x1A0,0x030], BIRD = [0x3C,0x4A,0xCA,0xFF,0x7C,0x38];
const PADW = 26, PADY = 60, BCOLS = 8, BROWS = 3, BTOP = 10, SX = 8, SW = 8, ROCKW = 7;
const LaneY = l => 18 + l * 17;
const LETTERS = [0o25755,0o65656,0o34443,0o65556,0o74647,0o74644,0o34553,0o55755,0o72227,0o11152,0o55655,0o44447,0o57755,0o65555,0o25552,0o65644,0o25573,0o65655,0o34216,0o72222,0o55557,0o55552,0o55775,0o55255,0o55222,0o71247];
const DIGITS = [0o75557,0o26227,0o71747,0o71717,0o55711,0o74717,0o74757,0o71111,0o75757,0o75717];
function glyph(c) {
  if (c >= 'A' && c <= 'Z') return LETTERS[c.charCodeAt(0) - 65];
  if (c >= '0' && c <= '9') return DIGITS[+c];
  return ({':':0o2020,'>':0o42124,'.':0o2,'-':0o700,'&':0o25253})[c] || 0;
}

class GameCore {
  constructor() {
    this.mode = MENU; this.game = DINO; this.radioRequested = false; this.score = 0;
    this.best = [0,0,0,0,0,0]; this.fb = new Uint8Array(1024);
    this.held = false; this.used = false; this.heldMs = 0; this.idleMs = 0; this.overMs = 0;
    this.y = 0; this.vy = 0; this.frame = 0; this.rng = 1;
    this.obs = [0,1,2].map(() => ({x:0,w:0,h:0,passed:false}));
    this.tower = []; this.moving = {x:0,w:0}; this.dirX = 1;
    this.sx = new Uint8Array(96); this.sy = new Uint8Array(96);
    this.len = 0; this.heading = 0; this.turns = 0; this.foodX = 0; this.foodY = 0;
    this.paddle = 0; this.bx = 0; this.by = 0; this.bvx = 0; this.bvy = 0; this.lives = 0; this.bricks = 0;
    this.lane = 1; this.laneDir = 1;
  }
  open(start, g, seed) {
    this.rng = (seed >>> 0) || 1; this.game = g; this.held = this.used = false;
    this.radioRequested = false; this.idleMs = 0; this.reset(); this.mode = start; this.draw();
  }
  random(n) {
    let r = this.rng;
    r = (r ^ (r << 13)) >>> 0; r = (r ^ (r >>> 17)) >>> 0; r = (r ^ (r << 5)) >>> 0;
    this.rng = r; return r % n;
  }
  spawn(o, x) {
    o.x = x; o.passed = false;
    if (this.game === DINO) { o.w = 4 + this.random(6); o.h = 8 + this.random(7); }
    else { o.w = PW; o.h = 6 + this.random(H - GAP - 12); }
  }
  reset() {
    this.score = 0; this.frame = 0; this.vy = 0; this.overMs = 0;
    this.y = (this.game === DINO ? GROUND - DH : 28) * 16;
    const g = this.game;
    if (g === STACK) { this.tower = [{x:44,w:40}]; this.moving = {x:0,w:40}; this.dirX = 1; }
    else if (g === SNAKE) {
      this.len = 3; this.heading = this.turns = 0;
      for (let i = 0; i < 3; ++i) { this.sx[i] = 8 - i; this.sy[i] = 7; }
      this.placeFood();
    } else if (g === BREAKOUT) {
      this.lives = 3; this.bricks = (1 << 24) - 1; this.paddle = T((W - PADW) / 2); this.serve();
    } else if (g === METEOR) {
      this.lane = 1; this.laneDir = 1; let mx = W;
      for (const o of this.obs) { Object.assign(o, {x:mx,w:ROCKW,h:this.random(3),passed:false}); mx += 56; }
      return;
    }
    let x = W + 10;
    for (const o of this.obs) { this.spawn(o, x); x += g === DINO ? 80 + this.random(40) : SPACING; }
  }
  press() {
    this.held = true; this.used = false; this.heldMs = 0; this.idleMs = 0;
    if (this.mode === READY) { this.mode = PLAY; if (this.game !== DINO && this.game !== FLAPPY) return; }
    if (this.mode !== PLAY) return;
    switch (this.game) {
      case DINO: if (this.y >= (GROUND - DH) * 16) this.vy = -96; break;
      case FLAPPY: this.vy = -42; break;
      case STACK: this.dropBlock(); break;
      case SNAKE: if (this.turns < 2) ++this.turns; break;
      case METEOR:
        if (this.lane + this.laneDir < 0 || this.lane + this.laneDir > 2) this.laneDir = -this.laneDir;
        this.lane += this.laneDir; break;
    }
  }
  release() {
    if (!this.held) return;
    this.held = false; this.idleMs = 0;
    if (this.used) return;
    if (this.mode === MENU) this.game = (this.game + 1) % (RADIO + 1);
    else if (this.mode === OVER && this.overMs >= 500) { this.reset(); this.mode = READY; }
  }
  tick() {
    if (this.mode === EXIT) return;
    if (this.held) {
      this.heldMs += FRAME_MS;
      if (!this.used && this.mode === MENU && this.heldMs >= 800) {
        this.used = true;
        if (this.game === RADIO) { this.radioRequested = true; this.mode = EXIT; return; }
        this.reset(); this.mode = READY;
      } else if (this.mode !== MENU && this.heldMs >= (this.game === BREAKOUT && this.mode === PLAY ? 5000 : 2000)) {
        this.mode = EXIT; return;
      }
    }
    if (this.mode === PLAY) {
      ++this.frame;
      [this.stepDino,this.stepFlappy,this.stepStack,this.stepSnake,this.stepBreakout,this.stepMeteor][this.game].call(this);
      if (this.game === STACK) {
        this.idleMs += FRAME_MS;
        if (this.idleMs >= 60000) { this.mode = EXIT; return; }
      }
    } else {
      if (this.mode === OVER) this.overMs += FRAME_MS;
      this.idleMs += FRAME_MS;
      if (this.idleMs >= 60000) { this.mode = EXIT; return; }
    }
    this.draw();
  }
  die() {
    this.mode = OVER; this.overMs = 0; this.idleMs = 0;
    if (this.score > this.best[this.game]) this.best[this.game] = this.score;
  }
  stepDino() {
    const floor = (GROUND - DH) * 16;
    this.vy += 12; this.y += this.vy;
    if (this.y >= floor) { this.y = floor; this.vy = 0; }
    const speed = Math.min(5, 3 + T(this.score / 10)), y = T(this.y / 16);
    for (const o of this.obs) {
      o.x -= speed;
      if (o.x < DX + DW - 3 && o.x + o.w > DX + 3 && y + DH - 1 > GROUND - o.h) this.die();
      if (!o.passed && o.x + o.w < DX) { o.passed = true; ++this.score; }
      if (o.x + o.w < 0) {
        let last = W;
        for (const p of this.obs) if (p.x > last) last = p.x;
        this.spawn(o, last + speed * 18 + this.random(50));
      }
    }
    if (this.mode === OVER && this.score > this.best[DINO]) this.best[DINO] = this.score;
  }
  stepFlappy() {
    this.vy = Math.min(56, this.vy + 6); this.y += this.vy;
    if (this.y < 0) { this.y = 0; this.vy = 0; }
    const y = T(this.y / 16);
    if (y + BH >= H - 1) this.die();
    for (const o of this.obs) {
      o.x -= 2;
      if (o.x < BX + BW - 1 && o.x + o.w > BX + 1 && (y + 1 < o.h || y + BH - 1 > o.h + GAP)) this.die();
      if (!o.passed && o.x + o.w < BX) { o.passed = true; ++this.score; }
      if (o.x + o.w < 0) this.spawn(o, o.x + 3 * SPACING);
    }
    if (this.mode === OVER && this.score > this.best[FLAPPY]) this.best[FLAPPY] = this.score;
  }
  dropBlock() {
    const top = this.tower[this.tower.length - 1], b = {...this.moving};
    if (b.x - top.x >= -2 && b.x - top.x <= 2) b.x = top.x;
    const left = Math.max(b.x, top.x), right = Math.min(b.x + b.w, top.x + top.w);
    if (right <= left) { this.die(); return; }
    if (this.tower.length === 9) this.tower.shift();
    this.tower.push({x:left, w:right - left}); ++this.score;
    this.moving = {x:0, w:right - left}; this.dirX = 1;
  }
  stepStack() {
    const m = this.moving;
    m.x += this.dirX * Math.min(5, 2 + T(this.score / 8));
    if (m.x <= 0) { m.x = 0; this.dirX = 1; }
    else if (m.x + m.w >= W) { m.x = W - m.w; this.dirX = -1; }
  }
  placeFood() {
    let taken = true;
    while (taken) {
      this.foodX = this.random(32); this.foodY = this.random(14); taken = false;
      for (let i = 0; i < this.len; ++i) if (this.sx[i] === this.foodX && this.sy[i] === this.foodY) taken = true;
    }
  }
  stepSnake() {
    const every = this.score < 8 ? 4 : this.score < 20 ? 3 : 2;
    if (this.frame % every) return;
    if (this.turns > 0) { this.heading = (this.heading + 1) % 4; --this.turns; }
    const h = this.heading;
    const x = this.sx[0] + (h === 0) - (h === 2), y = this.sy[0] + (h === 1) - (h === 3);
    if (x < 0 || x >= 32 || y < 0 || y >= 14) { this.die(); return; }
    const eat = x === this.foodX && y === this.foodY, grow = eat && this.len < 96;
    for (let i = 0; i < this.len - (grow ? 0 : 1); ++i) if (this.sx[i] === x && this.sy[i] === y) { this.die(); return; }
    if (grow) ++this.len;
    this.sx.copyWithin(1, 0, this.len - 1); this.sy.copyWithin(1, 0, this.len - 1);
    this.sx[0] = x; this.sy[0] = y;
    if (eat) { ++this.score; this.placeFood(); }
  }
  serve() {
    this.bx = (this.paddle + T(PADW / 2)) * 16; this.by = (PADY - 8) * 16;
    this.bvx = this.random(2) ? 18 : -18; this.bvy = -24;
  }
  stepBreakout() {
    this.paddle = Math.max(0, Math.min(W - PADW, this.paddle + (this.held ? 5 : -5)));
    this.bx += this.bvx; this.by += this.bvy;
    if (this.bx < 0) { this.bx = 0; this.bvx = -this.bvx; }
    else if (this.bx > (W - 2) * 16) { this.bx = (W - 2) * 16; this.bvx = -this.bvx; }
    if (this.by < 0) { this.by = 0; this.bvy = -this.bvy; }
    const x = T(this.bx / 16), y = T(this.by / 16);
    if (y >= BTOP && y < BTOP + BROWS * 5) {
      const bit = T((y - BTOP) / 5) * BCOLS + T(x / 16);
      if (this.bricks & (1 << bit)) {
        this.bricks &= ~(1 << bit); this.bvy = -this.bvy; ++this.score;
        if (this.bricks === 0) {
          this.bricks = (1 << 24) - 1;
          const up = T(this.score / 24) * 4;
          this.serve(); this.bvy -= Math.min(12, up); return;
        }
      }
    }
    if (this.bvy > 0 && y + 2 >= PADY && y < PADY + 2 && x + 2 > this.paddle && x < this.paddle + PADW) {
      this.bvy = -this.bvy;
      this.bvx = (x + 1 - (this.paddle + T(PADW / 2))) * 2;
      if (this.bvx >= 0 && this.bvx < 8) this.bvx = 8;
      if (this.bvx < 0 && this.bvx > -8) this.bvx = -8;
    } else if (y >= H) {
      if (--this.lives === 0) this.die(); else this.serve();
    }
  }
  stepMeteor() {
    const speed = Math.min(5, 2 + T(this.score / 6));
    for (const o of this.obs) {
      o.x -= speed;
      if (o.h === this.lane && o.x < SX + SW - 2 && o.x + o.w > SX + 1) this.die();
      if (!o.passed && o.x + o.w < SX) { o.passed = true; ++this.score; }
      if (o.x + o.w < 0) {
        let last = W - 56;
        for (const p of this.obs) if (p.x > last) last = p.x;
        const nx = last + 56 + this.random(20), lane = this.random(3);
        Object.assign(o, {x:nx, w:ROCKW, h:lane, passed:false});
      }
    }
  }
  pixel(x, y) { if (x >= 0 && x < W && y >= 0 && y < H) this.fb[x + (y >> 3) * W] |= 1 << (y % 8); }
  rect(x, y, w, h) { for (let j = y; j < y + h; ++j) for (let i = x; i < x + w; ++i) this.pixel(i, j); }
  clear(x, y, w, h) { for (let j = y; j < y + h; ++j) for (let i = x; i < x + w; ++i) this.fb[i + (j >> 3) * W] &= ~(1 << (j % 8)); }
  sprite(x, y, rows, w, h) { for (let j = 0; j < h; ++j) for (let i = 0; i < w; ++i) if (rows[j] & (1 << (w - 1 - i))) this.pixel(x + i, y + j); }
  text(x, y, s) {
    for (const c of s) {
      const g = glyph(c);
      for (let j = 0; j < 5; ++j) for (let i = 0; i < 3; ++i) if (g & (1 << ((4 - j) * 3 + 2 - i))) this.pixel(x + i, y + j);
      x += 4;
    }
  }
  center(y, s) { this.text(T((W - s.length * 4) / 2), y, s); }
  drawRadio(name, status, t) {
    this.fb.fill(0); this.center(3, 'RADIO'); this.center(16, name); this.center(27, status);
    if (status === 'MEMUTAR') for (let i = 0; i < 12; ++i) {
      const h = 2 + (t * (3 + i % 4) + i * 5) % 11;
      this.rect(29 + i * 6, 49 - h, 4, h);
    }
    this.center(57, 'KLIK: STOP  2X: GANTI');
  }
  bigDigit(x, d) {
    const y = 15;
    if (d === 1) { this.rect(x, y, 4, 30); return; }
    const s = [0x3F,0x06,0x5B,0x4F,0x66,0x6D,0x7D,0x07,0x7F,0x6F][d];
    if (s & 1) this.rect(x, y, 20, 4);
    if (s & 2) this.rect(x + 16, y, 4, 17);
    if (s & 4) this.rect(x + 16, y + 13, 4, 17);
    if (s & 8) this.rect(x, y + 26, 20, 4);
    if (s & 16) this.rect(x, y + 13, 4, 17);
    if (s & 32) this.rect(x, y, 4, 17);
    if (s & 64) this.rect(x, y + 13, 20, 4);
  }
  // now: {wday, mday, mon, year, hour, min, sec}
  drawClock(now, bars) {
    const DAYS = ['MINGGU','SENIN','SELASA','RABU','KAMIS','JUMAT','SABTU'];
    const MONTHS = ['JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER'];
    this.fb.fill(0); this.text(2, 2, DAYS[now.wday]);
    for (let i = 0; i < bars && i < 3; ++i) this.rect(117 + i * 3, 5 - i * 2, 2, 2 + i * 2);
    this.rect(0, 10, W, 1);
    const d = [T(now.hour / 10), now.hour % 10, T(now.min / 10), now.min % 10];
    let width = 4 + 3 * 3 + 3;
    for (const n of d) width += n === 1 ? 4 : 20;
    let x = T((W - width) / 2);
    for (let i = 0; i < 4; ++i) {
      this.bigDigit(x, d[i]); x += (d[i] === 1 ? 4 : 20) + 3;
      if (i === 1) { this.rect(x, 23, 4, 4); this.rect(x, 33, 4, 4); x += 7; }
    }
    this.center(49, `${now.mday} ${MONTHS[now.mon]} ${now.year}`);
    this.rect(4, 58, 120, 1); this.rect(4, 62, 120, 1); this.rect(4, 58, 1, 5); this.rect(123, 58, 1, 5);
    this.rect(6, 59, T(Math.min(59, now.sec) * 116 / 59), 3);
  }
  draw() {
    this.fb.fill(0);
    if (this.mode === MENU) {
      this.center(1, 'PILIH MENU');
      for (let i = 0; i <= RADIO; ++i) this.text(40, 9 + 7 * i, NAMES[i]);
      this.text(30, 9 + 7 * this.game, '>');
      this.center(58, 'TEKAN:GANTI TAHAN:PILIH');
      return;
    }
    const g = this.game;
    if (g === DINO) {
      this.rect(0, GROUND, W, 1);
      for (let x = 0; x < W; x += 23) this.rect((x + W - (this.frame * 3) % W) % W, GROUND + 3 + x % 3, 3, 1);
      const y = T(this.y / 16);
      this.sprite(DX, y, DINOB, DW, 11);
      const step = this.y >= (GROUND - DH) * 16 && T(this.frame / 3) % 2;
      this.sprite(DX, y + 11, step ? LEGB : LEGA, DW, 2);
      for (const o of this.obs) {
        const mid = o.x + T(o.w / 2) - 1;
        this.rect(mid, GROUND - o.h, 2, o.h);
        if (o.w >= 6) {
          this.rect(o.x, GROUND - o.h + 3, 1, 4); this.rect(o.x, GROUND - o.h + 6, mid - o.x, 1);
          this.rect(o.x + o.w - 1, GROUND - o.h + 2, 1, 4); this.rect(mid, GROUND - o.h + 5, o.x + o.w - mid, 1);
        }
      }
    } else if (g === FLAPPY) {
      this.rect(0, H - 1, W, 1);
      for (const o of this.obs) {
        this.rect(o.x + 1, 0, o.w - 2, o.h - 3); this.rect(o.x, o.h - 3, o.w, 3);
        this.rect(o.x, o.h + GAP, o.w, 3); this.rect(o.x + 1, o.h + GAP + 3, o.w - 2, H - o.h - GAP - 3);
      }
      this.sprite(BX, T(this.y / 16), BIRD, BW, BH);
    } else if (g === STACK) {
      const n = this.tower.length, m = this.moving;
      this.tower.forEach((b, i) => this.rect(b.x, H - 5 * (i + 1), b.w, 4));
      if (this.mode !== OVER) this.rect(m.x, H - 5 * (n + 1), m.w, 4); else this.rect(m.x, H - 5 * (n + 1) + 1, m.w, 2);
    } else if (g === SNAKE) {
      this.rect(0, 7, W, 1);
      for (let i = 0; i < this.len; ++i) this.rect(this.sx[i] * 4, 8 + this.sy[i] * 4, 3, 3);
      this.rect(this.foodX * 4 + 1, 8 + this.foodY * 4, 2, 4); this.rect(this.foodX * 4, 9 + this.foodY * 4, 4, 2);
    } else if (g === BREAKOUT) {
      for (let r = 0; r < BROWS; ++r) for (let i = 0; i < BCOLS; ++i) if (this.bricks & (1 << (r * BCOLS + i))) this.rect(i * 16 + 1, BTOP + r * 5, 14, 4);
      this.rect(this.paddle, PADY, PADW, 3); this.rect(T(this.bx / 16), T(this.by / 16), 2, 2);
      for (let i = 0; i < this.lives; ++i) this.rect(1 + i * 5, 2, 3, 3);
    } else {
      for (let i = 0; i < 12; ++i) this.pixel((i * 37 + W * 8 - this.frame) % W, (i * 23) % H);
      this.sprite(SX, LaneY(this.lane), SHIP, SW, 6);
      for (const o of this.obs) this.sprite(o.x, LaneY(o.h), ROCK, ROCKW, ROCKW);
    }
    const line = String(this.score), tw = line.length * 4 + 1;
    this.clear(W - tw - 1, 0, tw + 1, 7); this.text(W - tw, 1, line);
    if (this.mode === READY) {
      this.clear(22, 12, 84, 17); this.center(14, TITLES[g]); this.center(22, 'TEKAN UNTUK MULAI');
    } else if (this.mode === OVER) {
      this.clear(22, 8, 84, 40); this.center(11, 'GAME OVER');
      this.center(20, `SKOR ${this.score}  TOP ${this.best[g]}`);
      this.center(31, 'TEKAN: LAGI'); this.center(40, 'TAHAN: KELUAR');
    }
  }
}

const F = {SIAGA:0,DENGAR:1,PIKIR:2,BICARA:3,SENANG:4,SEDIH:5,MARAH:6,KAGET:7,SAYANG:8,KEDIP:9,BINGUNG:10,TIDUR:11,NONE:12};
const EMOTIONS = {happy:4,laughing:4,funny:4,delicious:4,silly:4,sad:5,crying:5,angry:6,surprised:7,shocked:7,loving:8,kissy:8,winking:9,cool:9,confident:9,confused:10,embarrassed:10,thinking:2,sleepy:11};
const faceFromEmotion = e => Object.hasOwn(EMOTIONS, e) ? EMOTIONS[e] : F.NONE;
const Round = v => Math.floor(v + 0.5);

function renderFace(face, frame, fb) {
  fb.fill(0);
  const L = 40, R = 88;
  const pixel = (x, y, on) => {
    if (x < 0 || x >= 128 || y < 0 || y >= 64) return;
    if (on) fb[x + (y >> 3) * 128] |= 1 << (y % 8); else fb[x + (y >> 3) * 128] &= ~(1 << (y % 8));
  };
  const box = (x, y, w, h, r, on = true) => {
    if (r > T(w / 2)) r = T(w / 2);
    if (r > T(h / 2)) r = T(h / 2);
    for (let j = 0; j < h; ++j) for (let i = 0; i < w; ++i) {
      const dx = Math.max(2 * r - 2 * i - 1, 2 * i + 1 - 2 * (w - r), 0);
      const dy = Math.max(2 * r - 2 * j - 1, 2 * j + 1 - 2 * (h - r), 0);
      if (dx * dx + dy * dy <= 4 * r * r) pixel(x + i, y + j, on);
    }
  };
  const disc = (cx, cy, r, on = true) => box(cx - r, cy - r, r * 2, r * 2, r, on);
  const line = (x0, y0, x1, y1, th = 2) => {
    const n = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let k = 0; k <= n; ++k) box(Round(x0 + (x1 - x0) * k / n), Round(y0 + (y1 - y0) * k / n), th, th, 0);
  };
  const eye = (cx, cy, w, h, r = 9) => box(cx - T(w / 2), cy - T(h / 2), w, h, r);
  const smile = (cx, y, half, depth) => {
    for (let i = -half; i <= half; ++i) box(cx + i, y + Round(depth * (1 - (i * i) / (half * half))), 1, 2, 0);
  };
  const lid = (cx, top, outer, inner, left) => {
    for (let i = -14; i <= 14; ++i) {
      const k = (i + 14) / 28;
      box(cx + i, top, 1, Round(outer + (inner - outer) * (left ? k : 1 - k)), 0, false);
    }
  };
  const t = frame % 1000000, phase = t % 36;
  const blink = phase === 0 ? 8 : phase === 1 ? 26 : phase === 2 ? 8 : 0;
  const open = h => h - blink > 3 ? h - blink : 3;
  switch (face) {
    case F.NONE: case F.SIAGA: {
      const s = T(t / 20) % 5, look = s === 1 ? -6 : s === 3 ? 6 : 0;
      eye(L + look, 27, 24, open(30)); eye(R + look, 27, 24, open(30)); smile(64 + T(look / 2), 50, 7, 3); break;
    }
    case F.DENGAR:
      eye(L, 29, 28, open(36), 11); eye(R, 29, 28, open(36), 11); box(59, 54, 10, 3, 1);
      for (let i = 0; i < 3; ++i) {
        const h = 4 + ((t + i * 2) % 6) * (3 - i);
        box(2 + i * 5, 32 - T(h / 2), 2, h, 0); box(124 - i * 5, 32 - T(h / 2), 2, h, 0);
      }
      break;
    case F.PIKIR: {
      eye(L + 6, 22, 22, open(24)); eye(R + 6, 22, 22, open(24));
      const n = T(t / 3) % 4;
      for (let i = 0; i < 3; ++i) disc(52 + i * 12, 52, i < n ? 4 : 2);
      break;
    }
    case F.BICARA: {
      eye(L, 23, 22, open(26)); eye(R, 23, 22, open(26));
      const m = [3,9,14,7,12,4,10,6][t % 8], w = 30 - T(m / 2);
      box(64 - T(w / 2), 50 - T(m / 2), w, m, 6);
      if (m > 7) box(64 - T(w / 2) + 3, 50 - T(m / 2) + 3, w - 6, m - 6, 3, false);
      break;
    }
    case F.SENANG: {
      const d = T(t / 3) % 2 * 2;
      for (const cx of [L, R]) { disc(cx, 28 + d, 14); disc(cx, 35 + d, 14, false); box(cx - 14, 34 + d, 28, 10, 0, false); }
      box(48, 40 + d, 32, 18, 9); box(48, 40 + d, 32, 7, 0, false); break;
    }
    case F.SEDIH: {
      eye(L, 28, 24, open(26)); eye(R, 28, 24, open(26)); lid(L, 14, 15, 2, true); lid(R, 14, 15, 2, false);
      for (let i = -8; i <= 8; ++i) box(64 + i, 50 + Round(i * i / 14), 1, 2, 0);
      const y = 42 + (t % 14); disc(30, y, 3); line(29, y - 5, 29, y - 3, 2); break;
    }
    case F.MARAH: {
      const j = t % 4 < 2 ? 0 : 1;
      eye(L + j, 30, 26, open(24), 7); eye(R + j, 30, 26, open(24), 7);
      lid(L + j, 18, 2, 15, true); lid(R + j, 18, 2, 15, false);
      line(L - 13 + j, 11, L + 11 + j, 21, 3); line(R + 11 + j, 11, R - 13 + j, 21, 3);
      box(53 + j, 51, 22, 4, 1); break;
    }
    case F.KAGET: {
      const g = t % 30 < 3 ? t % 30 : 3;
      for (const cx of [L, R]) { disc(cx, 26, 13 + g); disc(cx, 26, 8 + g, false); disc(cx, 26, 5); }
      disc(64, 52, 4 + g); disc(64, 52, 1 + g, false); break;
    }
    case F.SAYANG: {
      const s = t % 8 < 4 ? 0 : 2;
      for (const cx of [L, R]) {
        disc(cx - 6, 22, 7 + s); disc(cx + 6, 22, 7 + s);
        const half = 13 + s;
        for (let j = 0; j <= half + 1; ++j) box(cx - half + j, 24 + j, (half - j) * 2, 1, 0);
      }
      smile(64, 50, 9, 5); break;
    }
    case F.KEDIP:
      eye(L, 27, 24, open(30));
      if (t % 24 < 8) { line(R - 11, 29, R, 24, 3); line(R, 24, R + 11, 29, 3); } else eye(R, 27, 24, 30);
      smile(66, 48, 12, 6); break;
    case F.BINGUNG: {
      eye(L, 30, 26, open(30)); eye(R - 4, 30, 18, open(18), 7);
      for (let i = 0; i < 24; ++i) box(52 + i, 52 + Round(Math.sin((i + t) / 2.5) * 2), 1, 2, 0);
      const y = 4 + (t % 12 < 6 ? 0 : 2);
      line(108, y + 4, 108, y + 2, 3); line(109, y, 115, y, 3); line(117, y + 2, 117, y + 6, 3);
      line(116, y + 8, 112, y + 11, 3); line(112, y + 12, 112, y + 15, 3); box(112, y + 21, 3, 3, 0); break;
    }
    case F.TIDUR: {
      const d = t % 30 < 15 ? 0 : 1;
      box(L - 13, 32 + d, 26, 4, 2); box(R - 13, 32 + d, 26, 4, 2); disc(64, 50 + d, 3 + d * 2); disc(64, 50 + d, 1 + d * 2, false);
      for (let i = 0; i < 3; ++i) {
        const p = (t + i * 10) % 30, x = 96 + T(p / 2), y = 24 - T(p * 4 / 5), s = 4 + T(p / 6);
        line(x, y, x + s, y, 1); line(x + s, y, x, y + s, 1); line(x, y + s, x + s, y + s, 1);
      }
      break;
    }
  }
}
root.Epin = {GameCore, renderFace, faceFromEmotion, F, MENU, READY, PLAY, OVER, EXIT, GAMES, FRAME_MS};
})(typeof window !== 'undefined' ? window : globalThis);
