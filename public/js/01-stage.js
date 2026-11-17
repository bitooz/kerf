// Kerf · The room, the light, the timber, the tools of the lesson, sound, the camera.
'use strict';
const $ = id => document.getElementById(id);
if (!window.THREE) { $('err').hidden = false; $('start').hidden = true; throw new Error('three.js did not load'); }

/* ------------------------------------------------------------ helpers */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const ease = k => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const C = hex => new THREE.Color(hex).convertSRGBToLinear();
const mm = cm => (Math.round(cm * 20) / 2).toFixed(1);            // centimetres in, millimetres to the half out
const cmS = cm => String(Math.round(cm * 1000) / 1000);           // a length of timber as it is shown: in centimetres, with no more decimals than it needs. Sections, holes and blades stay in millimetres
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

/* All lengths are in centimetres. The bench top is y = 0. */
const X0 = -45, MAT = 1.2, KERF = 0.2, TEXLEN = 120, TEXW = 30;
const PLAN = { seat: 30, leg: 44, inset: 6, socket: 2, seatW: 30, seatT: 3.2, legR: 1.9 };
const SPECIES = {
  pine:   { name: 'Pine',   base: '#e6c990', dark: '150,104,52',  knot: true,  hard: 1.0,  dust: 0xf0dcae, note: 'Soft and quick under the saw. The forgiving choice.' },
  oak:    { name: 'Oak',    base: '#c8a068', dark: '105,72,34',   knot: false, hard: 1.45, dust: 0xdcc090, note: 'Hard and slow to cut. Strong, with open grain.' },
  walnut: { name: 'Walnut', base: '#80573a', dark: '46,28,16',    knot: false, hard: 1.25, dust: 0xa88462, note: 'Dense and dark. It shows every mistake.' } };
const BEECH = { base: '#b08d60', dark: '84,58,30', knot: false };

/* ------------------------------------------------------------ renderer */
const canvas = $('c');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); }
catch (e) { $('err').hidden = false; $('start').hidden = true; throw e; }
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;
const MAXANI = renderer.capabilities.getMaxAnisotropy();
const scene = new THREE.Scene(); scene.background = C(0x15120f); scene.fog = new THREE.Fog(C(0x15120f), 420, 950);
const camera = new THREE.PerspectiveCamera(36, 1, 2, 3000);
function resize() { const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
window.addEventListener('resize', resize); resize();

scene.add(new THREE.HemisphereLight(0xfff1dc, 0x2a2018, 0.5));
const sun = new THREE.DirectionalLight(0xfff0d8, 1.05); sun.position.set(-120, 240, 150); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06;
{ const s = sun.shadow.camera; s.left = -180; s.right = 190; s.top = 130; s.bottom = -150; s.near = 60; s.far = 620; }
scene.add(sun);
const lamp = new THREE.PointLight(0xffc98a, 0.5, 460, 2); lamp.position.set(30, 120, 40); scene.add(lamp);
{ const fill = new THREE.HemisphereLight(0xe8ecff, 0x000000, 0.34); fill.position.set(140, 130, -220); scene.add(fill); }     // a soft light from behind the bench, so that the back of a piece can be seen when the view goes round it. It is a sky light, which gives no shine: a lamp there put a glare on oiled wood

/* ------------------------------------------------------------ textures drawn on canvas */
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = MAXANI;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function grainTex(sp, seed) {
  return canvasTex(2048, 512, (g, W, H) => {
    const r = mulberry32(seed); g.fillStyle = sp.base; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(' + sp.dark + ',' + (0.03 + r() * 0.07) + ')'; g.fillRect(0, r() * H, W, 16 + r() * 90); }
    for (let i = 0; i < 170; i++) {                       // growth lines, periodic so the texture tiles along its length
      const y0 = r() * H, a = 1.5 + r() * 8, k = 1 + Math.floor(r() * 3), ph = r() * 6.28;
      g.strokeStyle = 'rgba(' + sp.dark + ',' + (0.08 + r() * 0.3) + ')'; g.lineWidth = 0.6 + r() * 1.8; g.beginPath();
      for (let x = 0; x <= W; x += 16) { const y = y0 + Math.sin(x / W * 6.283 * k + ph) * a + Math.sin(x / W * 6.283 * k * 3 + ph * 2) * a * 0.25; x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    }
    for (let i = 0; i < 2600; i++) { g.fillStyle = 'rgba(' + sp.dark + ',' + (0.06 + r() * 0.16) + ')'; g.fillRect(r() * W, r() * H, 4 + r() * 16, 1); }
    if (sp.knot) for (let i = 0; i < 5; i++) {
      const x = 80 + r() * (W - 160), y = 40 + r() * (H - 80), rad = 7 + r() * 12;
      for (let k = 5; k > 0; k--) { g.strokeStyle = 'rgba(' + sp.dark + ',' + (0.1 + (5 - k) * 0.05) + ')'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, rad * (1 + k * 0.55) * 1.7, rad * (1 + k * 0.4), 0, 0, 6.283); g.stroke(); }
      const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(60,34,14,.95)'); gr.addColorStop(1, 'rgba(' + sp.dark + ',.25)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rad * 1.3, rad, 0, 0, 6.283); g.fill();
    }
  }, true);
}
function endTex(sp) {
  return canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = sp.base; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(' + sp.dark + ',.18)'; g.fillRect(0, 0, W, H);
    const r = mulberry32(9);
    for (let rad = 20; rad < 900; rad += 5 + r() * 7) { g.strokeStyle = 'rgba(' + sp.dark + ',' + (0.2 + r() * 0.3) + ')'; g.lineWidth = 1 + r() * 2; g.beginPath(); g.arc(150, 640, rad, 0, 6.283); g.stroke(); }
    for (let i = 0; i < 900; i++) { g.fillStyle = 'rgba(' + sp.dark + ',.2)'; g.fillRect(r() * W, r() * H, 1.5, 1.5); }
  }, true);
}
const woodMat = (sp, seed) => ({
  long: new THREE.MeshStandardMaterial({ map: grainTex(sp, seed), roughness: 0.8, metalness: 0 }),
  end: new THREE.MeshStandardMaterial({ map: endTex(sp), roughness: 0.9, metalness: 0 }) });

/* ------------------------------------------------------------ timber: boards and round bars with continuous grain */
let M = null;                                              // materials for the chosen species
function boxGeo(len, w, t, off, skL, skR) {
  const g = new THREE.BoxGeometry(len, t, w); g.translate(len / 2, t / 2, 0);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, z / 12 + 0.5, y / 12);
    else if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, (x + off) / TEXLEN, z / TEXW + 0.5 + (n.getY(i) > 0 ? 0 : 0.37));
    else uv.setXY(i, (x + off) / TEXLEN, y / TEXW + (n.getZ(i) > 0 ? 0.2 : 0.7));
    p.setX(i, x + Math.tan(x > len / 2 ? skR : skL) * z);
  }
  g.computeVertexNormals(); return g;
}
function roundGeo(len, r, off, skL, skR) {
  const g = new THREE.CylinderGeometry(r, r, len, 32, 1); g.rotateZ(-Math.PI / 2); g.translate(len / 2, 0, 0);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, z / 9 + 0.5, y / 9 + 0.5);
    else uv.setXY(i, (x + off) / TEXLEN, uv.getX(i) * (6.283 * r / TEXW));
    p.setX(i, x + Math.tan(x > len / 2 ? skR : skL) * z);
  }
  return g;
}
function makePiece(kind, len, off, skL, skR) {
  const m = kind === 'box'
    ? new THREE.Mesh(boxGeo(len, PLAN.seatW, PLAN.seatT, off, skL, skR), [M.end, M.end, M.long, M.long, M.long, M.long])
    : new THREE.Mesh(roundGeo(len, PLAN.legR, off, skL, skR), [M.long, M.end, M.end]);
  m.castShadow = m.receiveShadow = true; return m;
}

/* ------------------------------------------------------------ the workshop */
const bm = woodMat(BEECH, 3);
const std = (hex, rough, metal) => new THREE.MeshStandardMaterial({ color: C(hex), roughness: rough == null ? 0.8 : rough, metalness: metal || 0 });
const add = (geo, mat, x, y, z, shadow) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (shadow !== false) { m.castShadow = true; m.receiveShadow = true; } scene.add(m); return m; };
const steel = std(0xb6bcc2, 0.38, 0.55);
let mat, rule, stop, ruleT;
const backWall = [];                                        // the pegboard, what hangs on it and the skirting: put out of sight when the view goes round behind them
(() => {
  const floorT = canvasTex(1024, 1024, (g, W, H) => {
    const r = mulberry32(5); g.fillStyle = '#4a3a2b'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 8; i++) { const x = i * 128; g.fillStyle = 'rgba(' + (30 + r() * 30 | 0) + ',' + (20 + r() * 18 | 0) + ',12,' + (0.15 + r() * 0.25) + ')'; g.fillRect(x, 0, 128, H); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x, 0, 2, H);
      for (let k = 0; k < 3; k++) g.fillRect(x, r() * H, 128, 2); }
    for (let i = 0; i < 5000; i++) { g.fillStyle = 'rgba(20,12,6,' + r() * 0.2 + ')'; g.fillRect(r() * W, r() * H, 1, 6 + r() * 30); }
  }, true); floorT.repeat.set(4, 4);
  const floor = add(new THREE.PlaneGeometry(1400, 1100), new THREE.MeshStandardMaterial({ map: floorT, roughness: 0.92 }), 0, -90, 120, false); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  add(new THREE.PlaneGeometry(1400, 420), std(0x56645b, 0.95), 0, 110, -62, false).receiveShadow = true;
  backWall.push(add(new THREE.BoxGeometry(1400, 14, 3), std(0x3b2c1f, 0.8), 0, -83, -60));                   // skirting
  const peg = canvasTex(512, 256, (g, W, H) => { g.fillStyle = '#b89668'; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(50,32,14,.75)'; for (let y = 8; y < H; y += 16) for (let x = 8; x < W; x += 16) { g.beginPath(); g.arc(x, y, 1.7, 0, 6.283); g.fill(); } });
  backWall.push(add(new THREE.BoxGeometry(250, 96, 1.5), new THREE.MeshStandardMaterial({ map: peg, roughness: 0.9 }), 0, 78, -60.5));
  // the tools that hang on the board are models: see hangTools in 01b-models.js
  // bench
  add(boxGeo(230, 84, 8, 0, 0, 0), [bm.end, bm.end, bm.long, bm.long, bm.long, bm.long], -115, -8, 0);
  add(new THREE.BoxGeometry(222, 14, 3.5), bm.long, 0, -15, 39.5);
  for (const [x, z] of [[-100, 30], [100, 30], [-100, -30], [100, -30]]) add(new THREE.BoxGeometry(9, 82, 9), bm.long, x, -49, z);
  add(new THREE.BoxGeometry(200, 8, 5), bm.long, 0, -72, 30); add(new THREE.BoxGeometry(200, 8, 5), bm.long, 0, -72, -30);
  add(new THREE.BoxGeometry(205, 2.2, 56), bm.long, 0, -67, 0);                                                                           // lower shelf
  for (let i = 0; i < 7; i++) { const d = add(new THREE.CircleGeometry(1, 16), std(0x21160d, 1), -90 + i * 30, 0.02, 34, false); d.rotation.x = -Math.PI / 2; }   // dog holes
  // sacrificial board, end stop and steel rule
  mat = add(new THREE.BoxGeometry(162, MAT, 44), std(0x4a4138, 0.96), X0 + 76, MAT / 2, 1.5);
  stop = add(new THREE.BoxGeometry(3, 7, 36), std(0x6b4a2e, 0.8), X0 - 1.5, 3.5, 0);
  ruleT = canvasTex(4096, 128, (g, W, H) => {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#d3d6da'); gr.addColorStop(1, '#a9adb3'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = '#16171a'; g.font = '500 24px "IBM Plex Mono", monospace'; g.textBaseline = 'top';
    for (let i = 0; i <= 1000; i++) { const x = i * 4.096, ten = i % 10 === 0; g.fillRect(x - (ten ? 1 : 0.6), 0, ten ? 2.2 : 1.2, ten ? 60 : i % 5 === 0 ? 42 : 26); if (i % 20 === 0 && i) g.fillText(String(i), x + 5, 66); }
  });
  rule = add(new THREE.PlaneGeometry(100, 3.2), new THREE.MeshStandardMaterial({ map: ruleT, roughness: 0.4, metalness: 0.35 }), X0 + 50, MAT + 0.08, 18, false);
  rule.rotation.x = -Math.PI / 2; rule.receiveShadow = true;
})();

/* ------------------------------------------------------------ tools */
// A tool is an empty group here, with a place where it rests and a place it is going to. Its shape is a model made in Blender,
// which 01b-models.js hangs in the group when the pack of models has arrived.
const tools = {};
function addTool(name, hx, hy, hz, rx, ry, rz) {
  const g = new THREE.Group(); g.userData = { home: [hx, hy, hz, rx, ry, rz], t: [hx, hy, hz, rx, ry, rz], rate: 14 };
  g.position.set(hx, hy, hz); g.rotation.set(rx, ry, rz); scene.add(g); tools[name] = g; return g;
}
const toolTo = (name, x, y, z, rx, ry, rz, rate) => { const u = tools[name].userData; u.t = [x, y, z, rx || 0, ry || 0, rz || 0]; u.rate = rate || 14; u.q = null; };
const toolHome = name => { const u = tools[name].userData; u.t = u.home.slice(); u.rate = 7; u.q = null; };
const part = (g, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
// The lesson's four, on the bench in front of the board: saw and pencil lying flat, the drill standing on its battery.
// Saw: origin at the middle of the cutting edge, blade in the YZ plane. Drill: origin at the tip of the bit, which is a group of its own so that it can spin.
// Pencil: origin at the point. How high each rests is set from its model's size when the models arrive (restTools in 01b-models.js).
addTool('saw', 66, 1.2, 24.4, 0, Math.PI / 2, Math.PI / 2);
{ const g = addTool('drill', 88, 19.5, 34, 0, 0.35, -Math.PI / 2); g.userData.bit = new THREE.Group(); g.add(g.userData.bit); }
addTool('block', 30, 0, 32, 0, 0.3, 0);
addTool('pencil', 14, 0.45, 34, Math.PI / 2, 0, Math.PI / 2 + 0.6);

/* ------------------------------------------------------------ dust */
const PN = 320, pPos = new Float32Array(PN * 3).fill(-999), pVel = new Float32Array(PN * 3), pLife = new Float32Array(PN), pGnd = new Float32Array(PN); let pI = 0;
const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
const pMat = new THREE.PointsMaterial({ size: 0.42, color: 0xffffff, transparent: true, opacity: 0.95 });
{ const p = new THREE.Points(pGeo, pMat); p.frustumCulled = false; scene.add(p); }
function dust(x, y, z, n, spread, up, ground) {
  for (let k = 0; k < n; k++) { const i = (pI++ % PN) * 3, j = i / 3;
    pPos[i] = x + (Math.random() - 0.5) * 0.4; pPos[i + 1] = y; pPos[i + 2] = z + (Math.random() - 0.5) * spread;
    pVel[i] = (Math.random() - 0.5) * 16; pVel[i + 1] = up * (0.4 + Math.random()); pVel[i + 2] = (Math.random() - 0.5) * 16; pLife[j] = 5 + Math.random() * 5; pGnd[j] = ground; }
}
function updateDust(dt) {
  for (let j = 0, i = 0; j < PN; j++, i += 3) { if (pPos[i + 1] < -500) continue;
    if (pPos[i + 1] > pGnd[j]) { pVel[i + 1] -= 190 * dt; pPos[i] += pVel[i] * dt; pPos[i + 1] += pVel[i + 1] * dt; pPos[i + 2] += pVel[i + 2] * dt; if (pPos[i + 1] <= pGnd[j]) pPos[i + 1] = pGnd[j]; }
    else { pLife[j] -= dt; if (pLife[j] <= 0) pPos[i + 1] = -999; } }
  pGeo.attributes.position.needsUpdate = true;
}

/* ------------------------------------------------------------ sound, all synthesised */
const A = { on: false };
function initAudio() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  let ctx; try { ctx = new AC(); } catch (e) { return; }
  A.ctx = ctx; if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const G = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const F = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; return b; };
  const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); };
  A.master = G(0.8); A.master.connect(ctx.destination);
  const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  A.noise = buf; const loop = off => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, off); return s; };
  A.sawBP = F('bandpass', 1700, 1.4); A.sawG = G(0); chain(loop(0), A.sawBP, A.sawG, A.master);
  A.sandG = G(0); chain(loop(0.6), F('highpass', 3200), A.sandG, A.master);
  A.drO = ctx.createOscillator(); A.drO.type = 'sawtooth'; A.drO.frequency.value = 96; A.drG = G(0); chain(A.drO, F('lowpass', 800), A.drG, A.master); A.drO.start();
  A.drNG = G(0); chain(loop(1.1), F('bandpass', 2600, 0.8), A.drNG, A.master);
  A.penBP = F('bandpass', 4300, 1.1); A.penG = G(0); chain(loop(1.7), F('highpass', 1800), A.penBP, A.penG, A.master);      // graphite, or a knife's point, dragged over the grain
  chain(loop(0.3), F('lowpass', 160), G(0.03), A.master);                                 // room tone
  A.on = true;
}
function hit(freq, vol, dur, noiseF) {
  if (!A.on) return; const ctx = A.ctx, t = ctx.currentTime;
  if (freq) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.5, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.4); o.connect(g); g.connect(A.master); o.start(t); o.stop(t + dur * 1.5); }
  if (noiseF) { const s = ctx.createBufferSource(); s.buffer = A.noise; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = noiseF; f.Q.value = 1.4; const g = ctx.createGain();
    g.gain.setValueAtTime(vol * 0.6, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.6); s.connect(f); f.connect(g); g.connect(A.master); s.start(t, Math.random()); s.stop(t + dur); }
}
const thunk = () => hit(130, 0.7, 0.14, 700), clack = () => hit(380, 0.3, 0.06, 1300), scratch = () => hit(0, 0.25, 0.1, 3800);
const aSet = (node, param, v, tc) => { if (A.on) A[node][param].setTargetAtTime(v, A.ctx.currentTime, tc || 0.04); };

/* ------------------------------------------------------------ interface */
const el = { step: $('step'), say: $('say'), toast: $('toast'), tip: $('tip'), next: $('next'), keys: $('keys'), meter: $('meter'), rows: $('rows'), fade: $('fade'), choices: $('choices') };
let nextFn = null, toastT = 0;
function step(title, say, keys) { el.step.textContent = title; sayText(say); el.keys.textContent = keys || 'Scroll: zoom · Right-drag or Q/E: look around'; }
/* At the bench a tool's whole account is a paragraph over the work: its first sentences are shown, and the rest behind 'more', which stays open for the next tool once opened. */
let SAYALL = false;
function sayText(say) {
  el.say.textContent = ''; let i = -1; for (const m of say.matchAll(/[.!?](?=\s)/g)) { if (i >= 0 && m.index > 200) break; i = m.index; } const long = SB.on && say.length > 230 && i > 20 && i < say.length - 2;      // whole sentences, to about 200 letters
  const more = t => { const b = document.createElement('button'); b.type = 'button'; b.className = 'more'; b.textContent = t; b.onclick = e => { e.stopPropagation(); b.blur(); SAYALL = !SAYALL; sayText(say); }; return b; };
  if (!long) { el.say.textContent = say; return; } if (SAYALL) el.say.append(say, ' ', more('less')); else el.say.append(say.slice(0, i + 1), ' ', more('more…'));
}
function setNext(label, fn) { nextFn = fn || null; el.next.hidden = !label; if (label) { el.next.textContent = label; const k = document.createElement('kbd'); k.textContent = 'Space'; el.next.appendChild(k); } }
function toast(msg) { el.toast.textContent = msg; el.toast.classList.add('on'); toastT = 2.6; }
/* What the tool in hand will do where the pointer is, or why it will not, is said in a bar of its own at the foot of the screen, just above the tool's options: never at
   the pointer, where it lay over the wood being worked and its line. It wraps rather than run off the screen, and the line of keys stands above it. One line's room is kept
   for it whether it says anything or not, so the keys do not jump as the pointer moves. */
function tip(text) {
  const t = el.tip; if (!text || !mouse.seen) t.hidden = true; else { t.hidden = false; if (t.textContent !== text) t.textContent = text; }
  const H = window.innerHeight, foot = $('foot'), o = $('opts'), tl = $('tools');
  const base = SB.on ? (!o.hidden && o.childElementCount ? o.getBoundingClientRect().top : !tl.hidden ? tl.getBoundingClientRect().top : H - 16) : H - 16;
  if (!SB.on) { foot.style.bottom = ''; t.style.right = ''; el.keys.style.visibility = ''; const f = foot.getBoundingClientRect(); t.style.bottom = (H - (f.height ? f.top : base) + 8) + 'px'; return; }      // the lesson: over the line of keys
  t.style.bottom = (H - base + 8) + 'px'; t.style.right = ''; if (!t.hidden) { const r = $('topr').getBoundingClientRect(), a = t.getBoundingClientRect(); if (r.height && a.top < r.bottom && a.right > r.left) t.style.right = (window.innerWidth - r.left + 8) + 'px'; }      // clear of the buttons down the right
  const top = t.hidden ? base - 8 - 30 : Math.min(t.getBoundingClientRect().top, base - 8 - 30);
  foot.style.bottom = (H - top + 6) + 'px'; el.keys.style.visibility = H < 640 && !t.hidden ? 'hidden' : '';      // a small window: the hint, not the keys, while there is one
}
function meter(label, value, frac, z0, z1, bad) {
  if (!label) { el.meter.hidden = true; return; } el.meter.hidden = false; $('mlab').textContent = label; $('mval').textContent = value;
  $('mzone').hidden = !(z1 > z0); $('mzone').style.left = z0 * 100 + '%'; $('mzone').style.width = (z1 - z0) * 100 + '%'; const f = $('mfill'); f.style.width = clamp(frac, 0, 1) * 100 + '%'; f.classList.toggle('bad', !!bad);
}
el.next.addEventListener('click', () => { el.next.blur(); if (nextFn) nextFn(); });
const ROWS = [['seat', 'Seat length', '30 cm'], ['leg0', 'Leg 1', '44 cm'], ['leg1', 'Leg 2', '44 cm'], ['leg2', 'Leg 3', '44 cm'], ['leg3', 'Leg 4', '44 cm'], ['sand', 'Seat sanded', '100%'], ['sock', 'Sockets', '20 mm'], ['wob', 'Wobble', '0.0 mm']];
for (const [id, name, plan] of ROWS) { const tr = document.createElement('tr'); tr.id = 'r-' + id; for (const t of [name, plan, '·']) { const td = document.createElement('td'); td.textContent = t; tr.appendChild(td); } el.rows.appendChild(tr); }
function row(id, text, cls) { const td = $('r-' + id).lastChild; td.textContent = text; td.className = 'now ' + (cls || ''); }
function curRow(id) { for (const tr of el.rows.children) tr.classList.toggle('cur', tr.id === 'r-' + id); }
const grade = (errMm, a, b) => errMm <= a ? 'ok' : errMm <= b ? 'near' : 'off';
function fadeThrough(text, fn) { el.fade.textContent = text; el.fade.classList.add('on'); setTimeout(() => { fn(); setTimeout(() => el.fade.classList.remove('on'), 500); }, 650); }

/* ------------------------------------------------------------ camera */
const cam = { t: V3(0, 14, 0), d: 250, pol: 1.13, az: 0.45, zoom: 1, pan: V3(0, 0, 0), uaz: 0, upol: 0, ct: V3(0, 14, 0), cd: 250, cpol: 1.13, caz: 0.45, fast: 0 };
function camTo(x, y, z, d, pol, az) { cam.t.set(x, y, z); cam.d = d; cam.pol = pol; cam.az = az; cam.zoom = 1; cam.pan.set(0, 0, 0); cam.uaz = 0; cam.upol = 0; }
const vT = V3(0, 0, 0);
function updateCam(dt) {
  const k = 1 - Math.exp(-(cam.fast > 0 ? 30 : 5) * dt), wide = Math.max(1, 1.55 / camera.aspect); cam.fast -= dt;       // it follows the hand at once, and glides when the game moves it
  cam.ct.lerp(vT.copy(cam.t).add(cam.pan), k); cam.cd = lerp(cam.cd, cam.d * cam.zoom * wide, k);
  cam.cpol = lerp(cam.cpol, clamp(cam.pol + cam.upol, SB.on ? 0.03 : 0.1, SB.on ? 1.56 : 1.42), k); cam.caz = lerp(cam.caz, cam.az + cam.uaz, k);
  const s = Math.sin(cam.cpol);
  camera.position.set(cam.ct.x + cam.cd * s * Math.sin(cam.caz), cam.ct.y + cam.cd * Math.cos(cam.cpol), cam.ct.z + cam.cd * s * Math.cos(cam.caz)); camera.lookAt(cam.ct);
  const behind = camera.position.z < -56; if (behind !== cam.behind) { cam.behind = behind; for (const m of backWall) m.visible = !behind; }      // seen from the back, the wall would stand between you and the bench
}

/* ------------------------------------------------------------ small tween engine */
const tweens = [];
const tween = (dur, fn, done, delay) => tweens.push({ t: -(delay || 0), dur, fn, done });
const after = (sec, fn) => tween(sec, () => {}, fn);
function moveTo(obj, to, dur, done, arc, delay) { let from = null; tween(dur, k => { if (!from) from = obj.position.clone(); obj.position.lerpVectors(from, to, k); obj.position.y += Math.sin(k * Math.PI) * (arc || 0); }, done, delay); }
function updateTweens(dt) { for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; w.t += dt; if (w.t < 0) continue; const k = clamp(w.t / w.dur, 0, 1); w.fn(ease(k), k); if (k >= 1) { tweens.splice(i, 1); if (w.done) w.done(); } } }
