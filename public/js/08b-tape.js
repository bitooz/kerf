// Kerf · The tape measure at work: its hook caught on the first point, the blade run out to the pointer and the case in the hand there, printed in millimetres and inches all the way.
'use strict';
/* The model's blade is out 14 cm: the case's mouth at x = 0, the inside of the hook at x = 14. The tape in the hand is given its own copy of the shapes, and in that copy
   everything past x = 12.3 (the end of the blade, the hook and its rivets) is moved along x, so the hook stands as far from the mouth as is wanted and the steel between stretches.
   The printing is not the model's picture of 14 cm: a shader draws each mark from how far it is from the hook, so the figure at the mouth is the length the tag gives. */
const TAPE = { L: 14, moved: [], ink: null, dots: [] };
const TAPE_HOOK = 14, TAPE_MIN = 1.7;                       // the hook's inside face in the model; the shortest the blade goes, the hook against the mouth

function tapeDigits() {                                      // the figures 0 to 9 side by side, white on nothing, for the shader to pick from
  const c = document.createElement('canvas'), w = 40, h = 64; c.width = w * 10; c.height = h; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.font = 'bold 58px "Arial Narrow", "Helvetica Neue", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let i = 0; i < 10; i++) { x.save(); x.translate(i * w + w / 2, h / 2 + 3); x.fillText(String(i), 0, 0); x.restore(); }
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
function tapeInk(paint) {                                    // the printed face: the blade's own enamel with millimetres along one edge, sixteenths of an inch along the other
  const m = paint.clone(); m.name = 'tape_print'; m.map = m.normalMap = m.roughnessMap = m.metalnessMap = null; m.vertexColors = false; m.transparent = false; m.depthWrite = true;
  const dig = tapeDigits(); m.userData.L = { value: TAPE.L };
  m.onBeforeCompile = sh => {
    sh.uniforms.uL = m.userData.L; sh.uniforms.uDig = { value: dig };
    sh.vertexShader = 'uniform float uL;\nvarying vec2 vTp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vTp = vec2(uL - position.x, position.z);');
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
whenModels(() => {                                           // the tape in the hand gets shapes of its own, so the one in the chest and on the wall keep theirs
  const g = tools.tape; if (!g) return;
  for (const c of g.children) { if (!c.isMesh) continue; c.geometry = c.geometry.clone(); const pos = c.geometry.attributes.position, idx = [], x0 = [];
    for (let i = 0; i < pos.count; i++) if (pos.getX(i) > 12.3) { idx.push(i); x0.push(pos.getX(i)); }
    if (idx.length) TAPE.moved.push({ c, pos, idx, x0 });
    if (c.material.name === 'decal_tape') { const paint = MODEL.mats.find(m => m.name === 'paint_yellow'); if (paint) { c.material = TAPE.ink = tapeInk(paint); MODEL.mats.push(TAPE.ink); } } }
});
function tapeLen(L) {                                        // the hook this far from the mouth
  L = Math.max(TAPE_MIN, L); if (Math.abs(L - TAPE.L) < 1e-4) return; TAPE.L = L; if (TAPE.ink) TAPE.ink.userData.L.value = L;
  for (const o of TAPE.moved) { for (let k = 0; k < o.idx.length; k++) o.pos.setX(o.idx[k], o.x0[k] + L - TAPE_HOOK); o.pos.needsUpdate = true; o.c.geometry.computeBoundingSphere(); }
}
/* Laid from b to a: the hook on a, the blade straight to b, the case's mouth at b, standing on the face that looks along n. Set where it is at once (not eased there), or the hook would slide off its point. */
const TX = V3(0, 0, 0), TY = V3(0, 0, 0), TZ = V3(0, 0, 0), TQ = new THREE.Quaternion();
function tapeLay(a, b, n, rate) {
  TX.copy(a).sub(b); const L = TX.length(); if (L < 1e-4) TX.setFromMatrixColumn(camera.matrixWorld, 0); TX.normalize();
  TY.copy(n).addScaledVector(TX, -n.dot(TX)); if (TY.lengthSq() < 0.04) TY.set(0, 1, 0).addScaledVector(TX, -TX.y); if (TY.lengthSq() < 0.04) TY.setFromMatrixColumn(camera.matrixWorld, 1).addScaledVector(TX, -TX.dot(TY)); TY.normalize();
  TZ.crossVectors(TX, TY); TQ.setFromRotationMatrix(M4.makeBasis(TX, TY, TZ)); tapeLen(L);
  toolPose('tape', SV[5].copy(a).addScaledVector(TX, -TAPE.L), TQ, rate, a, TY); tools.tape.userData.fix = true;
}
function tapeHook(at, n) {                                   // nothing measured yet: the hook on the point, the case a little way back toward the left, its label to the viewer
  const r = TZ.setFromMatrixColumn(camera.matrixWorld, 0); r.addScaledVector(n, -r.dot(n)); if (r.lengthSq() < 0.01) r.set(1, 0, 0);
  tapeLay(at, SV[4].copy(at).addScaledVector(r.normalize(), -6), n, 30);
}

/* The points: where the measure starts, where it ends, and the place the next click would catch. Drawn over everything, a few pixels across wherever the view is. */
const dotGeo = new THREE.SphereGeometry(1, 14, 10);
for (const [c, o] of [[0xff6a4d, 1], [0xff6a4d, 1], [0xffffff, 0.85]]) { const d = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: o })); d.renderOrder = 21; d.visible = false; d.frustumCulled = false; scene.add(d); TAPE.dots.push(d); }
function dot(i, at) {
  const d = TAPE.dots[i]; if (!at) { d.visible = false; return; } d.visible = true; d.position.copy(at);
  d.scale.setScalar(Math.max(0.02, camera.position.distanceTo(at) * Math.tan(camera.fov * Math.PI / 360) * 2 / window.innerHeight * (i === 2 ? 5 : 6.5)));
}
