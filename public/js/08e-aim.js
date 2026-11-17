// Kerf · Where the tool in the hand will work, and how: a sight on the wood for each kind of tool, drawn over the tool and everything else, so that a flywheel or a plane's body never hides it.
'use strict';
/* Each kind of tool marks the wood in its own way, and its sight shows that way, flat on the face where it will work, drawn over the tool and everything else so that a flywheel
   or a plane's body never hides it: the pencil a cross along the line it will draw, the saw its kerf across the face, the drill its hole and the plane its sole at their true size,
   a gouge or a brush the width of its stroke, the hammer the nail's head, the finishing brush a broad ring. Everything is drawn as short bars, a light line in a dark one so that it
   shows on pale pine and on walnut alike, the bars a few pixels thick however far off the view is. Sizes in px are on the screen; sizes in cm are the tool's own. */
const AIMN = 140, AIMS = [];
{
  const g = AIM.g = new THREE.Group(), mat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });   // not tone-mapped: the orange stays orange
  const dark = mat(0x16100b, 0.85), light = mat(0xfff4dc, 1), hot = mat(0xff5a2a, 1), sq = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < AIMN; i++) { const d = new THREE.Mesh(sq, dark), l = new THREE.Mesh(sq, light); d.renderOrder = 22; l.renderOrder = 23; d.frustumCulled = l.frustumCulled = false; g.add(d, l); AIMS.push([d, l]); }
  const dd = new THREE.Mesh(new THREE.CircleGeometry(1, 20), dark), dh = new THREE.Mesh(new THREE.CircleGeometry(1, 20), hot); dd.renderOrder = 22; dh.renderOrder = 23; g.add(dd, dh); AIM.dot = [dd, dh]; AIM.mats = [light, hot];
  g.visible = false; scene.add(g);
  ringPrev.material = mat(0xff6a4d, 0); ringPrev.material.visible = false;   // the drill's hole is drawn by its sight now
}
function aimAt(at, n, u) { AIM.on = true; AIM.at.copy(at); AIM.n.copy(n); AIM.u = u ? (AIM.u || V3(0, 0, 0)).copy(u) : null; AIM.span = null; }
function aimSaw(p, x, a, rip, pt, e) {                       // where the blade will first touch: on the face it goes in by, on the line, as near the pointer as the line allows. Its kerf runs the width of the face
  if (typeof e === 'number') e = V3(0, e, 0);
  if (rip === 'down') { const { B, O, hb } = sawFrame(p, x, a, rip, e), tb = clamp(VB.copy(p.mesh.worldToLocal(VA.copy(pt))).sub(O).dot(B), -hb, hb);      // down a stood part: on its top, along the line
    aimAt(p.mesh.localToWorld(O.addScaledVector(B, tb).addScaledVector(e, sawHalf(p, e))), e.clone().applyQuaternion(p.mesh.quaternion), B.applyQuaternion(p.mesh.quaternion)); AIM.span = [-hb - tb, hb - tb]; return; }
  const l = p.mesh.worldToLocal(VA.copy(pt)), round = p.st.kind !== 'box', N = rip ? ripN(p, e) : V3(Math.cos(a), 0, -Math.sin(a)), B = V3(0, 0, 0).crossVectors(N, e).normalize();
  const O = rip ? N.multiplyScalar(x) : V3(x, 0, 0), hb = rip ? p.hx : sawHalf(p, V3(0, B.y, B.z).normalize()) / Math.cos(a), tb = round && !rip ? 0 : clamp(VB.copy(l).sub(O).dot(B), -hb, hb);
  const at = O.addScaledVector(B, tb).addScaledVector(e, round && rip ? Math.sqrt(Math.max(0, p.hy * p.hy - x * x)) : sawHalf(p, e));      // along a dowel off its middle, the top is lower aimAt(p.mesh.localToWorld(at), e.clone().applyQuaternion(p.mesh.quaternion), B.applyQuaternion(p.mesh.quaternion));
  AIM.span = round && !rip ? [-0.3, 0.3] : [-hb - tb, hb - tb];                                                                // from edge to edge of the face, along the line
}
function aimDrill(g) { aimAt(g.p.mesh.localToWorld(VA.set(g.l[0], g.l[1], g.l[2])), VB.copy(AXV[g.ax]).multiplyScalar(g.sg).applyQuaternion(g.p.mesh.quaternion)); }
const AQ = new THREE.Quaternion(), AZ = V3(0, 0, 1), AX = V3(0, 0, 0), AY = V3(0, 0, 0), AM = new THREE.Matrix4();
const PLANESOLE = { no4: [25, 6.3], kanna: [27.5, 8.5], baozi: [30, 6], block: [11, 6.8], shave: [2, 5.5], nankin: [1.5, 4.5] };     // the sole on the wood, along the grain by across it, cm, from the models: a spokeshave's is short and wide, its blade across the stroke
function aimShape(t, k) {                                    // the bars of this tool's sight: [x0, y0, x1, y1] in cm on the face, x along AIM's direction; and whether it has a dot in the middle
  const S = [], P = v => v * k, bar = (a, b, c, d) => S.push([a, b, c, d]);
  const ring = (r, n) => { n = n || 28; for (let i = 0; i < n; i++) { const a0 = i / n * 2 * Math.PI, a1 = (i + 1) / n * 2 * Math.PI; bar(r * Math.cos(a0), r * Math.sin(a0), r * Math.cos(a1), r * Math.sin(a1)); } };
  const dashed = (r, n) => { for (let i = 0; i < n; i++) { const a0 = (i + 0.2) / n * 2 * Math.PI, a1 = (i + 0.8) / n * 2 * Math.PI; for (let j = 0; j < 3; j++) { const b0 = a0 + (a1 - a0) * j / 3, b1 = a0 + (a1 - a0) * (j + 1) / 3; bar(r * Math.cos(b0), r * Math.sin(b0), r * Math.cos(b1), r * Math.sin(b1)); } } };
  const ticks = (r0, r1) => { for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; bar(r0 * Math.cos(a), r0 * Math.sin(a), r1 * Math.cos(a), r1 * Math.sin(a)); } };
  const rect = (L, W) => { bar(-L / 2, -W / 2, L / 2, -W / 2); bar(L / 2, -W / 2, L / 2, W / 2); bar(L / 2, W / 2, -L / 2, W / 2); bar(-L / 2, W / 2, -L / 2, -W / 2); };
  const kd = t.kind;
  if (kd === 'mark') { bar(-P(44), 0, -P(7), 0); bar(P(7), 0, P(44), 0); bar(0, -P(8), 0, P(8)); return [S, true, true]; }     // in orange: it lies along the square's steel edge, where a light line is lost                                    // a cross with its long arms along the line it draws
  if (kd === 'saw') { const sp = AIM.span || [-P(30), P(30)], w = Math.max(t.kerf / 2, P(2.5)); bar(sp[0], -w, sp[1], -w); bar(sp[0], w, sp[1], w); bar(sp[0], -w - P(5), sp[0], w + P(5)); bar(sp[1], -w - P(5), sp[1], w + P(5)); return [S, true]; }   // the kerf, across the face from edge to edge
  if (kd === 'tslot') { const c = tslotCutter(t), R = Math.max(c.R, P(8)); ring(R); ring(Math.max(c.r, P(4)), 16); return [S, true]; }                                  // the head, and the shank inside it
  if (kd === 'drill') { const r = Math.max(t.bits[bitI(t)] / 2, P(6)); ring(r); ticks(r + P(3), r + P(10)); return [S, true]; }                         // the hole at its size
  if (kd === 'carve' || kd === 'paint' || kd === 'letters') { const r = Math.max(t.sizes[sizeI(t)] / 2, P(3)); ring(r, 20); return [S, r > P(5)]; }    // the width of the stroke
  if (kd === 'plane' || kd === 'sand' || kd === 'shave') { const f = PLANESOLE[t.id] || [10, 5]; rect(f[0], f[1]); bar(-P(5), 0, P(5), 0); bar(0, -P(5), 0, P(5)); return [S, false]; }   // the sole on the wood, along the grain
  if (kd === 'nail') { const r = Math.max(0.35, P(4)); ring(r, 16); ticks(r + P(4), r + P(14)); return [S, true]; }                                     // the nail's head, in a target
  if (kd === 'chisel') { const e = Math.max(1.2, P(10)); bar(-e / 2, 0, e / 2, 0); bar(-e / 2, -P(4), -e / 2, P(4)); bar(e / 2, -P(4), e / 2, P(4)); return [S, true]; }    // the cutting edge
  if (kd === 'rasp') { const L = Math.min(t.len || 3, 12); bar(-L / 2, 0, L / 2, 0); bar(-L / 2, -P(5), -L / 2, P(5)); bar(L / 2, -P(5), L / 2, P(5)); return [S, false]; }   // the stretch it takes off the corner
  if (kd === 'brush') { dashed(P(20), 10); return [S, true]; }                                                                                         // the finish goes over the whole part
  if (kd === 'glue') { ring(P(9), 18); bar(0, P(9), 0, P(16)); return [S, true]; }
  if (kd === 'dist') { ring(P(7), 16); return [S, true]; }
  ring(P(12)); ticks(P(15), P(22)); return [S, true];                                                                                                   // the mallet, and anything else: a plain sight
}
function aimFrame(show, t, p) {
  const g = AIM.g; if (!g) return; g.visible = !!show && AIM.on && !!t; if (!g.visible) return;
  const k = camera.position.distanceTo(AIM.at) * Math.tan(camera.fov * Math.PI / 360) * 2 / window.innerHeight;     // a pixel, in centimetres, where the sight is
  AX.copy(AIM.u || (p ? VA.set(1, 0, 0).applyQuaternion(p.mesh.quaternion) : VA.setFromMatrixColumn(camera.matrixWorld, 0))); AX.addScaledVector(AIM.n, -AX.dot(AIM.n));   // which way the sight's x runs: as it was given, else along the grain
  if (AX.lengthSq() < 0.01 && p) { AX.set(0, 0, 1).applyQuaternion(p.mesh.quaternion); AX.addScaledVector(AIM.n, -AX.dot(AIM.n)); } if (AX.lengthSq() < 0.01) AX.set(AIM.n.y, AIM.n.z, AIM.n.x).cross(AIM.n);
  AX.normalize(); AY.crossVectors(AIM.n, AX); g.quaternion.setFromRotationMatrix(AM.makeBasis(AX, AY, AIM.n)); g.position.copy(AIM.at).addScaledVector(AIM.n, 0.02); g.scale.setScalar(1);
  const [S, dot, hot] = aimShape(t, k), lm = AIM.mats[hot ? 1 : 0];
  for (let i = 0; i < AIMN; i++) { const [d, l] = AIMS[i], s = S[i]; d.visible = l.visible = !!s; if (!s) continue; l.material = lm;
    const dx = s[2] - s[0], dy = s[3] - s[1], L = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    for (const [m, w] of [[d, 4.4 * k], [l, 2 * k]]) { m.position.set((s[0] + s[2]) / 2, (s[1] + s[3]) / 2, 0); m.rotation.set(0, 0, a); m.scale.set(L + w, w, 1); } }
  AIM.dot[0].visible = AIM.dot[1].visible = dot; AIM.dot[0].scale.setScalar(2.6 * k); AIM.dot[1].scale.setScalar(1.6 * k);
}
/* The part or piece picked out with the hand pulses a deeper amber than the rest, so that it is plain which one the keys and the buttons below will move. A box of thin lines round it was
   not enough to see on pale wood, and light added to pale wood only washes out: its own colour is darkened toward amber instead, and given back by applyLook when it is let go. */
let GLOW = []; const GT = new THREE.Color();
function selGlow(ps) {
  for (const p of GLOW) if (!ps.includes(p) && !p.gone) applyLook(p);
  const k = 0.5 + 0.5 * Math.sin(performance.now() / 260); GT.setRGB(1, 0.78 - 0.1 * k, 0.45 - 0.15 * k);      // a slow pulse: the eye finds what moves
  for (const p of ps) { applyLook(p); p.long.color.multiply(GT); p.end.color.multiply(GT); } GLOW = ps.slice();
}
