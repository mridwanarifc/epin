// Karakter asisten 3D (orisinal), dibuat dengan three.js tanpa berkas model
(function () {
'use strict';
const T = window.THREE, wadah = document.getElementById('v');
const PILIHAN = {
  kulit: ['#ffdcc6', '#f6c3a0', '#e0a37c', '#b9774f', '#8a5236'],
  rambut: ['#2b1b17', '#5a3222', '#9a5b2e', '#d9a45b', '#1c1c28', '#8d3f8f'],
  mata: ['#6b3f22', '#2f7fb5', '#3f8f55', '#7a5ab8', '#2b2b33'],
  bibir: ['#d9606e', '#e0787f', '#b84a5c', '#c96a55', '#a93f6b'],
  baju: ['#7c5cff', '#ff6f91', '#19a7a0', '#2f6fed', '#f2a93b', '#2d3142'],
  hijab: ['#e8a0b4', '#9bb7d4', '#b8a6d9', '#2d3142', '#d9c3a5', '#5f8f7a'],
};
const AWAL = {model: 'panjang', kulit: PILIHAN.kulit[1], rambut: PILIHAN.rambut[1], mata: PILIHAN.mata[0],
  bibir: PILIHAN.bibir[0], baju: PILIHAN.baju[0], hijab: PILIHAN.hijab[0], kacamata: false, anting: true, jepit: true};

let renderer;
try { renderer = new T.WebGLRenderer({antialias: true, alpha: true, preserveDrawingBuffer: false}); }
catch (e) { wadah.textContent = 'HP ini tidak mendukung tampilan 3D'; window.Avatar = {PILIHAN, AWAL, atur() {}, emosi() {}, keadaan() {}}; return; }
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.outputEncoding = T.sRGBEncoding;
wadah.appendChild(renderer.domElement);
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(24, 1, 0.1, 60);
scene.add(new T.HemisphereLight(0xfff4ec, 0x8a7a9a, 0.62));
const utama = new T.DirectionalLight(0xfff1e4, 0.62); utama.position.set(2.2, 2.4, 4); scene.add(utama);
const isi = new T.DirectionalLight(0xdfe6ff, 0.22); isi.position.set(-3, 0.4, 2.5); scene.add(isi);
const tepi = new T.DirectionalLight(0xc9b4ff, 0.55); tepi.position.set(-1.5, 2, -3); scene.add(tepi);
const lampu = new T.PointLight(0xffd27a, 0, 9); lampu.position.set(2, 1.2, 1.5); scene.add(lampu);

const warna = h => new T.Color(h).convertSRGBToLinear();
const bahan = (h, o = {}) => new T.MeshStandardMaterial(Object.assign({color: warna(h), roughness: 0.62, metalness: 0}, o));
const M = {kulit: bahan('#f6c3a0', {roughness: 0.55}), rambut: bahan('#5a3222', {roughness: 0.42, side: T.DoubleSide}),
  bibir: bahan('#d9606e', {roughness: 0.35}), baju: bahan('#7c5cff', {roughness: 0.75}), hijab: bahan('#e8a0b4', {roughness: 0.82, side: T.DoubleSide}),
  putih: bahan('#fbf7f4', {roughness: 0.25}), gelap: bahan('#2a1714'), mulut: bahan('#5a1f26', {side: T.DoubleSide}),
  gigi: bahan('#fdfaf6', {side: T.DoubleSide, roughness: 0.3}), lidah: bahan('#d96d74', {side: T.DoubleSide}),
  alis: bahan('#4a2a1e'), emas: bahan('#f0c56a', {metalness: 0.5, roughness: 0.3}), bingkai: bahan('#3a2b3f', {roughness: 0.3})};

const mesh = (geo, mat, induk, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); induk.add(m); return m; };
const bola = (r, mat, induk, x, y, z, sx = 1, sy = 1, sz = 1) => {
  const m = mesh(new T.SphereGeometry(r, 40, 32), mat, induk, x, y, z); m.scale.set(sx, sy, sz); return m;
};
// Tabung yang meruncing, untuk helai rambut, alis, dan bulu mata
function helai(titik, r0, r1, r2, mat, induk, gepeng = 1) {
  const curve = new T.CatmullRomCurve3(titik.map(p => new T.Vector3(...p)));
  const seg = 40, sisi = 12, geo = new T.TubeGeometry(curve, seg, 1, sisi, false), pos = geo.attributes.position, c = new T.Vector3(), v = new T.Vector3();
  for (let i = 0; i <= seg; ++i) {
    const t = i / seg, r = t < 0.5 ? r0 + (r1 - r0) * t * 2 : r1 + (r2 - r1) * (t - 0.5) * 2;
    curve.getPointAt(t, c);
    for (let j = 0; j <= sisi; ++j) {
      const k = i * (sisi + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r); v.z *= gepeng; v.add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  const m = mesh(geo, mat, induk);
  if (r0 > 0.015) bola(r0, mat, m, ...titik[0], 1, 1, gepeng);
  return m;
}

// ---------- bentuk kepala ----------
const halus = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function bentuk(v, skala = 1) {
  const bawah = halus(0.05, -1, v.y);
  v.x *= (1 - 0.22 * bawah * bawah) * 0.99;
  v.z *= v.z > 0 ? 0.93 - 0.06 * bawah : 0.98;
  v.y *= v.y < 0 ? 0.96 : 1.04;
  const pipi = Math.exp(-(((Math.abs(v.x) - 0.5) ** 2) + ((v.y + 0.36) ** 2)) * 14);
  if (v.z > 0) v.z += 0.045 * pipi;
  return v.multiplyScalar(skala);
}
function kulitKepala(skala) {
  const geo = new T.SphereGeometry(1, 128, 112);
  const p = geo.attributes.position, v = new T.Vector3();
  for (let i = 0; i < p.count; ++i) { bentuk(v.fromBufferAttribute(p, i), skala); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals();
  return geo;
}
// Membuang piksel di area wajah; syarat ditulis dalam GLSL dengan p = posisi pada kepala
function berlubang(bahanAsli, skala, syarat) {
  const m = bahanAsli.clone(); m.color = bahanAsli.color;
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vAsal;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAsal = position / ' + skala.toFixed(3) + ';');
    sh.fragmentShader = 'varying vec3 vAsal;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n vec3 p = vAsal; if (' + syarat + ') discard;');
  };
  m.customProgramCacheKey = () => syarat + skala;
  return m;
}

const semua = new T.Group(); scene.add(semua);
const badan = new T.Group(); semua.add(badan);
const kepala = new T.Group(); kepala.position.y = 0; semua.add(kepala);
const wajah = mesh(kulitKepala(1), M.kulit, kepala);
// Kedalaman permukaan wajah pada titik (x, y): kebalikan dari bentuk(), tanpa raycast
function depan(x, y) {
  const uy = y / (y < 0 ? 0.96 : 1.04), bawah = halus(0.05, -1, uy);
  const ux = x / ((1 - 0.22 * bawah * bawah) * 0.99), sisa = 1 - ux * ux - uy * uy;
  if (sisa <= 0) return 0.05;
  const pipi = Math.exp(-(((Math.abs(x) - 0.5) ** 2) + ((y + 0.36) ** 2)) * 14);
  return Math.sqrt(sisa) * (0.93 - 0.06 * bawah) + 0.045 * pipi;
}

// ---------- mata ----------
function teksturIris(hex) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), w = new T.Color(hex);
  const nada = f => '#' + w.clone().multiplyScalar(f).getHexString();
  const rad = g.createRadialGradient(128, 160, 20, 128, 128, 126);
  rad.addColorStop(0, nada(1.7)); rad.addColorStop(0.55, nada(1)); rad.addColorStop(0.9, nada(0.55)); rad.addColorStop(1, '#1a0f10');
  g.fillStyle = rad; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 3;
  for (let i = 0; i < 48; ++i) { const a = i / 48 * 6.283; g.beginPath(); g.moveTo(128 + Math.cos(a) * 66, 128 + Math.sin(a) * 66); g.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108); g.stroke(); }
  g.fillStyle = '#120a0c'; g.beginPath(); g.arc(128, 128, 62, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(88, 84, 30, 0, 7); g.fill(); g.beginPath(); g.arc(168, 172, 13, 0, 7); g.fill();
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
}
const bahanIris = new T.MeshBasicMaterial({transparent: true});
const R = 0.285;
const mata = [-1, 1].map(s => {
  const g = new T.Group(); g.position.set(s * 0.37, 0.0, depan(s * 0.37, 0) - 0.125); g.scale.set(1, 1.08, 0.62); kepala.add(g);
  mesh(new T.SphereGeometry(R, 48, 40), M.putih, g);
  // Iris berupa kubah yang menempel pada bola mata
  const geoIris = new T.SphereGeometry(R * 1.008, 40, 20, 0, Math.PI * 2, 0, 0.62);
  geoIris.rotateX(Math.PI / 2);
  const p = geoIris.attributes.position, uv = geoIris.attributes.uv, lebar = R * Math.sin(0.62);
  for (let i = 0; i < p.count; ++i) uv.setXY(i, 0.5 + p.getX(i) / lebar / 2, 0.5 + p.getY(i) / lebar / 2);
  const iris = mesh(geoIris, bahanIris, g);
  const atas = new T.Group(), bawah = new T.Group(); g.add(atas, bawah);
  mesh(new T.SphereGeometry(R * 1.045, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), M.kulit, atas);
  mesh(new T.SphereGeometry(R * 1.03, 48, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.kulit, bawah);
  const lengkung = [];
  for (let i = 0; i <= 10; ++i) { const a = -1.25 + i / 10 * 2.5; lengkung.push([Math.sin(a) * R * 1.06, 0, Math.cos(a) * R * 1.06]); }
  if (s < 0) lengkung.reverse();
  helai(lengkung, 0.008, 0.026, 0.03, M.gelap, atas);
  const ujung = s * Math.sin(1.25) * R * 1.06, zu = Math.cos(1.25) * R * 1.06;
  for (const [dx, dy, dz] of [[0.075, 0.065, 0.0], [0.085, 0.012, -0.02]]) helai([[ujung, 0, zu], [ujung + s * dx * 0.6, dy * 0.4, zu + 0.03], [ujung + s * dx, dy, zu + dz]], 0.022, 0.014, 0.002, M.gelap, atas);
  return {s, g, iris, atas, bawah};
});

// ---------- alis, hidung, pipi, telinga ----------
const alis = [-1, 1].map(s => {
  const g = new T.Group(); g.position.set(s * 0.39, 0.4, 0); kepala.add(g);
  const titik = [-0.2, -0.07, 0.07, 0.2].map((dx, i) => [s * dx, [0, 0.045, 0.045, -0.005][i], depan(s * (0.39 + dx), 0.42) + 0.018]);
  if (s < 0) titik.reverse();
  helai(titik, s < 0 ? 0.008 : 0.03, 0.028, s < 0 ? 0.03 : 0.008, M.alis, g);
  return {s, g};
});
bola(0.085, M.kulit, kepala, 0, -0.235, depan(0, -0.235) - 0.02, 1.02, 0.86, 0.95);
helai([[0, -0.02, depan(0, -0.02) - 0.02], [0, -0.14, depan(0, -0.14) - 0.005], [0, -0.22, depan(0, -0.22) - 0.015]], 0.005, 0.035, 0.055, M.kulit, kepala);
const bulat = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c);
})();
const bahanPipi = new T.MeshBasicMaterial({color: warna('#ff6f7d'), map: bulat, transparent: true, opacity: 0.3, depthWrite: false});
for (const s of [-1, 1]) {
  const geo = new T.PlaneGeometry(0.34, 0.22, 16, 12), p = geo.attributes.position;
  for (let i = 0; i < p.count; ++i) { const x = p.getX(i) + s * 0.52, y = p.getY(i) - 0.3; p.setXYZ(i, x, y, depan(x, y) + 0.006); }
  mesh(geo, bahanPipi, kepala);
}
const telinga = new T.Group(); kepala.add(telinga);
for (const s of [-1, 1]) bola(0.15, M.kulit, telinga, s * 0.94, -0.08, -0.02, 0.5, 1, 0.7);

// ---------- mulut: digambar ulang mengikuti bentuk ucapan dan senyum ----------
const mulut = new T.Group(); kepala.add(mulut);
let kunciMulut = '';
const MY = -0.5;
function pita(atas, bawah, angkat) {
  // dibagi beberapa baris agar mengikuti lengkung wajah
  const pos = [], idx = [], N = 6;
  atas.forEach((a, i) => { const b = bawah[i];
    for (let j = 0; j <= N; ++j) { const x = a[0] + (b[0] - a[0]) * j / N, y = a[1] + (b[1] - a[1]) * j / N; pos.push(x, y, depan(x, y) + angkat); } });
  for (let i = 0; i < atas.length - 1; ++i) for (let j = 0; j < N; ++j) { const k = i * (N + 1) + j, n = k + N + 1; idx.push(k, k + 1, n, n, k + 1, n + 1); }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); return geo;
}
function gambarMulut(lebar, buka, senyum, bulatO) {
  const k = [lebar, buka, senyum, bulatO].map(n => Math.round(n * 80)).join();
  if (k === kunciMulut) return; kunciMulut = k;
  for (const c of [...mulut.children]) { c.geometry.dispose(); mulut.remove(c); }
  const w = 0.215 * lebar * (1 - 0.38 * bulatO), atas = [], bawah = [], gigi = [], lidah = [];
  for (let i = 0; i <= 24; ++i) {
    const u = i / 12 - 1, x = u * w, lengkung = senyum * 0.085 * (u * u - 0.45), isiu = Math.pow(Math.max(0, 1 - u * u), 0.75 - 0.3 * bulatO);
    const ya = MY + lengkung + buka * 0.045 * isiu, yb = MY + lengkung - buka * 0.17 * isiu;
    atas.push([x, ya]); bawah.push([x, yb]);
    gigi.push([x, ya - Math.min(0.048, (ya - yb) * 0.42)]); lidah.push([x * 0.82, yb + (ya - yb) * 0.32 * Math.max(0, 1 - u * u * 1.6)]);
  }
  if (buka > 0.04) {
    mesh(pita(atas, bawah, 0.012), M.mulut, mulut);
    mesh(pita(atas, gigi, 0.022), M.gigi, mulut);
    mesh(pita(lidah, bawah, 0.018), M.lidah, mulut);
  }
  const garis = (titik, tebal, cupid) => titik.map(([x, y], i) => { const u = i / 12 - 1; return [x, y + (cupid ? 0.012 * Math.exp(-((Math.abs(u) - 0.28) ** 2) * 18) : 0), depan(x, y) + 0.022]; });
  helai(garis(atas, 0, true), 0.006, 0.026, 0.006, M.bibir, mulut, 0.7);
  helai(garis(bawah, 0, false), 0.006, 0.036, 0.006, M.bibir, mulut, 0.7);
}

// ---------- badan ----------
function buatBadan() {
  mesh(new T.CylinderGeometry(0.27, 0.33, 0.75, 40), M.kulit, badan, 0, -1.08, -0.08);
  const profil = [[0.001, -1.34], [0.33, -1.36], [0.52, -1.45], [0.98, -1.62], [1.22, -1.9], [1.3, -2.4], [1.34, -3.4]].map(p => new T.Vector2(p[0], p[1]));
  const torso = mesh(new T.LatheGeometry(profil, 64), M.baju, badan, 0, 0, -0.1); torso.scale.z = 0.62; torso.material.side = T.DoubleSide;
  const kerah = mesh(new T.TorusGeometry(0.335, 0.045, 14, 60), M.baju, badan, 0, -1.375, -0.09); kerah.rotation.x = Math.PI / 2 + 0.12; kerah.scale.y = 0.92;
}
buatBadan();

// ---------- rambut dan hijab ----------
const gayaRambut = new T.Group(), belakang = new T.Group(), hiasan = new T.Group(); kepala.add(gayaRambut, belakang, hiasan);
const kosongkan = g => { for (const c of [...g.children]) { c.traverse(o => o.geometry && o.geometry.dispose()); g.remove(c); } };
function poni() {
  // poni menyamping dari belahan di kiri atas
  const d = (x, y, a = 0.07) => [x, y, depan(x, y) + a];
  helai([[-0.34, 0.99, 0.2], d(-0.1, 0.82, 0.13), d(0.34, 0.67, 0.1), d(0.72, 0.42, 0.07), [0.95, 0.05, 0.3]], 0.05, 0.2, 0.01, M.rambut, gayaRambut, 0.45);
  helai([[-0.34, 0.99, 0.2], d(-0.02, 0.9, 0.09), d(0.45, 0.76, 0.08), d(0.8, 0.52, 0.06), [1.0, 0.16, 0.16]], 0.04, 0.14, 0.008, M.rambut, gayaRambut, 0.5);
  helai([[-0.34, 0.99, 0.2], d(-0.56, 0.78, 0.09), d(-0.78, 0.44, 0.07), [-0.95, 0.06, 0.3], [-0.95, -0.25, 0.22]], 0.05, 0.14, 0.008, M.rambut, gayaRambut, 0.5);
}
const tutupRambut = berlubang(M.rambut, 1.065, '(p.z > 0.12 && p.y < 0.74 - 0.34 * p.x * p.x && abs(p.x) < 0.9) || p.y < -0.42');
const tutupHijab = berlubang(M.hijab, 1.085, '(p.z > 0.1 && pow(p.x / 0.82, 2.0) + pow((p.y + 0.14) / 0.86, 2.0) < 1.0) || p.y < -0.97');
function aturRambut(model) {
  kosongkan(gayaRambut); kosongkan(belakang);
  telinga.visible = model !== 'hijab';
  if (model === 'hijab') {
    mesh(kulitKepala(1.085), tutupHijab, gayaRambut);
    const tepian = [];
    for (let i = 0; i <= 48; ++i) {
      const a = i / 48 * Math.PI * 2, x = Math.sin(a) * 0.825, y = -0.14 + Math.cos(a) * 0.865;
      const sisa = 1 - (x / 1.075) ** 2 - (y / 1.1) ** 2;
      tepian.push([x, y, Math.max(Math.sqrt(Math.max(0, sisa)) * 1.0, depan(x * 0.9, y * 0.9) - 0.02) + 0.015]);
    }
    helai(tepian, 0.075, 0.075, 0.075, M.hijab, gayaRambut);
    const profil = [[0.5, -0.72], [0.7, -0.98], [0.86, -1.3], [1.14, -1.55], [1.34, -1.8], [1.46, -2.15], [1.5, -2.6], [1.52, -3.4]].map(p => new T.Vector2(p[0], p[1]));
    const kain = mesh(new T.LatheGeometry(profil, 72), M.hijab, gayaRambut, 0, 0, -0.1); kain.scale.z = 0.7;
    return;
  }
  mesh(kulitKepala(1.065), tutupRambut, gayaRambut);
  poni();
  if (model === 'panjang') {
    bola(1.05, M.rambut, belakang, 0, -0.18, -0.34, 1.02, 1.12, 0.66);
    for (const s of [-1, 1]) {
      helai([[s * 0.72, 0.65, 0.05], [s * 1.06, 0.0, 0.05], [s * 0.98, -0.8, 0.06], [s * 1.1, -1.55, 0.3], [s * 0.82, -2.15, 0.52]], 0.12, 0.27, 0.01, M.rambut, belakang, 0.7);
      helai([[s * 0.6, 0.4, -0.5], [s * 1.04, -0.5, -0.4], [s * 0.96, -1.3, -0.3], [s * 1.3, -2.1, -0.1], [s * 1.22, -2.55, 0.1]], 0.2, 0.36, 0.01, M.rambut, belakang, 0.7);
    }
    helai([[0, 0.3, -0.75], [0, -0.9, -0.75], [0, -2.3, -0.62]], 0.7, 0.9, 0.3, M.rambut, belakang, 0.35);
  } else if (model === 'bob') {
    bola(1.06, M.rambut, belakang, 0, -0.04, -0.3, 1.06, 0.98, 0.72);
    for (const s of [-1, 1]) {
      helai([[s * 0.72, 0.66, 0.02], [s * 1.1, 0.02, 0.02], [s * 1.08, -0.6, 0.08], [s * 0.76, -0.93, 0.34]], 0.15, 0.3, 0.02, M.rambut, belakang, 0.75);
      helai([[s * 0.5, 0.5, -0.5], [s * 1.02, -0.3, -0.35], [s * 0.9, -0.9, -0.15], [s * 0.45, -1.05, -0.1]], 0.2, 0.34, 0.03, M.rambut, belakang, 0.75);
    }
  } else if (model === 'kuncir') {
    bola(0.97, M.rambut, belakang, 0, 0.16, -0.24, 1, 0.9, 0.88);
    bola(0.16, M.baju, belakang, 0.62, 0.72, -0.55);
    helai([[0.66, 0.75, -0.6], [1.22, 0.62, -0.55], [1.38, -0.2, -0.35], [1.12, -1.0, -0.2], [1.36, -1.55, -0.1]], 0.14, 0.34, 0.005, M.rambut, belakang, 0.8);
    for (const s of [-1, 1]) helai([[s * 0.84, 0.45, 0.35], [s * 0.99, -0.05, 0.34], [s * 0.9, -0.55, 0.42]], 0.035, 0.04, 0.003, M.rambut, belakang);
  } else {
    bola(0.97, M.rambut, belakang, 0, 0.16, -0.24, 1, 0.9, 0.88);
    bola(0.45, M.rambut, belakang, 0, 1.12, -0.25, 1, 0.85, 1);
    const ikat = mesh(new T.TorusGeometry(0.34, 0.05, 12, 48), M.baju, belakang, 0, 0.93, -0.23); ikat.rotation.x = Math.PI / 2 - 0.2;
    for (const s of [-1, 1]) helai([[s * 0.84, 0.45, 0.35], [s * 0.99, -0.1, 0.34], [s * 0.88, -0.65, 0.44]], 0.035, 0.045, 0.003, M.rambut, belakang);
  }
}
function aturHiasan(o) {
  kosongkan(hiasan);
  if (o.kacamata) {
    for (const s of [-1, 1]) {
      mesh(new T.TorusGeometry(0.29, 0.018, 12, 64), M.bingkai, hiasan, s * 0.37, 0, depan(s * 0.37, 0) + 0.13);
      helai([[s * 0.66, 0.04, depan(0.66, 0.04) + 0.13], [s * 0.92, 0.07, 0.45], [s * 1.0, 0.02, -0.05]], 0.016, 0.016, 0.016, M.bingkai, hiasan);
    }
    helai([[-0.09, 0.05, depan(0, 0.05) + 0.13], [0, 0.09, depan(0, 0.09) + 0.12], [0.09, 0.05, depan(0, 0.05) + 0.13]], 0.016, 0.016, 0.016, M.bingkai, hiasan);
  }
  if (o.anting && o.model !== 'hijab') for (const s of [-1, 1]) {
    bola(0.035, M.emas, hiasan, s * 0.99, -0.2, 0.09);
    const c = mesh(new T.TorusGeometry(0.075, 0.015, 10, 36), M.emas, hiasan, s * 0.99, -0.31, 0.09); c.rotation.y = s * 0.3;
  }
  if (o.jepit) {
    const g = new T.Group(); g.position.set(o.model === 'hijab' ? -0.68 : -0.7, 0.66, o.model === 'hijab' ? 0.7 : 0.66); g.rotation.set(-0.5, -0.62, 0); hiasan.add(g);
    const kelopak = bahan('#ffd1e0', {roughness: 0.4});
    for (let i = 0; i < 5; ++i) { const a = i / 5 * 6.283; bola(0.075, kelopak, g, Math.cos(a) * 0.085, Math.sin(a) * 0.085, 0, 1, 1, 0.45); }
    bola(0.052, M.emas, g, 0, 0, 0.035);
  }
}

let opsi = Object.assign({}, AWAL);
function atur(baru) {
  opsi = Object.assign({}, AWAL, baru);
  M.kulit.color = warna(opsi.kulit); M.rambut.color = warna(opsi.rambut); M.bibir.color = warna(opsi.bibir);
  M.baju.color = warna(opsi.baju); M.hijab.color = warna(opsi.hijab);
  tutupRambut.color = M.rambut.color; tutupHijab.color = M.hijab.color;
  M.alis.color = warna(opsi.rambut).multiplyScalar(0.55);
  bahanIris.map?.dispose(); bahanIris.map = teksturIris(opsi.mata); bahanIris.needsUpdate = true;
  aturRambut(opsi.model); aturHiasan(opsi);
}

// ---------- ekspresi ----------
// senyum, lebar mulut, buka mulut, bulat, buka kelopak atas, kelopak bawah naik, tinggi alis, miring alis (+ = sedih), rona, mengedip sebelah
const E = (o = {}) => Object.assign({senyum: 0.55, lebar: 1, buka: 0, o: 0, kelopak: 0.72, pipi: 0, alisY: 0, miring: 0, rona: 0.28, kedip: 0, kepalaZ: 0, lirikX: 0, lirikY: 0}, o);
const EMOSI = {
  neutral: E(), happy: E({senyum: 1, lebar: 1.14, buka: 0.22, pipi: 0.35, alisY: 0.035, rona: 0.42}),
  laughing: E({senyum: 1.05, lebar: 1.2, buka: 0.75, pipi: 0.95, kelopak: 0.45, alisY: 0.06, rona: 0.45}),
  sad: E({senyum: -0.6, lebar: 0.85, kelopak: 0.52, miring: 0.3, alisY: 0.02, lirikY: -0.5}),
  crying: E({senyum: -0.8, lebar: 0.9, buka: 0.2, kelopak: 0.3, miring: 0.42, lirikY: -0.6}),
  angry: E({senyum: -0.45, lebar: 0.85, kelopak: 0.5, miring: -0.36, alisY: -0.05, rona: 0.4}),
  surprised: E({senyum: 0.1, lebar: 0.8, buka: 0.6, o: 1, kelopak: 1.0, alisY: 0.12}),
  shocked: E({senyum: -0.2, lebar: 0.8, buka: 0.75, o: 1, kelopak: 1.05, alisY: 0.14, miring: 0.12}),
  loving: E({senyum: 1, lebar: 1.05, kelopak: 0.5, pipi: 0.4, rona: 0.7, alisY: 0.03, kepalaZ: 0.09}),
  kissy: E({senyum: 0.3, lebar: 0.6, buka: 0.14, o: 1, kedip: 1, rona: 0.55, kepalaZ: -0.07}),
  winking: E({senyum: 1, lebar: 1.12, buka: 0.15, kedip: 1, pipi: 0.25, kepalaZ: -0.08}),
  confident: E({senyum: 0.9, lebar: 1.05, kelopak: 0.52, alisY: 0.02, miring: -0.07}),
  confused: E({senyum: -0.15, lebar: 0.75, o: 0.3, miring: 0.16, alisY: 0.04, kepalaZ: 0.14, lirikX: 0.5, lirikY: 0.4}),
  embarrassed: E({senyum: 0.35, lebar: 0.8, kelopak: 0.55, miring: 0.18, rona: 0.85, lirikX: -0.6, lirikY: -0.5}),
  thinking: E({senyum: 0.15, lebar: 0.78, alisY: 0.07, miring: 0.05, lirikX: 0.65, lirikY: 0.75, kepalaZ: -0.07}),
  sleepy: E({senyum: 0.3, kelopak: 0.14, kepalaZ: 0.1, lirikY: -0.3}),
};
Object.assign(EMOSI, {funny: EMOSI.laughing, delicious: EMOSI.happy, silly: EMOSI.winking, cool: EMOSI.confident, relaxed: EMOSI.neutral});

let emosi = 'neutral', emosiSampai = 0, mode = 'idle', level = 0, lihat = {x: 0, y: 0, sampai: 0};
const kini = E();
let kedipT = 1.5, kedip = 0, liriknanti = 2, lirik = {x: 0, y: 0}, bicaraFase = 0, waktu = 0, bingkai = 'dekat';
addEventListener('pointerdown', tunjuk); addEventListener('pointermove', tunjuk);
function tunjuk(e) {
  const r = wadah.getBoundingClientRect(); if (e.clientY > r.bottom || !r.width) return;
  lihat = {x: Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (r.width / 2))), y: Math.max(-1, Math.min(1, -(e.clientY - r.top - r.height * 0.42) / (r.height / 2))), sampai: performance.now() + 2500};
}
function ukur() {
  const w = wadah.clientWidth || 1, h = wadah.clientHeight || 1;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  const tinggi = bingkai === 'dekat' ? 3.5 : 4.9, lebar = bingkai === 'dekat' ? 2.75 : 3.3;
  const jarak = Math.max(tinggi, lebar / camera.aspect) / 2 / Math.tan(camera.fov * Math.PI / 360);
  const y = bingkai === 'dekat' ? -0.3 : -0.85;
  camera.position.set(0, y + 0.15, jarak); camera.lookAt(0, y, 0); camera.updateProjectionMatrix();
}
new ResizeObserver(ukur).observe(wadah);

const jam = new T.Clock();
function bingkaiBaru(dt) {
  waktu += dt;
  if (emosi !== 'neutral' && performance.now() > emosiSampai) emosi = 'neutral';
  let target = EMOSI[emosi];
  if (mode === 'thinking') target = EMOSI.thinking;
  else if (mode === 'sleep') target = E({kelopak: -0.12, senyum: 0.3, kepalaZ: 0.12});
  else if (mode === 'listening' && emosi === 'neutral') target = E({kelopak: 0.82, alisY: 0.05, senyum: 0.65, kepalaZ: 0.06});
  const k = 1 - Math.exp(-dt * 9);
  for (const n in kini) kini[n] += (target[n] - kini[n]) * k;
  // kedip dan lirikan acak supaya terlihat hidup
  if ((kedipT -= dt) < 0) { kedip = 0.16; kedipT = 1.8 + Math.random() * 3.5; }
  kedip = Math.max(0, kedip - dt);
  const tutup = kedip > 0 ? Math.sin((1 - kedip / 0.16) * Math.PI) : 0;
  if ((liriknanti -= dt) < 0) { liriknanti = 1.2 + Math.random() * 2.5; lirik = Math.random() < 0.55 ? {x: 0, y: 0} : {x: (Math.random() - 0.5) * 0.7, y: (Math.random() - 0.5) * 0.4}; }
  const tunjukAktif = performance.now() < lihat.sampai;
  const gx = tunjukAktif ? lihat.x : lirik.x + kini.lirikX, gy = tunjukAktif ? lihat.y : lirik.y + kini.lirikY;
  for (const m of mata) {
    const sebelah = m.s > 0 ? kini.kedip : 0;
    const buka = kini.kelopak * (1 - tutup) * (1 - sebelah) - 0.12 * Math.max(tutup, sebelah);
    m.atas.rotation.x += (-buka - m.atas.rotation.x) * Math.min(1, dt * 30);
    m.bawah.rotation.x = 0.82 - 0.5 * Math.max(kini.pipi, sebelah * 0.8) - (buka < 0.1 ? 0.75 : 0);
    m.iris.rotation.y += (gx * 0.27 - m.iris.rotation.y) * k; m.iris.rotation.x += (-gy * 0.2 - m.iris.rotation.x) * k;
  }
  for (const a of alis) { a.g.position.y = 0.4 + kini.alisY; a.g.rotation.z = -a.s * kini.miring; }
  bahanPipi.opacity = kini.rona;
  // gerak bibir mengikuti keras suara
  bicaraFase += dt * 13;
  const suara = mode === 'speaking' ? Math.min(1, level * 4.5) : 0;
  const buka = Math.max(kini.buka * (mode === 'speaking' ? 0.3 : 1), suara * (0.55 + 0.35 * Math.abs(Math.sin(bicaraFase))));
  gambarMulut(kini.lebar, buka, kini.senyum, Math.max(kini.o, suara * 0.45 * Math.max(0, Math.sin(bicaraFase * 0.43))));
  const napas = Math.sin(waktu * 1.7);
  badan.position.y = napas * 0.012;
  kepala.position.y = napas * 0.02;
  kepala.rotation.y += ((tunjukAktif ? lihat.x * 0.22 : Math.sin(waktu * 0.42) * 0.09 + gx * 0.05) - kepala.rotation.y) * k * 0.5;
  kepala.rotation.x += ((tunjukAktif ? -lihat.y * 0.12 : Math.sin(waktu * 0.61) * 0.035 - suara * 0.05) - kepala.rotation.x) * k * 0.5;
  kepala.rotation.z += (kini.kepalaZ + Math.sin(waktu * 0.33) * 0.02 - kepala.rotation.z) * k * 0.5;
}
let lalu = 0;
function putar(t) {
  requestAnimationFrame(putar);
  if (document.hidden || !wadah.clientWidth || t - lalu < 30) return; // cukup 30 gambar/detik agar hemat baterai
  lalu = t;
  bingkaiBaru(Math.min(0.1, jam.getDelta()));
  renderer.render(scene, camera);
}
atur(AWAL); ukur(); requestAnimationFrame(putar);

window.Avatar = {
  PILIHAN, AWAL, atur, daftarEmosi: Object.keys(EMOSI),
  emosi(n, lama = 6000) { if (EMOSI[n]) { emosi = n; emosiSampai = performance.now() + lama; } },
  keadaan(m, suara = 0) { mode = m; level += (suara - level) * 0.55; },
  lampu(nyala) { lampu.intensity = nyala ? 0.9 : 0; },
  bingkai(b) { bingkai = b; ukur(); },
};
})();
