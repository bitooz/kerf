// Kerf · The measuring tools at work: hooked on the end of the part under the pointer, reading along it to the pointer in whole millimetres, and a click leaves a pencil line there.
'use strict';
/* As a carpenter uses one: the hook over the end of the part, the blade along the face the pointer is on (by its edge, if the face is wide enough), the case's mouth at the
   pointer. It reads from the hook, a whole millimetre at a time. Wood and steel are hard: the blade lies on the face, never in it (tapeLay can also take it over an edge).
   In the hand the model is split: the case (its own shapes, the blade and hook left out), the hook (cut from the model's steel), and the blade, a strip made afresh each frame
   along the path. The strip is printed by a shader from how far along it each point is, so the figure at the case's mouth is the reading. The whole model, blade out 14 cm,
   is kept for the tool's picture in the chest. Model: mouth at x = 0, base at y = 0, the blade 0.2 up, the inside of the hook at x = 14, its lip 0.64 below the base. */
const TAPE = { hook: null, blade: null, ink: null, dots: [], len: 0, N: 6 };

function tapeDigits() {                                      // the figures 0 to 9 side by side, white on nothing, for the shader to pick from
  const c = document.createElement('canvas'), w = 40, h = 64; c.width = w * 10; c.height = h; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.font = 'bold 58px "Arial Narrow", "Helvetica Neue", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let i = 0; i < 10; i++) x.fillText(String(i), i * w + w / 2, h / 2 + 3);
  const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t;
}
const TAPE_PRINT = `
uniform sampler2D uDig; varying vec2 vTp;
float tLine(float s, float step, float hw) {                 // a line at every multiple of step, hw half its width; it fades away when they come closer than a few pixels
  float fw = max(fwidth(s), 1e-5), d = abs(s - step * floor(s / step + 0.5));
  return clamp((max(hw, fw * 0.5) - d) / fw + 0.5, 0.0, 1.0) * clamp((step / fw - 3.0) / 3.0, 0.0, 1.0);
}
float tNum(float s, float t, float unit, float t0, float h, float w) {   // the count of units, printed across the place it marks
  float k = floor(s / unit + 0.5); if (k < 1.0) return 0.0;
  float n = k >= 100.0 ? 3.0 : k >= 10.0 ? 2.0 : 1.0, x = s - (k * unit - n * w * 0.5), i = floor(x / w), y = (t - t0) / h;
  if (x < 0.0 || i >= n || y < 0.0 || y > 1.0) return 0.0;
  float p = n - 1.0 - i, d = mod(floor((k + 0.5) / (p > 1.5 ? 100.0 : p > 0.5 ? 10.0 : 1.0)), 10.0);
  return texture2D(uDig, vec2((d + fract(x / w)) / 10.0, y)).a * clamp((w / max(fwidth(s), 1e-5) - 2.0) / 2.0, 0.0, 1.0);
}`;
function tapeInk(paint) {                                    // the blade: its enamel, with millimetres along one edge and sixteenths of an inch along the other. uv: (how far from the hook, across)
  const m = paint.clone(); m.name = 'tape_print'; m.map = m.normalMap = m.roughnessMap = m.metalnessMap = null; m.vertexColors = false; m.transparent = false; m.depthWrite = true; m.side = THREE.DoubleSide;
  const dig = tapeDigits();
  m.onBeforeCompile = sh => {
    sh.uniforms.uDig = { value: dig };
    sh.vertexShader = 'varying vec2 vTp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vTp = uv;');
    sh.fragmentShader = TAPE_PRINT + '\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { float s = vTp.x, t = vTp.y, e1 = t + 0.95, e2 = 0.95 - t, si = s / 2.54;
    float black = max(max(tLine(s, 0.1, 0.007) * step(e1, 0.2), tLine(s, 0.5, 0.009) * step(e1, 0.32)), tLine(s, 1.0, 0.013) * step(e1, 0.52));
    black = max(black, max(max(tLine(si, 0.0625, 0.0028) * step(e2, 0.13), tLine(si, 0.125, 0.003) * step(e2, 0.19)), max(tLine(si, 0.25, 0.0035) * step(e2, 0.25), max(tLine(si, 0.5, 0.004) * step(e2, 0.33), tLine(si, 1.0, 0.005) * step(e2, 0.52)))));
    black = max(black, tNum(s, t, 1.0, -0.38, 0.36, 0.15));
    float red = tNum(s, t, 2.54, 0.02, 0.36, 0.15);
    diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.03, 0.025, 0.02), black), vec3(0.5, 0.012, 0.008), red); }`);
  };
  m.customProgramCacheKey = () => 'tape_print'; return m;
}
function keepTris(geo, keep) {                               // the same shapes with only the triangles keep(xs) says yes to
  const g = geo.clone(), pos = g.attributes.position, I = geo.index.array, out = [];
  for (let i = 0; i < I.length; i += 3) if (keep(pos.getX(I[i]), pos.getX(I[i + 1]), pos.getX(I[i + 2]))) out.push(I[i], I[i + 1], I[i + 2]);
  g.setIndex(out); g.computeBoundingSphere(); return out.length ? g : null;
}
whenModels(() => {
  const g = tools.tape; if (!g) return; const whole = g.children.filter(c => c.isMesh);
  const hook = new THREE.Group(); hook.visible = false; scene.add(hook); TAPE.hook = hook;
  for (const c of whole) { c.userData.loose = true; c.visible = false;                                       // the whole model: for the picture in the chest only
    const cs = keepTris(c.geometry, (a, b, d) => Math.max(a, b, d) < 0); if (cs) { const m = new THREE.Mesh(cs, c.material); m.castShadow = c.castShadow; m.receiveShadow = true; g.add(m); }
    const hk = keepTris(c.geometry, (a, b, d) => Math.min(a, b, d) > 12.3); if (hk) { hk.translate(-14, 0, 0); hk.computeBoundingSphere(); const m = new THREE.Mesh(hk, c.material); m.castShadow = true; m.receiveShadow = true; hook.add(m); } }
  const paint = MODEL.mats.find(m => m.name === 'paint_yellow'); if (!paint) return; TAPE.ink = tapeInk(paint); MODEL.mats.push(TAPE.ink);
  const n = TAPE.N * 2, geo = new THREE.BufferGeometry(), idx = [];
  for (const [name, w] of [['position', 3], ['normal', 3], ['uv', 2]]) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * w), w).setUsage(THREE.DynamicDrawUsage));
  for (let i = 0; i < TAPE.N - 1; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); geo.setIndex(idx);
  const blade = TAPE.blade = new THREE.Mesh(geo, TAPE.ink); blade.frustumCulled = false; blade.castShadow = true; blade.receiveShadow = true; blade.visible = false; scene.add(blade);
});
const tapeHide = () => { if (TAPE.hook) TAPE.hook.visible = false; if (TAPE.blade) TAPE.blade.visible = false; };

/* ---------- where the measure is taken: along the part under the pointer, from its nearer end, in whole millimetres; and where a click leaves a pencil line */
const boxy = p => p && !p.gone && p.st.kind === 'box';
const TAPE_HW = 0.95; SB.tIn = '';                          // half the blade's width; a length being typed
const TL = V3(0, 0, 0), TW = V3(0, 0, 0), TQI = new THREE.Quaternion();
function inBox(p, w) { const l = p.mesh.worldToLocal(TL.copy(w)); return Math.abs(l.x) < p.hx && Math.abs(l.y) < p.hy && Math.abs(l.z) < p.hz; }
const wmm = cm => { const v = Math.round(cm * 100) / 10; return Number.isInteger(v) ? String(v) : v.toFixed(1); };   // a length in millimetres, no ".0" when it is whole
const sizeOf = p => p.st.kind === 'box' ? wmm(p.L) + ' × ' + wmm(p.hz * 2) + ' × ' + wmm(p.hy * 2) + ' mm' : wmm(p.L) + ' mm long, Ø' + wmm(p.hy * 2);
/* The aim: { p, sg: the end hooked (+1 the part's +x end), d: how far from the hook the mark is, x: where the mark is along the part, L: the part's length along the blade,
   a, b: the hook's spot and the mark's, each { pt, p, n } }. Or { p, end: true } when the pointer is on an end, where there is nothing to measure along. The hook stays on the end
   it caught until the pointer is well past the middle, so it does not hop from end to end. ← → (SB.fine, a distance here) set the reading a millimetre at a time. */
function tapeAim(pk) {
  const p = pk ? pk.object.userData.p : null; if (!p || p.gone) return null;
  const l = p.mesh.worldToLocal(TL.copy(pk.point)), nl = pickN(pk).clone().applyQuaternion(TQI.copy(p.mesh.quaternion).invert()), h = [p.hx, p.hy, p.hz], box = p.st.kind === 'box';
  const f = [0, 1, 2].reduce((a, i) => Math.abs(nl.getComponent(i)) > Math.abs(nl.getComponent(a)) ? i : a, 0); if (f === 0 && Math.abs(nl.x) > 0.7) return { p, end: true };
  const fine = SB.fine != null && SB.fineP === p && SB.tHook && SB.tHook.p === p, was = SB.tHook && SB.tHook.p === p ? SB.tHook.sg : 0;
  const sg = fine || (was && was * l.x > -0.15 * p.hx) ? was : l.x >= 0 ? 1 : -1; SB.tHook = { p, sg };
  // the line the blade lies on: along the edge of the face nearest the pointer if the face is wide enough, else down its middle; on a round part, through the pointer
  let Y = l.y, Z = l.z;
  if (!box) { const r = Math.hypot(l.y, l.z) || p.hy, k = (2 * r - Math.sqrt(Math.max(0, r * r - TAPE_HW * TAPE_HW))) / r; Y *= k; Z *= k; }   // a flat blade on a round part stands off it by the curve under its width
  else { const lat = f === 1 ? 2 : 1, room = h[lat] - TAPE_HW - 0.05, lv = room > 0.3 ? Math.sign(l.getComponent(lat) || 1) * room : 0, fc = Math.sign(nl.getComponent(f)) * h[f]; if (f === 1) { Y = fc; Z = lv; } else { Y = lv; Z = fc; } }
  const endAt = s => s * p.hx + (box ? Math.tan(s > 0 ? p.skR : p.skL) * Z : 0), ex = endAt(sg), L = sg * (ex - endAt(-sg)); if (L < 0.3) return { p, end: true };
  const d = clamp(Math.round((fine ? SB.fine : sg * (ex - l.x)) * 10) / 10, 0.1, Math.floor(L * 10 - 0.5) / 10), x = ex - sg * d;
  const n = (box ? V3(0, 0, 0).setComponent(f, Math.sign(nl.getComponent(f))) : V3(0, Y, Z).normalize()).applyQuaternion(p.mesh.quaternion);
  const at = u => p.mesh.localToWorld(V3(u, Y, Z));
  return { p, sg, d, x, ex, L, a: { pt: at(ex), p, n }, b: { pt: at(x), p, n } };
}
function tapeMark(a) {                                       // a pencil line across the part where the tape reads. Says whether it drew one
  if (!a || a.end || a.p.gone) return false;
  if (a.p.marks.some(m => !m.along && Math.abs(m.x - a.x) < 0.05)) { toast('There is a line there already.'); return false; }
  addMark(a.p, { x: a.x, w: TB.pencil.lw || 0.07 }); scratch(); return true;
}
function tapeKey(k, e) {                                     // a length typed while the tape is on a part, Enter to mark it; ← → a millimetre (with Shift, a centimetre). Says whether the key was the tape's
  const a = SB.tAim && !SB.tAim.end ? SB.tAim : null, last = SB.tLast && !SB.tLast.p.gone ? SB.tLast : null;
  if (/^[0-9]$/.test(k) && (SB.tIn || a)) { if (SB.tIn.length < 5) SB.tIn += k; return true; }
  if (SB.tIn && k === 'backspace') { SB.tIn = SB.tIn.slice(0, -1); return true; }
  if (SB.tIn && k === 'escape') { SB.tIn = ''; return true; }
  if (k === 'enter') {
    if (!SB.tIn) { if (a) tapeMark(a); return true; }
    const d = Number(SB.tIn) / 10; SB.tIn = ''; if (!last) return true;
    if (!(d > 0 && d < last.L)) { toast('This part is ' + wmm(last.L) + ' mm long there.'); return true; }
    SB.fine = d; SB.fineP = last.p; SB.tHook = { p: last.p, sg: last.sg }; tapeMark(Object.assign({}, last, { d, x: last.ex - last.sg * d })); return true;
  }
  if ((k === 'arrowleft' || k === 'arrowright') && a) { SB.fine = (SB.fine != null && SB.fineP === a.p ? SB.fine : a.d) + (k === 'arrowright' ? 1 : -1) * (e && e.shiftKey ? 1 : 0.1); SB.fineP = a.p; return true; }
  return false;
}

/* ---------- the blade's path */
function knee(s, T) {                                        // leaving s along its face toward T: where it comes to the face's edge, if T is lower than the face (else it can rise straight off it). {pt, out}
  if (!boxy(s.p) || s.n.dot(TW.copy(T).sub(s.pt)) > -0.05) return null;
  const p = s.p, h = [p.hx, p.hy, p.hz], A = p.mesh.worldToLocal(s.pt.clone()), Tl = p.mesh.worldToLocal(T.clone()), nl = s.n.clone().applyQuaternion(TQI.copy(p.mesh.quaternion).invert());
  const f = [0, 1, 2].reduce((a, i) => Math.abs(nl.getComponent(i)) > Math.abs(nl.getComponent(a)) ? i : a, 0); Tl.setComponent(f, A.getComponent(f)); const D = Tl.clone().sub(A);
  if (D.lengthSq() < 1e-8) { for (let i = 0; i < 3; i++) if (i !== f && Math.abs(A.getComponent(i)) > h[i] - 0.03) D.setComponent(i, Math.sign(A.getComponent(i))); if (D.lengthSq() < 1e-8) return null; D.multiplyScalar(1e-6); }
  let t = 1; for (let i = 0; i < 3; i++) { const d = D.getComponent(i); if (i === f || Math.abs(d) < 1e-9) continue; t = Math.min(t, Math.max(0, (Math.sign(d) * h[i] - A.getComponent(i)) / d)); }
  const E = A.addScaledVector(D, t); return { pt: p.mesh.localToWorld(E), out: D.normalize().applyQuaternion(p.mesh.quaternion) };
}
function tapePath(a, b) {                                    // the points the blade passes over, hook first, and its length along them
  const ka = knee(a, b.pt), kb = knee(b, ka ? ka.pt : a.pt), pts = [a.pt]; if (ka) pts.push(ka.pt); if (kb) pts.push(kb.pt); pts.push(b.pt);
  let len = 0; for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i - 1]); return { pts, ka, kb, len };
}
const flatTo = (v, n) => v.addScaledVector(n, -v.dot(n));   // laid into the plane that looks along n

/* Laid out from a (the hook) to b (the case's mouth). Everything is put where it goes at once, not eased there, or the hook would slide off its point. Gives the length it reads. */
const TX = V3(0, 0, 0), TY = V3(0, 0, 0), TZ = V3(0, 0, 0), TQ = new THREE.Quaternion(), TU = V3(0, 0, 0);
function tapeLay(a, b) {
  const P = tapePath(a, b), pts = P.pts, n = pts.length;
  // the case: on the face under b, its mouth at b, turned toward where the blade goes
  flatTo(TX.copy(pts[n - 2]).sub(b.pt), b.n); if (TX.lengthSq() < 1e-6) flatTo(TX.setFromMatrixColumn(camera.matrixWorld, 0).negate(), b.n); TX.normalize();
  TY.copy(b.n); TZ.crossVectors(TX, TY); TQ.setFromRotationMatrix(M4.makeBasis(TX, TY, TZ));
  const caseX = TX.clone(), mouth = n === 2 && P.len < 1.7 ? a.pt.clone().addScaledVector(caseX, -1.7) : b.pt;          // shorter than the hook, the blade cannot go back into the case: the hook stops at the mouth
  toolPose('tape', mouth, TQ, 1e4, mouth, b.n); tools.tape.userData.fix = true;
  // the hook: its lip over the edge if there is an edge there, otherwise resting on the face, the end of the blade lifted by it
  flatTo(TU.copy(pts[1]).sub(a.pt), a.n); if (TU.lengthSq() < 1e-6) TU.copy(caseX).negate(); TU.normalize();
  const lip = SV[4].copy(a.pt).addScaledVector(TU, -0.05).addScaledVector(a.n, -0.3), lift = boxy(a.p) ? (inBox(a.p, lip) ? 0.66 : 0) : 0.66;
  if (TAPE.hook) { TX.copy(TU).negate(); TY.copy(a.n); TZ.crossVectors(TX, TY); TAPE.hook.quaternion.setFromRotationMatrix(M4.makeBasis(TX, TY, TZ)); TAPE.hook.position.copy(a.pt).addScaledVector(a.n, lift); TAPE.hook.visible = true; }
  // the blade: hook, the edges it goes over (just clear of them), the mouth, and a little way into the case
  const Q = [a.pt.clone().addScaledVector(a.n, lift + 0.21)], S = [0], U = [a.n]; let s = 0;
  for (const [k, nn] of [[P.ka, a.n], [P.kb, b.n]]) if (k) { Q.push(k.pt.clone().addScaledVector(nn, 0.03).addScaledVector(k.out, 0.03)); U.push(nn); }
  for (let i = 1; i < n; i++) { s += pts[i].distanceTo(pts[i - 1]); if (i < n - 1) S.push(s); }
  Q.push(mouth.clone().addScaledVector(b.n, 0.21)); S.push(Math.max(P.len, mouth.distanceTo(a.pt))); U.push(b.n); Q.push(Q[Q.length - 1].clone().addScaledVector(caseX, -0.8)); S.push(S[S.length - 1] + 0.8); U.push(b.n);
  if (TAPE.blade) bladeStrip(Q, S, U);
  return TAPE.len = P.len;
}
function bladeStrip(Q, S, U) {                               // a strip 19 mm wide through the points Q, S how far along each is, U the way up there
  const g = TAPE.blade.geometry, pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, k = Math.min(Q.length, TAPE.N), d = V3(0, 0, 0), e = V3(0, 0, 0), c = V3(0, 0, 0), m = V3(0, 0, 0), prev = V3(0, 0, 0);
  for (let i = 0; i < TAPE.N; i++) { const j = Math.min(i, k - 1);
    d.set(0, 0, 0); if (j > 0) d.add(e.copy(Q[j]).sub(Q[j - 1]).normalize()); if (j < k - 1) d.add(e.copy(Q[j + 1]).sub(Q[j]).normalize()); d.normalize();
    c.crossVectors(d, U[j]); if (c.lengthSq() < 0.01) c.copy(prev); c.normalize(); if (i && c.dot(prev) < 0) c.negate(); prev.copy(c);
    m.crossVectors(c, d).normalize(); if (m.dot(U[j]) < 0) m.negate();
    pos.setXYZ(2 * i, Q[j].x - c.x * 0.95, Q[j].y - c.y * 0.95, Q[j].z - c.z * 0.95); pos.setXYZ(2 * i + 1, Q[j].x + c.x * 0.95, Q[j].y + c.y * 0.95, Q[j].z + c.z * 0.95);
    nor.setXYZ(2 * i, m.x, m.y, m.z); nor.setXYZ(2 * i + 1, m.x, m.y, m.z); uv.setXY(2 * i, S[j], -0.95); uv.setXY(2 * i + 1, S[j], 0.95); }
  pos.needsUpdate = nor.needsUpdate = uv.needsUpdate = true; TAPE.blade.visible = true;
}

/* The points: where the measure starts, where it ends, and the place the next click would catch. Drawn over everything, a few pixels across wherever the view is. */
const dotGeo = new THREE.SphereGeometry(1, 14, 10);
for (const [c, o] of [[0xff6a4d, 1], [0xff6a4d, 1], [0xffffff, 0.85]]) { const d = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: o })); d.renderOrder = 21; d.visible = false; d.frustumCulled = false; scene.add(d); TAPE.dots.push(d); }
function dot(i, at) {
  const d = TAPE.dots[i]; if (!at) { d.visible = false; return; } d.visible = true; d.position.copy(at);
  d.scale.setScalar(Math.max(0.02, camera.position.distanceTo(at) * Math.tan(camera.fov * Math.PI / 360) * 2 / window.innerHeight * (i === 2 ? 5 : 6.5)));
}
