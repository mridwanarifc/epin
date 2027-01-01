// Karakter asisten 3D (orisinal) bergaya film animasi, dibuat dengan three.js tanpa berkas model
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
catch (e) { wadah.textContent = 'HP ini tidak mendukung tampilan 3D'; window.Avatar = {PILIHAN, AWAL, atur() {}, emosi() {}, keadaan() {}, lampu() {}, bingkai() {}, sapa() {}}; return; }
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
renderer.outputEncoding = T.sRGBEncoding;
wadah.appendChild(renderer.domElement);
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(20, 1, 0.1, 80);
scene.add(new T.HemisphereLight(0xfff2ea, 0x8d7690, 0.6));
const utama = new T.DirectionalLight(0xffeede, 0.6); utama.position.set(2.0, 2.2, 3.6); scene.add(utama);
const isi = new T.DirectionalLight(0xe4e6ff, 0.2); isi.position.set(-3, 0.2, 2.6); scene.add(isi);
const tepi = new T.DirectionalLight(0xcdb8ff, 0.5); tepi.position.set(-1.8, 1.8, -3); scene.add(tepi);
const tepi2 = new T.DirectionalLight(0xffb0c4, 0.3); tepi2.position.set(2.6, 0.6, -2.2); scene.add(tepi2);
const lampu = new T.PointLight(0xffd27a, 0, 9); lampu.position.set(2, 1.2, 1.5); scene.add(lampu);

const warna = h => new T.Color(h).convertSRGBToLinear();
const bahan = (h, o = {}) => new T.MeshStandardMaterial(Object.assign({color: warna(h), roughness: 0.62, metalness: 0}, o));
// GLSL tambahan: cahaya tepi dan rona hangat seperti cahaya yang menembus kulit
const KILAU = {
  kulit: 'gl_FragColor.rgb += diffuseColor.rgb * vec3(0.30, 0.085, 0.055) * rim + diffuseColor.rgb * vec3(0.04, 0.006, 0.0);',
  kain: 'gl_FragColor.rgb += (diffuseColor.rgb * 0.45 + vec3(0.03, 0.022, 0.05)) * rim;',
};
const kilau = (m, jenis) => {
  m.userData.kilau = jenis;
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <tonemapping_fragment>',
      'float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6);\n' + KILAU[jenis] + '\n#include <tonemapping_fragment>');
  };
  m.customProgramCacheKey = () => jenis;
  return m;
};

// acak dengan benih tetap supaya rambut dan alis selalu sama bentuknya
let benih = 1;
const acak = () => { benih = (benih * 16807) % 2147483647; return (benih - 1) / 2147483646; };
const acak2 = () => acak() * 2 - 1;

// tekstur rajutan halus untuk kain
const rajut = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) for (let x = 0; x < 128; x += 4) {
    const v = 95 + ((x / 4 + y / 4) % 2) * 60 + Math.floor(acak() * 40);
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + 1, y, 2, 4);
  }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(26, 18); return t;
})();

const M = {
  kulit: bahan('#f6c3a0', {roughness: 0.58}), wajah: bahan('#f6c3a0', {roughness: 0.58, vertexColors: true}),
  bibir: bahan('#d9606e', {roughness: 0.34, vertexColors: true, side: T.DoubleSide}),
  baju: bahan('#7c5cff', {roughness: 0.92, bumpMap: rajut, bumpScale: 0.012, side: T.DoubleSide}),
  hijab: bahan('#e8a0b4', {roughness: 0.86, side: T.DoubleSide, bumpMap: rajut, bumpScale: 0.004}),
  dasarRambut: bahan('#3c2116', {roughness: 0.7, side: T.DoubleSide}),
  gelap: bahan('#241210', {roughness: 0.55, side: T.DoubleSide}), mulut: bahan('#52181f', {side: T.DoubleSide}),
  gigi: bahan('#fbf6f0', {side: T.DoubleSide, roughness: 0.28, emissive: warna('#554e4a')}), lidah: bahan('#c9606a', {side: T.DoubleSide}),
  alis: new T.MeshBasicMaterial({color: warna('#3b2116'), side: T.DoubleSide}),
  alisDasar: new T.MeshBasicMaterial({color: warna('#4a2a1e'), side: T.DoubleSide, transparent: true, opacity: 0.45, depthWrite: false}),
  lipatan: new T.MeshBasicMaterial({color: warna('#a5604a'), side: T.DoubleSide, transparent: true, opacity: 0.5, depthWrite: false}),
  putih: bahan('#f4f1f6', {roughness: 0.7}), emas: bahan('#f0c56a', {metalness: 0.55, roughness: 0.28}), bingkai: bahan('#3a2b3f', {roughness: 0.3}),
};
kilau(M.kulit, 'kulit'); kilau(M.wajah, 'kulit'); kilau(M.baju, 'kain'); kilau(M.hijab, 'kain');

const mesh = (geo, mat, induk, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); induk.add(m); return m; };
const bola = (r, mat, induk, x, y, z, sx = 1, sy = 1, sz = 1) => {
  const m = mesh(new T.SphereGeometry(r, 36, 28), mat, induk, x, y, z); m.scale.set(sx, sy, sz); return m;
};
// Tabung yang meruncing: jari, lengan, tali, dan bingkai
function helai(titik, r0, r1, r2, mat, induk, gepeng = 1) {
  const curve = new T.CatmullRomCurve3(titik.map(p => new T.Vector3(...p)));
  const seg = 24, sisi = 10, geo = new T.TubeGeometry(curve, seg, 1, sisi, false), pos = geo.attributes.position, c = new T.Vector3(), v = new T.Vector3();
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
  return mesh(geo, mat, induk);
}

// ---------- bentuk kepala ----------
const halus = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const gunung = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - (((y - cy) / sy) ** 2));
const LEBAR = 0.9;
const tembam = y => 1 + 0.06 * Math.exp(-((y + 0.3) ** 2) * 9);
const lebarDi = uy => { const b = halus(0.1, -1, uy); return LEBAR * (1 - 0.215 * b * b) * tembam(uy); };
// pipi, dagu, rongga mata, dan hidung dipahat langsung pada permukaan wajah
function pahat(x, y) {
  const a = Math.abs(x);
  return 0.05 * gunung(a, y, 0.47, -0.36, 0.25, 0.22) + 0.05 * gunung(x, y, 0, -0.86, 0.2, 0.13)
    - 0.04 * gunung(a, y, 0.4, -0.02, 0.25, 0.18) + 0.022 * gunung(a, y, 0.38, 0.29, 0.3, 0.1)
    + 0.062 * gunung(x, y, 0, -0.17, 0.062, 0.16) + 0.16 * gunung(x, y, 0, -0.305, 0.082, 0.07)
    + 0.055 * gunung(a, y, 0.088, -0.33, 0.05, 0.044) - 0.02 * gunung(x, y, 0, -0.425, 0.11, 0.04)
    + 0.022 * gunung(x, y, 0, -0.62, 0.26, 0.13);
}
function depan(x, y) {
  const uy = y / (y < 0 ? 1 : 1.04), b = halus(0.1, -1, uy), ux = x / lebarDi(uy), sisa = 1 - ux * ux - uy * uy;
  if (sisa <= 0) return 0.05;
  return Math.sqrt(sisa) * (0.91 - 0.05 * b) + pahat(x, y);
}
function bentuk(v) {
  const b = halus(0.1, -1, v.y), uy = v.y;
  v.x *= lebarDi(uy);
  v.z *= v.z > 0 ? 0.91 - 0.05 * b : 0.98;
  v.y *= v.y < 0 ? 1 : 1.04;
  return v;
}
function bolaKepala(l, t, pusat) {
  const geo = new T.SphereGeometry(1, l, t); geo.rotateY(-Math.PI / 2); // sambungan di belakang
  if (pusat) { // titik dirapatkan di bagian wajah
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; ++i) {
      const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(x, z), a2 = a - pusat * Math.sin(a);
      p.setX(i, Math.sin(a2) * r); p.setZ(i, Math.cos(a2) * r);
    }
  }
  return geo;
}
function kulitKepala(skala) {
  const geo = bolaKepala(112, 96, 0), p = geo.attributes.position, v = new T.Vector3();
  for (let i = 0; i < p.count; ++i) { bentuk(v.fromBufferAttribute(p, i)).multiplyScalar(skala); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals();
  return geo;
}
function geoWajah() {
  const geo = bolaKepala(144, 128, 0.45), p = geo.attributes.position, v = new T.Vector3(), rona = new Float32Array(p.count * 3);
  const campur = (c, w, r, g, b) => { c[0] += (r - c[0]) * w; c[1] += (g - c[1]) * w; c[2] += (b - c[2]) * w; };
  for (let i = 0; i < p.count; ++i) {
    bentuk(v.fromBufferAttribute(p, i));
    const c = [1, 1, 1];
    if (v.z > 0) {
      v.z += pahat(v.x, v.y) * halus(0, 0.25, v.z);
      const a = Math.abs(v.x), y = v.y;
      campur(c, 0.75 * gunung(a, y, 0.52, -0.33, 0.2, 0.14), 1, 0.72, 0.7);
      campur(c, 0.6 * gunung(v.x, y, 0, -0.31, 0.1, 0.085), 1, 0.74, 0.7);
      campur(c, 0.55 * gunung(a, y, 0.055, -0.374, 0.022, 0.01), 0.42, 0.22, 0.2);
      campur(c, 0.45 * gunung(a, y, 0.1, -0.2, 0.04, 0.13), 0.9, 0.76, 0.72);
      campur(c, 0.5 * gunung(a, y, 0.4, 0.1, 0.24, 0.1), 0.9, 0.73, 0.72);
      campur(c, 0.6 * gunung(v.x, y, 0, -0.755, 0.13, 0.035), 0.86, 0.68, 0.66);
    }
    campur(c, halus(0.62, 1.0, v.y) * 0.5, 0.8, 0.66, 0.64); // bayangan rambut di dahi
    rona.set(c, i * 3);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.setAttribute('color', new T.BufferAttribute(rona, 3));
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
const kepala = new T.Group(); semua.add(kepala);
mesh(geoWajah(), M.wajah, kepala);

// Geometri pita yang menempel pada wajah: baris[i] = titik [x, y, angkat] dari satu tepi ke tepi lain
function jala(baris, rona) {
  const pos = [], idx = [], col = [], n = baris[0].length;
  baris.forEach((k, i) => k.forEach(([x, y, a], j) => {
    pos.push(x, y, depan(x, y) + a);
    if (rona) { const c = rona(i, j); col.push(c, c, c); }
  }));
  for (let i = 0; i < baris.length - 1; ++i) for (let j = 0; j < n - 1; ++j) { const k = i * n + j; idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  if (rona) geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals(); return geo;
}
const antara = (atas, bawah, n, angkat, gembung = 0) => atas.map((a, i) => {
  const b = bawah[i], k = [];
  for (let j = 0; j <= n; ++j) { const t = j / n; k.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, angkat + gembung * Math.sin(t * Math.PI) * Math.max(0, 1 - ((i / (atas.length - 1)) * 2 - 1) ** 2)]); }
  return k;
});
const kosongkan = g => { for (const c of [...g.children]) { c.traverse(o => o.geometry && o.geometry.dispose()); g.remove(c); } };

// ---------- mata: bentuk almond dengan iris yang digambar shader ----------
const bahanMata = () => new T.ShaderMaterial({
  side: T.DoubleSide,
  uniforms: {pusat: {value: new T.Vector2()}, jari: {value: 0.176}, iris: {value: new T.Color()}},
  vertexShader: 'attribute vec2 uvMata; varying vec2 vP; varying vec2 vU; void main(){ vP = position.xy; vU = uvMata; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform vec2 pusat; uniform float jari; uniform vec3 iris; varying vec2 vP; varying vec2 vU;
    void main(){
      vec3 putih = mix(vec3(0.86,0.83,0.84), vec3(0.72,0.50,0.48), smoothstep(0.62,1.0,abs(vU.x)));
      vec2 q = (vP - pusat) / jari; float d = length(q), sudut = atan(q.y, q.x);
      float serat = 0.5 + 0.25*sin(sudut*37.0) + 0.25*sin(sudut*71.0 + d*9.0);
      vec3 w = iris * mix(0.55, 2.3, smoothstep(0.45,-0.85,q.y)) * (0.78 + 0.44*serat);
      w += vec3(0.11,0.045,0.008) * smoothstep(0.75,0.45,d) * step(0.45,d);
      w = mix(w, iris*0.12, smoothstep(0.78,0.99,d));
      w = mix(vec3(0.004,0.002,0.003), w, smoothstep(0.43,0.50,d));
      vec3 c = mix(w, putih, smoothstep(0.96,1.04,d));
      c *= 1.0 - 0.55*smoothstep(0.55,1.02,vU.y);
      c *= 1.0 - 0.18*smoothstep(0.25,0.0,vU.y);
      float binar = 1.0 - smoothstep(0.19,0.23, length(q - vec2(-0.36,0.34)));
      float kecil = 1.0 - smoothstep(0.075,0.11, length(q - vec2(0.36,-0.30)));
      c = mix(c, vec3(1.0), clamp(binar + kecil*0.85, 0.0, 1.0));
      gl_FragColor = vec4(c,1.0);
      #include <encodings_fragment>
    }`,
});
const EX = 0.4, EY = -0.02, EA = 0.272;
const mata = [-1, 1].map(s => { const g = new T.Group(); kepala.add(g); return {s, g, bahan: bahanMata(), kunci: ''}; });
function gambarMata(m, buka, naikBawah, senang) {
  const kunci = [buka, naikBawah, senang ? 1 : 0].map(n => Math.round(n * 60)).join();
  if (kunci === m.kunci) return; m.kunci = kunci;
  for (const c of [...m.g.children]) { c.geometry.dispose(); m.g.remove(c); }
  const s = m.s, N = 32, b = Math.max(0, Math.min(1.3, buka)), tutup = 1 - Math.min(1, b * 1.6);
  const atas = [], bawah = [];
  for (let i = 0; i <= N; ++i) {
    const u = i / N * 2 - 1, x = s * EX + u * EA, miring = 0.022 * u * s, lengkung = Math.max(0, 1 - u * u);
    const tengah = EY + miring + tutup * (senang ? 0.05 : -0.055) * lengkung;
    atas.push([x, tengah + 0.205 * b * Math.pow(lengkung, 0.6) + 0.004 * lengkung]);
    bawah.push([x, tengah - 0.142 * b * (1 - naikBawah) * Math.pow(lengkung, 0.78)]);
  }
  if (b > 0.03) {
    const baris = antara(bawah, atas, 10, 0.007, 0.022), geo = jala(baris), uv = [];
    baris.forEach((k, i) => k.forEach((_, j) => uv.push(i / N * 2 - 1, j / 10)));
    geo.setAttribute('uvMata', new T.Float32BufferAttribute(uv, 2));
    m.g.add(new T.Mesh(geo, m.bahan));
  }
  const luar = i => s > 0 ? i / N : 1 - i / N; // 0 = sudut dalam, 1 = sudut luar
  const pita = (tepi, dy0, dy1, angkat, mat) => mesh(jala(tepi.map(([x, y], i) => { const t = luar(i); return [[x, y + dy0(t), angkat], [x, y + dy1(t), angkat]]; })), mat, m.g);
  pita(atas, t => -0.006, t => 0.008 + 0.03 * Math.pow(t, 1.4) * Math.sin(Math.min(1, t * 1.06) * Math.PI * 0.94), 0.034, M.gelap);
  pita(bawah, t => -0.007 * halus(0.3, 0.9, t), t => 0.003, 0.02, M.lipatan);
  const lipat = atas.map(([x, y], i) => { const u = i / N * 2 - 1; return [x, y + (0.036 + 0.012 * b) * (1 - 0.6 * Math.abs(u) ** 3)]; });
  pita(lipat.slice(3, N - 1), () => -0.004, () => 0.005, 0.012, M.lipatan);
  // bulu mata lentik, makin panjang ke arah luar
  const pos = [];
  for (let k = 0; k < 17; ++k) {
    const t = 0.16 + k / 16 * 0.86, i = s > 0 ? t * N : (1 - t) * N, i0 = Math.max(0, Math.min(N - 1, Math.floor(i))), f = i - i0;
    const x = atas[i0][0] + (atas[i0 + 1][0] - atas[i0][0]) * f, y = atas[i0][1] + (atas[i0 + 1][1] - atas[i0][1]) * f;
    const pj = (0.028 + 0.058 * t * t) * (1 + 0.18 * Math.sin(k * 7.3)), dx = s * (t - 0.36) * 1.15, turun = tutup > 0.6 ? -0.55 : 1;
    const ax = x + dx * pj * 0.55, ay = y + pj * 0.55 * turun, bx = x + dx * pj * 1.15, by = y + pj * 0.95 * turun;
    const z = depan(x, y) + 0.038, l = 0.0075;
    pos.push(x - l, y, z, x + l, y, z, ax, ay, z + pj * 0.55, ax - l * 0.5, ay, z + pj * 0.55, x - l, y, z, ax, ay, z + pj * 0.55,
      ax - l * 0.5, ay, z + pj * 0.55, ax + l * 0.3, ay, z + pj * 0.55, bx, by, z + pj * 0.6);
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
  mesh(geo, M.gelap, m.g);
}

// ---------- alis (helai demi helai), bintik, rona, telinga ----------
const AY = 0.34;
const alis = [-1, 1].map(s => {
  const g = new T.Group(); g.position.set(s * 0.41, AY, 0); kepala.add(g);
  const garis = t => [s * (0.17 + 0.5 * t), AY + 0.058 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.82) - 0.01];
  const tebal = t => 0.034 * (1 - 0.72 * t * t);
  const lokal = (x, y, a) => [x - s * 0.41, y - AY, depan(x, y) + a];
  benih = 77;
  const pos = [];
  for (let k = 0; k < 190; ++k) {
    const t = k / 190, [x, y] = garis(t), yy = y + acak2() * tebal(t), pj = 0.052 + acak() * 0.03;
    const naik = 1.1 - 1.5 * halus(0, 0.7, t), x2 = x + s * pj * Math.cos(naik * 0.8), y2 = yy + pj * Math.sin(naik * 0.8) * 0.8;
    pos.push(...lokal(x, yy - 0.004, 0.02), ...lokal(x, yy + 0.004, 0.02), ...lokal(x2, y2, 0.026));
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  mesh(geo, M.alis, g);
  const baris = [];
  for (let i = 0; i <= 20; ++i) { const t = i / 20, [x, y] = garis(t), h = tebal(t) * 0.62 * Math.min(1, 0.35 + Math.sin(t * Math.PI) * 1.4); baris.push([[x, y - h, 0.016], [x, y, 0.018], [x, y + h, 0.016]]); }
  const dasar = jala(baris); dasar.translate(-s * 0.41, -AY, 0); mesh(dasar, M.alisDasar, g);
  return {s, g};
});
const bulat = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c);
})();
const bahanPipi = new T.MeshBasicMaterial({color: warna('#ff5a68'), map: bulat, transparent: true, opacity: 0.2, depthWrite: false});
for (const s of [-1, 1]) {
  const geo = new T.PlaneGeometry(0.42, 0.28, 20, 14), p = geo.attributes.position;
  for (let i = 0; i < p.count; ++i) { const x = p.getX(i) + s * 0.52, y = p.getY(i) - 0.33; p.setXYZ(i, x, y, depan(x, y) + 0.006); }
  mesh(geo, bahanPipi, kepala);
}
const bahanBintik = new T.MeshBasicMaterial({color: warna('#8a4326'), transparent: true, opacity: 0.16, depthWrite: false});
benih = 11;
for (let i = 0; i < 30; ++i) {
  const x = acak2() * 0.55, y = -0.25 - acak() * 0.1 + Math.abs(x) * 0.04;
  if (Math.abs(x) < 0.3 && Math.abs(x) > 0.12) continue;
  mesh(new T.CircleGeometry(0.0055 + acak() * 0.004, 8), bahanBintik, kepala, x, y, depan(x, y) + 0.007);
}
// kilau lembut di batang dan ujung hidung serta pipi
const bahanCahaya = new T.MeshBasicMaterial({color: warna('#fff1e6'), map: bulat, transparent: true, opacity: 0.22, depthWrite: false});
for (const [x, y, lx, ly] of [[-0.012, -0.275, 0.1, 0.08], [0, -0.13, 0.055, 0.22], [-0.55, -0.22, 0.24, 0.13], [0.55, -0.22, 0.24, 0.13]]) {
  const geo = new T.PlaneGeometry(lx, ly, 8, 8), p = geo.attributes.position;
  for (let i = 0; i < p.count; ++i) { const px = p.getX(i) + x, py = p.getY(i) + y; p.setXYZ(i, px, py, depan(px, py) + 0.009); }
  mesh(geo, bahanCahaya, kepala);
}
const telinga = new T.Group(); kepala.add(telinga);
for (const s of [-1, 1]) {
  const g = new T.Group(); g.position.set(s * 0.93, -0.12, 0.08); g.rotation.set(0, s * 0.35, -s * 0.1); telinga.add(g);
  bola(0.17, M.kulit, g, 0, 0, 0, 0.55, 1.05, 0.5);
  const lipat = mesh(new T.TorusGeometry(0.105, 0.032, 12, 32, Math.PI * 1.55), M.kulit, g, s * 0.02, 0.012, 0.072);
  lipat.rotation.z = s > 0 ? -2.3 : 0.9; lipat.scale.set(0.62, 1.1, 0.7);
}

// ---------- mulut: digambar ulang mengikuti bentuk ucapan dan senyum ----------
const mulut = new T.Group(); kepala.add(mulut);
let kunciMulut = '';
const MY = -0.57;
function gambarMulut(lebar, buka, senyum, bulatO) {
  const k = [lebar, buka, senyum, bulatO].map(n => Math.round(n * 80)).join();
  if (k === kunciMulut) return; kunciMulut = k;
  for (const c of [...mulut.children]) { c.geometry.dispose(); mulut.remove(c); }
  const N = 36, w = 0.245 * lebar * (1 - 0.38 * bulatO), atas = [], bawah = [], luarAtas = [], luarBawah = [], gigi = [], lidah = [];
  for (let i = 0; i <= N; ++i) {
    const u = i / N * 2 - 1, x = u * w, lengkung = senyum * 0.082 * (u * u - 0.42), l = Math.max(0, 1 - u * u), isiu = Math.pow(l, 0.75 - 0.3 * bulatO);
    const ya = MY + lengkung + buka * 0.042 * isiu, yb = MY + lengkung - buka * 0.17 * isiu;
    const busur = 1 - 0.26 * Math.exp(-((u / 0.17) ** 2)) + 0.14 * Math.exp(-(((Math.abs(u) - 0.3) / 0.2) ** 2));
    atas.push([x, ya]); bawah.push([x, yb]);
    luarAtas.push([x * 1.015, ya + 0.052 * Math.pow(l, 0.85) * busur * (1 + 0.2 * bulatO)]);
    luarBawah.push([x * 0.985, yb - 0.07 * Math.pow(l, 0.7) * (1 + 0.2 * bulatO)]);
    gigi.push([x, ya - Math.min(0.055, (ya - yb) * 0.45)]); lidah.push([x * 0.82, yb + (ya - yb) * 0.34 * Math.max(0, 1 - u * u * 1.6)]);
  }
  if (buka > 0.04) {
    mesh(jala(antara(atas, bawah, 8, 0.008)), M.mulut, mulut);
    mesh(jala(antara(atas, gigi, 4, 0.016)), M.gigi, mulut);
    mesh(jala(antara(lidah, bawah, 4, 0.013)), M.lidah, mulut);
  }
  mesh(jala(antara(luarAtas, atas, 8, 0.012, 0.03), (i, j) => 0.78 + 0.16 * Math.sin(j / 8 * Math.PI)), M.bibir, mulut);
  mesh(jala(antara(bawah, luarBawah, 8, 0.012, 0.042), (i, j) => 0.86 + 0.24 * Math.exp(-(((j / 8 - 0.45) / 0.3) ** 2))), M.bibir, mulut);
  if (buka <= 0.04) mesh(jala(atas.map(([x, y]) => [[x, y - 0.004, 0.02], [x, y + 0.004, 0.02]])), M.lipatan, mulut);
  for (const i of [0, N]) mesh(new T.CircleGeometry(0.0055, 10), M.lipatan, mulut, atas[i][0], atas[i][1], depan(atas[i][0], atas[i][1]) + 0.022);
}

// ---------- badan ----------
const bahanLeher = kilau(bahan('#f6c3a0', {roughness: 0.58, vertexColors: true}), 'kulit');
const hiasanBaju = new T.Group(), lengan = new T.Group(); badan.add(hiasanBaju, lengan); // tali, pin, dan lengan disembunyikan saat berhijab
function buatBadan() {
  const profilLeher = [[0.4, -1.62], [0.33, -1.38], [0.295, -1.15], [0.29, -0.95], [0.31, -0.72], [0.34, -0.55]].map(p => new T.Vector2(...p));
  const geoLeher = new T.LatheGeometry(new T.SplineCurve(profilLeher).getPoints(32), 48), p = geoLeher.attributes.position, w = new Float32Array(p.count * 3);
  // leher lebih gelap di bawah dagu agar ada bayangan
  for (let i = 0; i < p.count; ++i) { const t = halus(-1.22, -0.9, p.getY(i)); w.set([1 - 0.2 * t, 1 - 0.34 * t, 1 - 0.34 * t], i * 3); }
  geoLeher.setAttribute('color', new T.BufferAttribute(w, 3));
  mesh(geoLeher, bahanLeher, badan, 0, 0, -0.08);
  const profil = new T.SplineCurve([[0.3, -1.42], [0.44, -1.45], [0.66, -1.55], [0.94, -1.7], [1.13, -1.98], [1.17, -2.45], [1.14, -3.1], [1.12, -4], [1.18, -5], [1.22, -6.6]].map(p => new T.Vector2(...p))).getPoints(64);
  const torso = mesh(new T.LatheGeometry(profil, 72), M.baju, badan, 0, 0, -0.1); torso.scale.z = 0.6;
  for (const s of [-1, 1]) {
    helai([[s * 0.7, -1.66, -0.12], [s * 1.12, -2.05, -0.02], [s * 1.28, -2.9, 0.06], [s * 1.33, -4.4, 0.16], [s * 1.34, -6.4, 0.2]], 0.2, 0.3, 0.25, M.baju, lengan);
  }
  const kerah = mesh(new T.TorusGeometry(0.375, 0.105, 24, 72), M.baju, badan, 0, -1.47, -0.07); kerah.rotation.x = Math.PI / 2 + 0.22; kerah.scale.y = 0.9;
  helai([[-0.34, -1.45, 0.12], [-0.72, -1.52, -0.25], [-0.5, -1.55, -0.62], [0, -1.6, -0.72], [0.5, -1.55, -0.62], [0.72, -1.52, -0.25], [0.34, -1.45, 0.12]], 0.07, 0.24, 0.07, M.baju, lengan);
  for (const s of [-1, 1]) {
    helai([[s * 0.17, -1.55, 0.33], [s * 0.25, -1.84, 0.56], [s * 0.24, -2.2, 0.63], [s * 0.27, -2.62, 0.62]], 0.027, 0.027, 0.027, M.putih, hiasanBaju);
    helai([[s * 0.27, -2.6, 0.62], [s * 0.272, -2.72, 0.62]], 0.033, 0.035, 0.024, M.emas, hiasanBaju);
    const mata = mesh(new T.TorusGeometry(0.04, 0.012, 8, 24), M.emas, hiasanBaju, s * 0.17, -1.55, 0.33); mata.rotation.x = -0.5;
  }
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#fff4d6'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
  g.fillStyle = '#5b3fd0'; g.font = '800 92px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('e', 64, 60);
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
  const pin = mesh(new T.CircleGeometry(0.135, 36), new T.MeshBasicMaterial({map: t}), hiasanBaju, 0.6, -2.3, 0.53); pin.rotation.set(-0.08, 0.55, -0.1);
}
buatBadan();

// Tangan hanya muncul saat menyapa (mis. ketika namanya dipanggil)
const tangan = new T.Group(); tangan.visible = false; semua.add(tangan);
(function () {
  helai([[0.3, -2.3, -0.3], [0.16, -0.85, -0.05], [0, -0.14, 0]], 0.27, 0.2, 0.135, M.baju, tangan);
  const manset = mesh(new T.TorusGeometry(0.122, 0.042, 14, 40), M.baju, tangan, 0, -0.13, 0); manset.rotation.x = Math.PI / 2;
  helai([[0, -0.14, 0], [0, 0.02, 0], [0, 0.14, 0]], 0.1, 0.12, 0.15, M.kulit, tangan, 0.6);
  bola(0.162, M.kulit, tangan, 0, 0.13, 0, 0.98, 1.05, 0.45);
  [[-0.112, 0.45, 0.043], [-0.038, 0.53, 0.046], [0.04, 0.52, 0.045], [0.112, 0.43, 0.039]].forEach(([x, y, r]) => {
    helai([[x * 0.85, 0.18, 0], [x, 0.32, 0.005], [x * 1.2, y, 0.012]], r * 1.1, r, r * 0.86, M.kulit, tangan);
    bola(r * 0.86, M.kulit, tangan, x * 1.2, y, 0.012);
  });
  helai([[-0.09, 0.03, 0], [-0.2, 0.13, 0.03], [-0.25, 0.29, 0.045]], 0.066, 0.052, 0.042, M.kulit, tangan);
  bola(0.042, M.kulit, tangan, -0.25, 0.29, 0.045);
})();
let sapaMulai = 0, sapaSampai = 0;
function gerakTangan() {
  const now = performance.now();
  const naik = halus(0, 350, now - sapaMulai) * (1 - halus(sapaSampai - 400, sapaSampai, now));
  tangan.visible = now < sapaSampai;
  tangan.position.set(0.93, -3.3 + 1.72 * naik, 0.95);
  tangan.rotation.z = -0.12 + Math.sin((now - sapaMulai) / 105) * 0.24 * naik;
}

// ---------- rambut per helai ----------
const bahanUntai = new T.ShaderMaterial({
  side: T.DoubleSide,
  uniforms: {dasar: {value: new T.Color()}},
  vertexShader: `attribute vec3 arah; attribute vec3 luar; attribute vec2 info; varying vec3 vT, vN, vV; varying vec2 vI; varying float vY;
    void main(){ vec4 w = modelMatrix * vec4(position,1.0); vT = mat3(modelMatrix)*arah; vN = mat3(modelMatrix)*luar; vV = cameraPosition - w.xyz; vI = info; vY = position.y;
      gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform vec3 dasar; varying vec3 vT, vN, vV; varying vec2 vI; varying float vY;
    float kilap(vec3 T, vec3 N, vec3 H, float geser, float pangkat){ float a = dot(normalize(T + N*geser), H); return pow(max(0.0, 1.0 - a*a), pangkat); }
    void main(){
      vec3 T = normalize(vT), N = normalize(vN), V = normalize(vV), L = normalize(vec3(0.35,0.6,0.72));
      vec3 H = normalize(L + V);
      float sebar = 0.28 + 0.72*clamp(dot(N,L)*0.6 + 0.5, 0.0, 1.0);
      float acak = vI.x;
      vec3 c = dasar * (0.55 + 0.85*acak) * sebar;
      c += (dasar*0.9 + vec3(0.012,0.008,0.006)) * kilap(T,N,H,-0.08 + (acak-0.5)*0.22, 70.0) * sebar * 0.75;
      c += dasar * kilap(T,N,H, 0.22 + (acak-0.5)*0.2, 14.0) * 0.45 * sebar;
      float rim = pow(1.0 - abs(dot(N,V)), 3.0);
      c += (dasar + vec3(0.03,0.018,0.04)) * rim * 0.5;
      c *= 0.72 + 0.28*smoothstep(0.0,0.3,vI.y);
      gl_FragColor = vec4(c,1.0);
      #include <encodings_fragment>
    }`,
});
// Kumpulan helai digabung jadi satu mesh agar ringan
function Rambut() {
  const pos = [], arah = [], luar = [], info = [], idx = [];
  const t = new T.Vector3(), n = new T.Vector3(), sisi = new T.Vector3();
  return {
    helai(titik, lebar) {
      const awal = pos.length / 3, r = acak(), J = titik.length - 1;
      titik.forEach((p, i) => {
        t.subVectors(titik[Math.min(J, i + 1)], titik[Math.max(0, i - 1)]).normalize();
        n.set(p.x, p.y > -0.2 ? p.y - 0.05 : 0, p.z + 0.2).normalize();
        sisi.crossVectors(t, n).normalize().multiplyScalar(lebar * (1 - 0.85 * Math.pow(i / J, 2.2)) / 2);
        for (const s of [-1, 1]) { pos.push(p.x + sisi.x * s, p.y + sisi.y * s, p.z + sisi.z * s); arah.push(t.x, t.y, t.z); luar.push(n.x, n.y, n.z); info.push(r, i / J); }
        if (i < J) { const k = awal + i * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
      });
    },
    // seikat helai mengikuti satu jalur: sebar = jarak antarhelai di pangkal, tengah, ujung
    ikal(jalur, jumlah, sebar, gelombang = 0, lebar = 0.012, gepeng = 0.55) {
      jumlah = Math.round(jumlah * 0.62); lebar *= 2.5;
      const kurva = new T.CatmullRomCurve3(jalur.map(p => new T.Vector3(...p)));
      for (let k = 0; k < jumlah; ++k) {
        const a = acak() * 6.283, d = Math.sqrt(acak()), ox = Math.cos(a) * d, oz = Math.sin(a) * d, oy = acak2() * 0.3;
        const fase = gelombang ? Math.floor(acak() * 3) * 0.7 + acak() * 0.5 : 0, ujung = 0.86 + acak() * 0.14;
        const titik = [];
        for (let i = 0; i <= 13; ++i) {
          const u = i / 13 * ujung, p = kurva.getPointAt(u), r = u < 0.5 ? sebar[0] + (sebar[1] - sebar[0]) * u * 2 : sebar[1] + (sebar[2] - sebar[1]) * (u - 0.5) * 2;
          const w = gelombang * Math.sin(u * 17 + fase) * halus(0.15, 0.55, u);
          titik.push(new T.Vector3(p.x + ox * r + w, p.y + oy * r, p.z + oz * r * gepeng + w * 0.5 * Math.cos(fase)));
        }
        this.helai(titik, lebar * (0.7 + acak() * 0.7));
      }
    },
    // helai yang menempel di batok kepala, dari titik akar menuju titik tuju (arah pada bola satuan)
    batok(akar, tuju, skala, lebar = 0.044) {
      const a = new T.Vector3(...akar).normalize(), b = new T.Vector3(...tuju).normalize(), q = new T.Quaternion().setFromUnitVectors(a, b), diam = new T.Quaternion(), titik = [];
      for (let i = 0; i <= 9; ++i) {
        const v = a.clone().applyQuaternion(diam.identity().slerp(q, i / 9));
        titik.push(bentuk(v).multiplyScalar(skala));
      }
      this.helai(titik, lebar);
    },
    pasang(induk) {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('arah', new T.Float32BufferAttribute(arah, 3));
      geo.setAttribute('luar', new T.Float32BufferAttribute(luar, 3)); geo.setAttribute('info', new T.Float32BufferAttribute(info, 2));
      geo.setIndex(idx); geo.computeBoundingSphere();
      mesh(geo, bahanUntai, induk);
    },
  };
}

const gayaRambut = new T.Group(), hiasan = new T.Group(); kepala.add(gayaRambut, hiasan);
const tutupRambut = berlubang(M.dasarRambut, 1.048, '(p.z > 0.05 && p.y < 0.80 - 0.42 * p.x * p.x && abs(p.x) < 0.97) || p.y < -0.42');
const tutupHijab = berlubang(M.hijab, 1.085, '(p.z > 0.1 && pow(p.x / 0.755, 2.0) + pow((p.y + 0.12) / 0.9, 2.0) < 1.0) || p.y < -1.0');
function poni(R) {
  // poni menyamping dari belahan di kiri atas
  const d = (x, y, a) => [x, y, depan(x, y) + a];
  R.ikal([[-0.3, 1.04, 0.36], d(0.0, 0.95, 0.15), d(0.36, 0.78, 0.13), d(0.64, 0.5, 0.11), [0.86, 0.16, 0.36], [1.02, -0.3, -0.05]], 300, [0.025, 0.12, 0.05], 0, 0.011, 0.35);
  R.ikal([[-0.3, 1.05, 0.34], d(0.12, 1.0, 0.1), d(0.52, 0.82, 0.1), d(0.76, 0.54, 0.09), [0.94, 0.1, 0.2], [0.9, -0.5, 0.18]], 220, [0.03, 0.11, 0.05], 0, 0.012, 0.5);
  R.ikal([[-0.32, 1.05, 0.35], d(-0.52, 0.91, 0.12), d(-0.71, 0.63, 0.1), [-0.88, 0.24, 0.36], [-1.04, -0.2, -0.08], [-0.98, -0.7, 0.08]], 300, [0.025, 0.11, 0.06], 0.012, 0.011, 0.4);
}
function batokLepas(R) {
  // dari belahan turun ke samping dan belakang kepala
  for (let i = 0; i < 380; ++i) {
    const sisi = i % 2 ? 1 : -1, fi = 0.78 + acak() * 2.25, z = Math.cos(fi), y = Math.sin(fi);
    R.batok([-0.3 + acak2() * 0.03, y, z], [sisi, -0.28 + acak2() * 0.18, z * 0.6 - 0.26 + acak2() * 0.08], 1.07 + acak() * 0.06);
  }
}
function batokIkat(R, ikat) {
  // ditarik dari garis rambut menuju ikatan di belakang
  for (let i = 0; i < 420; ++i) {
    let akar;
    if (i < 190) { const x = acak2() * 0.78, y = 0.8 - 0.42 * x * x + acak() * 0.05; akar = [x, y, Math.sqrt(Math.max(0.05, 1 - x * x - y * y))]; }
    else if (i < 280) { const s = i % 2 ? 1 : -1, y = -0.2 + acak() * 0.72; akar = [s * (0.9 + acak() * 0.08), y, 0.34 - 0.2 * acak()]; }
    else if (i < 350) { const x = acak2() * 0.8; akar = [x, -0.38 + acak() * 0.2, -Math.sqrt(Math.max(0.05, 0.86 - x * x))]; }
    else { const a = acak() * 6.283; akar = [Math.sin(a), acak() * 0.8, Math.cos(a) * 0.8 - 0.15]; if (akar[2] > 0.2 && akar[1] < 0.6) akar[2] = -akar[2]; }
    R.batok(akar, ikat, 1.058 + acak() * 0.035);
  }
}
function aturRambut(model) {
  kosongkan(gayaRambut);
  telinga.visible = model !== 'hijab';
  hiasanBaju.visible = lengan.visible = model !== 'hijab';
  if (model === 'hijab') {
    mesh(kulitKepala(1.085), tutupHijab, gayaRambut);
    const tepian = [];
    for (let i = 0; i <= 64; ++i) {
      const a = i / 64 * Math.PI * 2, x = Math.sin(a) * 0.76, y = -0.12 + Math.cos(a) * 0.93;
      const sisa = 1 - (x / 0.98) ** 2 - (y / 1.11) ** 2;
      tepian.push([x, y, Math.max(Math.sqrt(Math.max(0, sisa)) * 0.95, depan(x * 0.92, y * 0.92) - 0.02) + 0.02]);
    }
    helai(tepian, 0.062, 0.062, 0.062, M.hijab, gayaRambut);
    const profil = new T.SplineCurve([[0.42, -0.74], [0.56, -1.0], [0.72, -1.3], [1.04, -1.56], [1.34, -1.88], [1.48, -2.35], [1.52, -3.1], [1.46, -4.2], [1.42, -5.4], [1.44, -6.6]].map(p => new T.Vector2(...p))).getPoints(64);
    const geo = new T.LatheGeometry(profil, 120), p = geo.attributes.position;
    for (let i = 0; i < p.count; ++i) { // lipatan kain
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), k = 1 + 0.035 * Math.sin(a * 13 + y * 3.2) * halus(-0.85, -1.9, y) + 0.02 * Math.sin(a * 5 - y * 6);
      p.setXYZ(i, x * k, y, z * k);
    }
    geo.computeVertexNormals();
    mesh(geo, M.hijab, gayaRambut, 0, 0, -0.1).scale.z = 0.68;
    return;
  }
  mesh(kulitKepala(1.048), tutupRambut, gayaRambut);
  benih = 2026;
  const R = Rambut();
  poni(R);
  if (model === 'panjang') {
    batokLepas(R);
    for (const s of [-1, 1]) {
      R.ikal([[s * 0.68, 0.76, 0.06], [s * 1.08, 0.14, -0.2], [s * 1.02, -0.55, -0.06], [s * 1.04, -1.25, 0.34], [s * 0.93, -1.95, 0.64], [s * 1.04, -2.6, 0.66], [s * 0.9, -3.05, 0.62]], 330, [0.06, 0.2, 0.09], 0.055);
      R.ikal([[s * 0.55, 0.82, -0.25], [s * 1.0, 0.1, -0.3], [s * 1.04, -0.8, -0.22], [s * 1.2, -1.6, 0.05], [s * 1.12, -2.3, 0.36], [s * 1.24, -2.9, 0.36]], 300, [0.08, 0.24, 0.12], 0.065, 0.015);
      R.ikal([[s * 0.3, 0.8, -0.65], [s * 0.68, -0.1, -0.78], [s * 0.72, -1.2, -0.7], [s * 0.9, -2.3, -0.5], [s * 0.85, -3.0, -0.3]], 130, [0.15, 0.36, 0.2], 0.05, 0.022);
    }
    for (const x of [-0.35, 0, 0.35]) R.ikal([[x * 0.6, 0.55, -0.85], [x, -0.4, -0.72], [x * 1.3, -1.4, -0.55], [x * 1.6, -2.4, -0.5]], 90, [0.12, 0.3, 0.2], 0.04, 0.022);
    bola(0.98, M.dasarRambut, gayaRambut, 0, -0.05, -0.3, 1.04, 1.1, 0.66);
    helai([[0, 0.2, -0.66], [0, -1.0, -0.7], [0, -2.5, -0.55]], 0.62, 0.86, 0.45, M.dasarRambut, gayaRambut, 0.3);
  } else if (model === 'bob') {
    batokLepas(R);
    for (const s of [-1, 1]) {
      R.ikal([[s * 0.64, 0.76, 0.14], [s * 0.95, 0.16, 0.12], [s * 1.02, -0.45, 0.1], [s * 0.96, -0.86, 0.26], [s * 0.74, -1.04, 0.42]], 420, [0.06, 0.17, 0.1], 0.008);
      R.ikal([[s * 0.55, 0.8, -0.3], [s * 1.02, 0.1, -0.36], [s * 1.02, -0.6, -0.3], [s * 0.82, -1.02, -0.16], [s * 0.5, -1.1, -0.05]], 340, [0.08, 0.22, 0.12], 0.008, 0.015);
      R.ikal([[s * 0.2, 0.8, -0.7], [s * 0.45, -0.1, -0.92], [s * 0.35, -0.85, -0.78], [s * 0.2, -1.1, -0.5]], 130, [0.15, 0.3, 0.16], 0, 0.022);
    }
    bola(0.93, M.dasarRambut, gayaRambut, 0, 0.0, -0.28, 1.04, 0.98, 0.7);
  } else if (model === 'kuncir') {
    batokIkat(R, [0.6, 0.62, -0.62]);
    bola(0.13, M.baju, gayaRambut, 0.64, 0.7, -0.62);
    R.ikal([[0.66, 0.74, -0.62], [1.16, 0.7, -0.54], [1.32, 0.05, -0.34], [1.14, -0.7, -0.18], [1.3, -1.35, -0.06], [1.16, -1.8, 0.04]], 650, [0.07, 0.3, 0.05], 0.035, 0.015, 0.8);
    for (const s of [-1, 1]) R.ikal([[s * 0.76, 0.5, 0.48], [s * 0.87, 0.05, 0.44], [s * 0.83, -0.4, 0.46], [s * 0.88, -0.82, 0.48]], 16, [0.01, 0.04, 0.02], 0.025, 0.006);
  } else {
    batokIkat(R, [0, 0.9, -0.45]);
    bola(0.34, M.dasarRambut, gayaRambut, 0, 1.2, -0.34, 1, 0.82, 1);
    const pusat = new T.Vector3(0, 1.22, -0.34), sumbu = new T.Vector3(), mulai = new T.Vector3();
    for (let i = 0; i < 260; ++i) { // gulungan sanggul
      sumbu.set(acak2() * 0.45, 1, acak2() * 0.45).normalize(); mulai.crossVectors(sumbu, new T.Vector3(1, 0, 0)).normalize();
      const tinggi = acak2() * 0.82, jari = 0.37 + acak() * 0.035, putar = acak() * 6.283, titik = [];
      for (let k = 0; k <= 14; ++k) {
        const v = mulai.clone().applyAxisAngle(sumbu, putar + k / 14 * 3.4).multiplyScalar(Math.sqrt(1 - tinggi * tinggi)).addScaledVector(sumbu, tinggi + (k / 14 - 0.5) * 0.3).multiplyScalar(jari);
        v.y *= 0.82; titik.push(v.add(pusat));
      }
      R.helai(titik, 0.034);
    }
    const ikat = mesh(new T.TorusGeometry(0.25, 0.04, 12, 48), M.baju, gayaRambut, 0, 0.98, -0.33); ikat.rotation.x = Math.PI / 2 - 0.2;
    for (const s of [-1, 1]) R.ikal([[s * 0.76, 0.5, 0.48], [s * 0.87, 0.0, 0.44], [s * 0.82, -0.45, 0.46], [s * 0.87, -0.9, 0.48]], 16, [0.01, 0.045, 0.02], 0.025, 0.006);
  }
  R.pasang(gayaRambut);
}
function aturHiasan(o) {
  kosongkan(hiasan);
  if (o.kacamata) {
    for (const s of [-1, 1]) {
      mesh(new T.TorusGeometry(0.325, 0.016, 12, 72), M.bingkai, hiasan, s * EX, EY, depan(s * EX, 0) + 0.14);
      helai([[s * 0.72, 0.02, depan(EX, 0) + 0.14], [s * 0.88, 0.05, 0.42], [s * 0.93, -0.02, -0.02]], 0.014, 0.014, 0.014, M.bingkai, hiasan);
    }
    helai([[-0.08, 0.04, depan(EX, 0) + 0.14], [0, 0.075, depan(0, 0.07) + 0.12], [0.08, 0.04, depan(EX, 0) + 0.14]], 0.015, 0.015, 0.015, M.bingkai, hiasan);
  }
  if (o.anting && o.model !== 'hijab') for (const s of [-1, 1]) {
    bola(0.032, M.emas, hiasan, s * 0.96, -0.29, 0.14);
    const c = mesh(new T.TorusGeometry(0.066, 0.012, 10, 36), M.emas, hiasan, s * 0.96, -0.385, 0.14); c.rotation.y = s * 0.3;
  }
  if (o.jepit) {
    const g = new T.Group(); g.position.set(o.model === 'hijab' ? -0.62 : -0.68, 0.66, o.model === 'hijab' ? 0.72 : 0.72); g.rotation.set(-0.45, -0.6, 0); hiasan.add(g);
    const kelopak = bahan('#ffc6da', {roughness: 0.45});
    for (let i = 0; i < 5; ++i) { const a = i / 5 * 6.283; bola(0.07, kelopak, g, Math.cos(a) * 0.082, Math.sin(a) * 0.082, 0, 1.1, 1.1, 0.35).rotation.z = a; }
    bola(0.048, M.emas, g, 0, 0, 0.03);
  }
}

let opsi = Object.assign({}, AWAL);
function atur(baru) {
  opsi = Object.assign({}, AWAL, baru);
  M.kulit.color = warna(opsi.kulit); M.wajah.color = M.kulit.color; bahanLeher.color = M.kulit.color;
  M.bibir.color = warna(opsi.bibir); M.baju.color = warna(opsi.baju); M.hijab.color = warna(opsi.hijab);
  M.lipatan.color = warna(opsi.kulit).multiply(new T.Color(0.45, 0.24, 0.2));
  M.dasarRambut.color = warna(opsi.rambut).multiplyScalar(0.78);
  bahanUntai.uniforms.dasar.value = warna(opsi.rambut);
  tutupRambut.color = M.dasarRambut.color; tutupHijab.color = M.hijab.color;
  M.alis.color = warna(opsi.rambut).multiplyScalar(0.42); M.alisDasar.color = warna(opsi.rambut).multiplyScalar(0.6);
  for (const m of mata) m.bahan.uniforms.iris.value = warna(opsi.mata);
  aturRambut(opsi.model); aturHiasan(opsi);
}

// ---------- ekspresi ----------
// senyum, lebar mulut, buka mulut, bulat, buka kelopak atas, kelopak bawah naik, tinggi alis, miring alis (+ = sedih), rona, mengedip sebelah
const E = (o = {}) => Object.assign({senyum: 0.7, lebar: 1, buka: 0, o: 0, kelopak: 0.72, pipi: 0, alisY: 0, miring: 0, rona: 0.28, kedip: 0, kepalaZ: 0, lirikX: 0, lirikY: 0}, o);
const EMOSI = {
  neutral: E(), happy: E({senyum: 1, lebar: 1.14, buka: 0.25, pipi: 0.35, alisY: 0.035, rona: 0.42}),
  laughing: E({senyum: 1.05, lebar: 1.2, buka: 0.75, pipi: 0.95, kelopak: 0.45, alisY: 0.06, rona: 0.45}),
  sad: E({senyum: -0.6, lebar: 0.85, kelopak: 0.52, miring: 0.3, alisY: 0.02, lirikY: -0.5}),
  crying: E({senyum: -0.8, lebar: 0.9, buka: 0.2, kelopak: 0.3, miring: 0.42, lirikY: -0.6}),
  angry: E({senyum: -0.45, lebar: 0.85, kelopak: 0.5, miring: -0.36, alisY: -0.05, rona: 0.4}),
  surprised: E({senyum: 0.1, lebar: 0.8, buka: 0.6, o: 1, kelopak: 0.92, alisY: 0.1}),
  shocked: E({senyum: -0.2, lebar: 0.8, buka: 0.75, o: 1, kelopak: 0.96, alisY: 0.12, miring: 0.12}),
  loving: E({senyum: 1, lebar: 1.05, kelopak: 0.5, pipi: 0.4, rona: 0.7, alisY: 0.03, kepalaZ: 0.09}),
  kissy: E({senyum: 0.3, lebar: 0.6, buka: 0.14, o: 1, kedip: 1, rona: 0.55, kepalaZ: -0.07}),
  winking: E({senyum: 1, lebar: 1.12, buka: 0.15, kedip: 1, pipi: 0.25, kepalaZ: -0.08}),
  confident: E({senyum: 0.9, lebar: 1.05, kelopak: 0.55, alisY: 0.02, miring: -0.07}),
  confused: E({senyum: -0.15, lebar: 0.75, o: 0.3, miring: 0.16, alisY: 0.04, kepalaZ: 0.14, lirikX: 0.5, lirikY: 0.4}),
  embarrassed: E({senyum: 0.35, lebar: 0.8, kelopak: 0.55, miring: 0.18, rona: 0.85, lirikX: -0.6, lirikY: -0.5}),
  thinking: E({senyum: 0.15, lebar: 0.78, alisY: 0.06, miring: 0.05, lirikX: 0.65, lirikY: 0.75, kepalaZ: -0.07}),
  sleepy: E({senyum: 0.3, kelopak: 0.16, kepalaZ: 0.1, lirikY: -0.3}),
};
Object.assign(EMOSI, {funny: EMOSI.laughing, delicious: EMOSI.happy, silly: EMOSI.winking, cool: EMOSI.confident, relaxed: EMOSI.neutral});

let emosi = 'neutral', emosiSampai = 0, mode = 'idle', level = 0, lihat = {x: 0, y: 0, sampai: 0};
const kini = E(), pandang = {x: 0, y: 0};
let kedipT = 1.5, kedip = 0, liriknanti = 2, lirik = {x: 0, y: 0}, bicaraFase = 0, waktu = 0, bingkai = 'dekat';
addEventListener('pointerdown', tunjuk); addEventListener('pointermove', tunjuk);
function tunjuk(e) {
  if (e.target.closest?.('button, .tabir')) return;
  const r = wadah.getBoundingClientRect(); if (e.clientY > r.bottom || !r.width) return;
  lihat = {x: Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (r.width / 2))), y: Math.max(-1, Math.min(1, -(e.clientY - r.top - r.height * 0.42) / (r.height / 2))), sampai: performance.now() + 2500};
}
function ukur() {
  const w = wadah.clientWidth || 1, h = wadah.clientHeight || 1;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  const dekat = bingkai === 'dekat';
  const tinggi = Math.max(dekat ? 3.5 : 5, (dekat ? 2.82 : 3.9) / camera.aspect); // tinggi pandangan dalam satuan adegan
  const jarak = tinggi / 2 / Math.tan(camera.fov * Math.PI / 360);
  const y = (dekat ? -0.16 : -0.85) - (tinggi - (dekat ? 3.5 : 5)) * 0.085;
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
  else if (mode === 'listening' && emosi === 'neutral') target = E({kelopak: 0.8, alisY: 0.04, senyum: 0.8, kepalaZ: 0.06});
  const k = 1 - Math.exp(-dt * 9);
  for (const n in kini) kini[n] += (target[n] - kini[n]) * k;
  // kedip dan lirikan acak supaya terlihat hidup
  if ((kedipT -= dt) < 0) { kedip = 0.17; kedipT = 1.8 + Math.random() * 3.5; }
  kedip = Math.max(0, kedip - dt);
  const tutup = kedip > 0 ? Math.sin((1 - kedip / 0.17) * Math.PI) : 0;
  if ((liriknanti -= dt) < 0) { liriknanti = 1.2 + Math.random() * 2.5; lirik = Math.random() < 0.55 ? {x: 0, y: 0} : {x: (Math.random() - 0.5) * 0.7, y: (Math.random() - 0.5) * 0.4}; }
  const tunjukAktif = performance.now() < lihat.sampai;
  const gx = tunjukAktif ? lihat.x : lirik.x + kini.lirikX, gy = tunjukAktif ? lihat.y : lirik.y + kini.lirikY;
  pandang.x += (gx - pandang.x) * Math.min(1, dt * 14); pandang.y += (gy - pandang.y) * Math.min(1, dt * 14);
  for (const m of mata) {
    const sebelah = m.s > 0 ? kini.kedip : 0;
    const buka = Math.max(0, kini.kelopak / 0.74) * (1 - tutup) * (1 - sebelah);
    gambarMata(m, buka, 0.55 * Math.max(0, Math.min(1, kini.pipi)), kini.pipi > 0.5 || sebelah > 0.5);
    m.bahan.uniforms.pusat.value.set(m.s * (EX - 0.008) + pandang.x * 0.055, EY + 0.006 + pandang.y * 0.04);
  }
  for (const a of alis) { a.g.position.y = AY + kini.alisY; a.g.rotation.z = -a.s * kini.miring; }
  bahanPipi.opacity = kini.rona * 0.7;
  // gerak bibir mengikuti keras suara
  bicaraFase += dt * 13;
  const suara = mode === 'speaking' ? Math.min(1, level * 4.5) : 0;
  const buka = Math.max(kini.buka * (mode === 'speaking' ? 0.3 : 1), suara * (0.55 + 0.35 * Math.abs(Math.sin(bicaraFase))));
  gambarMulut(kini.lebar, buka, kini.senyum, Math.max(kini.o, suara * 0.45 * Math.max(0, Math.sin(bicaraFase * 0.43))));
  gerakTangan();
  const napas = Math.sin(waktu * 1.7);
  badan.position.y = 0.12 + napas * 0.012;
  kepala.position.y = napas * 0.018;
  kepala.rotation.y += ((tunjukAktif ? lihat.x * 0.2 : Math.sin(waktu * 0.42) * 0.08 + gx * 0.05) - kepala.rotation.y) * k * 0.5;
  kepala.rotation.x += ((tunjukAktif ? -lihat.y * 0.1 : Math.sin(waktu * 0.61) * 0.03 - suara * 0.05) - kepala.rotation.x) * k * 0.5;
  kepala.rotation.z += (kini.kepalaZ * 0.8 + Math.sin(waktu * 0.33) * 0.018 - kepala.rotation.z) * k * 0.5;
}
let lalu = 0, lama = 0, cacah = 0;
// HP yang kewalahan: turunkan ketajaman 3D bertahap agar gerak tetap mulus dan sentuhan tetap cepat
function sesuaikan(selang) {
  lama += Math.min(500, selang);
  if (++cacah < 24 && lama < 2500) return;
  const rata = lama / cacah, kini = renderer.getPixelRatio();
  lama = cacah = 0;
  if (rata > 55 && kini > 1) { renderer.setPixelRatio(Math.max(1, kini - 0.375)); ukur(); }
}
function putar(t) {
  requestAnimationFrame(putar);
  if (document.hidden || !wadah.clientWidth || t - lalu < 30) return; // cukup 30 gambar/detik agar hemat baterai
  if (lalu && t - lalu < 1000) sesuaikan(t - lalu);
  lalu = t;
  bingkaiBaru(Math.min(0.1, jam.getDelta()));
  renderer.render(scene, camera);
}
atur(AWAL); ukur(); requestAnimationFrame(putar);

window.Avatar = {
  PILIHAN, AWAL, atur, daftarEmosi: Object.keys(EMOSI),
  emosi(n, lama = 6000) { if (EMOSI[n]) { emosi = n; emosiSampai = performance.now() + lama; } },
  keadaan(m, suara = 0) { mode = m; level += (suara - level) * 0.55; },
  sapa(lama = 2600) { sapaMulai = performance.now(); sapaSampai = sapaMulai + lama; },
  lampu(nyala) { lampu.intensity = nyala ? 0.9 : 0; },
  bingkai(b) { bingkai = b; ukur(); },
};
})();
