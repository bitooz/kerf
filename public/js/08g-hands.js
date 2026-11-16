// Kerf · The hands: the right one round the tool's handle, the left holding the work clear of the blade, and an arm from each back to the body.
'use strict';
/* First principles: whoever works at the bench has two hands and two arms, and they are fixed to a body that stands at the bench. A tool is held
   by its handle, in a fist, a pencil grip or under a flat palm (models/hands.py makes each); the forearm runs back from the wrist toward the
   shoulder, and the other hand holds the work down where the tool is not. So a tool held in a way no hand could hold it shows as a wrist bent
   back on itself (HANDS.bend, in degrees, for the checks), and a hand in the blade's way shows too.
   The hands follow the tool as drawn, after it has eased toward where it is going (02-lesson.js, end of update), so they never trail it. */
const HMETA = { fist: { at: V3(0, -2.95, 7.55), ax: V3(0.9135, 0, 0.4067) },              // from HANDMETA (models/hands.py): the handle in the fist, its index end along ax
  pen: { at: V3(2.166, -6.972, 11.43), ax: V3(0.1706, 0.9363, -0.3069) },                // the pencil between thumb and finger, ax from its point back toward its end
  low: -3.25, palm: 5.5 };                                                                 // how far below the wrist the flat hand reaches, and where along it the middle of the palm is
const ARM = { fore: 26, upper: 29, shoulder: 17 };
const HANDS = { on: true, ready: false, R: null, L: null, bend: [0, 0], low: [false, false] };      // bend: each wrist's bend, degrees; low: its elbow is below the bench top
try { HANDS.on = localStorage.getItem('mt-hands') !== '0'; } catch (e) {}
const HV = [0, 1, 2, 3, 4, 5, 6, 7].map(() => V3(0, 0, 0)), HQ1 = new THREE.Quaternion(), HMX = new THREE.Matrix4(), HMY = new THREE.Matrix4(), HRAY = new THREE.Raycaster(), HH = V3(0, 0, 0);

/* ---------- how each tool is held: [hand, grip, where, which way] in the tool's own frame. A fist: the middle of the handle, and its axis
   toward the index finger (the business end). A pencil grip: the point it is held at, and the way back along it. A flat hand: the point under
   the middle of the palm, the way the palm faces down onto, and the way the fingers point (null: away from you). What is not listed is
   worked out from the model: its handle is the wood, cord, rubber or horn of it, and a fist closes round the middle of that, along its length. */
const PENHELD = { pencil: 1, shirabiki: 1, flat: 1, roundb: 1, liner: 1, maobi: 1, vtool: 1, maruto: 1, kedao: 1, pyro: 1, kiridashi: 1, letters: 1 };
const GRIPAT = {
  saw: [['R', 'fist', [0, 6.8, 33.7], [0, 0.97, -0.25]]],                                                          // through the closed handle, the index along the blade
  no4: [['R', 'fist', [-8.4, 6.6, 0], [0.25, 0.97, 0]], ['L', 'flat', [8.5, 7.3, 0], [0, 1, 0], null]],       // the tote, and the palm on the knob
  kanna: [['R', 'flat', [-8.5, 4.1, 0], [0, 1, 0], null], ['L', 'flat', [9.5, 4.1, 0], [0, 1, 0], null]],
  baozi: [['R', 'fist', [-3.6, 3.15, 6.6], [0, 0, -1]], ['L', 'fist', [-3.6, 3.15, -6.6], [0, 0, 1]]],            // both fists on the cross handle, thumbs in
  block: [['R', 'flat', [0, 3.5, 0], [0, 1, 0], null]],
  shave: [['R', 'fist', [-1.2, 1.6, 9.5], [0, 0, -1]], ['L', 'fist', [-1.2, 1.6, -9.5], [0, 0, 1]]],
  nankin: [['R', 'fist', [0, 0.9, 11.5], [0, 0, -1]], ['L', 'fist', [0, 0.9, -11.5], [0, 0, 1]]],
  sashigane: [['R', 'flat', [12, 0.1, 1.6], [0, 1, 0], null]], rulet: [['R', 'flat', [-30, 0.1, 0], [0, 1, 0], null]], luban: [['R', 'flat', [10, 0.6, 0], [0, 1, 0], null]],
  trysquare: [['R', 'fist', [5, -6, 0], [0, 1, 0]]],
  drill: [['R', 'fist', [8.2, 21.9, 0], [-1, -0.12, 0]], ['L', 'flat', [0, 27.2, 0], [0, 1, 0], null]],                   // the pistol grip, the index on the trigger; the other palm on the back of the motor
  brace: [['R', 'fist', [7.8, 22.8, 0], [0, 1, 0]], ['L', 'flat', [0, 33.6, 0], [0, 1, 0], null]],                         // the sweep in the fist, the palm pressing on the head
  frame: [['R', 'fist', [0, 7.5, 31.2], [0, -1, 0]]],                                                                    // the arm, low, just over the blade
  drawknife: [['R', 'fist', [6.4, 1.2, 15.9], [-1, 0, 0]], ['L', 'fist', [6.4, 1.2, -15.9], [-1, 0, 0]]]                 // a handle in each fist
};
const MATGRIP = { mallet: /hand/, hammer: /hickory/, genno: /^wood_oak/, tape: /^(rubber|plastic_black)/, glue: /^plastic_white/, caliper: /decal_caliper/, modou: /^wood/, zhuding: /^wood_rose/ };
const GRIPS = {};
function gripOf(m) {
  if (GRIPS[m]) return GRIPS[m]; const v = a => a && V3(a[0], a[1], a[2]);
  if (GRIPAT[m]) return GRIPS[m] = GRIPAT[m].map(([h, k, at, a, f]) => ({ h, k, at: v(at), ax: v(a).normalize(), f: f && v(f) }));
  const pen = !!PENHELD[m], re = MATGRIP[m] || /^(wood|rubber|cord|rattan|horn|bamboo|cork|plastic_black)/, pts = [];
  for (const p of MODEL.tools[m] || []) { if (p.bit || !pen && !re.test(p.mat.name)) continue; const a = p.geo.attributes.position, s = Math.max(1, Math.floor(a.count / 1500)); for (let i = 0; i < a.count; i += s) pts.push(V3(a.getX(i), a.getY(i), a.getZ(i))); }
  if (!pts.length) for (const p of MODEL.tools[m] || []) { if (p.bit) continue; const a = p.geo.attributes.position; for (let i = 0; i < a.count; i += 8) pts.push(V3(a.getX(i), a.getY(i), a.getZ(i))); }
  if (!pts.length) return GRIPS[m] = [];
  const c = pts.reduce((s, q) => s.add(q), V3(0, 0, 0)).multiplyScalar(1 / pts.length), C = [0, 0, 0, 0, 0, 0, 0, 0, 0];            // the longest way through the handle
  for (const q of pts) { const d = [q.x - c.x, q.y - c.y, q.z - c.z]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] += d[i] * d[j]; }
  let ax = V3(1, 1, 1); for (let n = 0; n < 40; n++) ax.set(C[0] * ax.x + C[1] * ax.y + C[2] * ax.z, C[3] * ax.x + C[4] * ax.y + C[5] * ax.z, C[6] * ax.x + C[7] * ax.y + C[8] * ax.z).normalize();
  if (pen) { if (ax.dot(c) < 0) ax.negate(); const len = Math.max(...pts.map(q => q.dot(ax))); return GRIPS[m] = [{ h: 'R', k: 'pen', at: ax.clone().multiplyScalar(clamp(len * 0.16, 1.8, 3.6)), ax }]; }
  if (ax.dot(c) > 0) ax.negate();                                                                                                       // toward the working end, where the tool's origin is
  return GRIPS[m] = [{ h: 'R', k: 'fist', at: c, ax }];
}

/* ---------- the two arms: a hand for each grip (only one shown), and the sleeve of the forearm, which fades out toward the elbow */
function mkArm(side) {
  const a = { side, poses: {}, sleeve: dress('sleeve'), pose: null, W: V3(0, 0, 0), E: V3(0, 0, 0), S: V3(0, 0, 0), R: new THREE.Matrix4(), tp: null, seen: false };
  for (const k of ['fist', 'pen', 'flat', 'open']) { const g = dress('hand_' + k); g.scale.x = side; g.visible = false; g.matrixAutoUpdate = false; scene.add(g); a.poses[k] = g; }
  a.sleeve.scale.x = side; a.sleeve.visible = false; a.sleeve.matrixAutoUpdate = false; scene.add(a.sleeve); return a;
}
const handObjs = () => HANDS.ready ? [HANDS.R, HANDS.L].flatMap(a => [...Object.values(a.poses), a.sleeve]) : [];    // for whatever takes a picture of the work alone
whenModels(() => {
  if (!MODEL.tools.hand_fist) return;
  for (const m of MODEL.mats) if (m.name === 'sleeve') { m.transparent = true; m.onBeforeCompile = sh => {            // the sleeve fades out toward the elbow: the body behind it is not drawn
      sh.vertexShader = 'varying float vArmZ;\nvarying float vArmD;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvArmZ = position.z; vArmD = -mvPosition.z;');
      sh.fragmentShader = 'varying float vArmZ;\nvarying float vArmD;\n' + sh.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= smoothstep(-26.0, -17.0, vArmZ) * smoothstep(14.0, 34.0, vArmD);'); }; }   // and close to your eye, so that your own arm does not fill the view
    else if (m.name === 'skin' || m.name === 'nail') { if (m.name === 'skin') m.emissive = new THREE.Color(0.045, 0.012, 0.004);   // light coming back out through the skin: its shadows are warm, not grey
      m.transparent = true; m.onBeforeCompile = sh => {                                                                  // a hand almost at your eye is see-through, so that it does not blind the view
        sh.vertexShader = 'varying float vArmD;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvArmD = -mvPosition.z;');
        sh.fragmentShader = 'varying float vArmD;\n' + sh.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= smoothstep(5.0, 15.0, vArmD);'); }; }
  HANDS.R = mkArm(1); HANDS.L = mkArm(-1); HANDS.ready = true;
});
function toggleHands() { HANDS.on = !HANDS.on; try { localStorage.setItem('mt-hands', HANDS.on ? '1' : '0'); } catch (e) {} toast(HANDS.on ? 'Your hands are shown (Y hides them).' : 'Hands hidden (Y shows them).'); }

/* The hand put round a handle: its grip (fist or pencil) on the handle's axis, the index end toward the business end, and turned about that
   axis so that the wrist lies toward the shoulder, as a hand turns on a handle to suit the arm. */
function gripHand(a, k, at, ax) {
  const hm = HMETA[k], s = a.side, ga = HV[0].copy(hm.at), gx = HV[1].copy(hm.ax); ga.x *= s; gx.x *= s;
  const uh = HV[2].copy(ga).negate(); uh.addScaledVector(gx, -uh.dot(gx)).normalize();                         // from the handle to the wrist, in the hand
  const uw = HV[3].copy(a.S).sub(at); uw.addScaledVector(ax, -uw.dot(ax)); if (uw.lengthSq() < 1e-4) uw.set(0, 1, 0).addScaledVector(ax, -ax.y); uw.normalize();
  HMX.makeBasis(gx, uh, HV[4].crossVectors(gx, uh)); HMY.makeBasis(ax, uw, HV[5].crossVectors(ax, uw)); a.R.multiplyMatrices(HMY, HMX.transpose());
  a.W.copy(ga).applyMatrix4(a.R).negate().add(at); handShow(a, k);
}
function flatHand(a, at, n, f, lift) {                                                                            // palm down on a face that looks along n, the fingers along f
  const z = HV[0].copy(f).addScaledVector(n, -f.dot(n)).normalize(), x = HV[1].crossVectors(n, z); a.R.makeBasis(x, n, z);
  a.W.set(0, HMETA.low - (lift || 0), HMETA.palm).applyMatrix4(a.R).negate().add(at); handShow(a, lift > 1.5 ? 'open' : 'flat');
}
function handShow(a, k) { a.pose = k; for (const n in a.poses) a.poses[n].visible = false; const g = a.poses[k]; g.visible = true; g.matrix.copy(a.R).setPosition(a.W).scale(VM.set(a.side, 1, 1)); g.matrixWorldNeedsUpdate = true; a.seen = true; }

/* The arm: shoulder, elbow, wrist. The elbow goes where the forearm would carry on straight out of the hand, as far as the two bones allow;
   a shoulder further off than the arm can reach comes forward (they lean over the bench). The bend at the wrist is what is left over. */
function armTo(a) {
  const W = a.W, S = a.S, L1 = ARM.fore, L2 = ARM.upper, d0 = W.distanceTo(S), dmax = (L1 + L2) * 0.96;
  if (d0 > dmax) S.sub(W).multiplyScalar(dmax / d0).add(W); const d = Math.max(W.distanceTo(S), Math.abs(L1 - L2) + 1);
  const n = HV[0].copy(S).sub(W).normalize(), k = (L1 * L1 - L2 * L2 + d * d) / (2 * d), r = Math.sqrt(Math.max(0, L1 * L1 - k * k)), c = HV[1].copy(W).addScaledVector(n, k);
  const hz = HV[2].setFromMatrixColumn(a.R, 2), e0 = HV[3].copy(W).addScaledVector(hz, -L1).sub(c); e0.addScaledVector(n, -e0.dot(n));
  if (e0.lengthSq() < 1e-4) e0.set(0, -1, 0).addScaledVector(n, n.y); a.E.copy(c).addScaledVector(e0.normalize(), r);
  if (benchHit(a.E)) {                                                                                                   // an elbow does not go down into the bench: it swings up round the line from wrist to shoulder, as little as will clear it
    const v = HV[6].crossVectors(n, e0); for (let k = 1; k <= 12; k++) for (const sg of [1, -1]) { const t = sg * k * Math.PI / 12; HV[7].copy(c).addScaledVector(e0, r * Math.cos(t)).addScaledVector(v, r * Math.sin(t)); if (!benchHit(HV[7])) { a.E.copy(HV[7]); k = 99; break; } } }
  const fz = HV[4].copy(W).sub(a.E).normalize(), i = a.side > 0 ? 0 : 1; HANDS.bend[i] = Math.round(Math.acos(clamp(fz.dot(hz), -1, 1)) * 180 / Math.PI); HANDS.low[i] = benchHit(a.E);
  const fy = HV[5].setFromMatrixColumn(a.R, 1); fy.addScaledVector(fz, -fy.dot(fz)); if (fy.lengthSq() < 1e-4) fy.set(0, 1, 0); fy.normalize();
  HMX.makeBasis(HV[6].crossVectors(fy, fz), fy, fz).setPosition(W).scale(VM.set(a.side, 1, 1)); a.sleeve.matrix.copy(HMX); a.sleeve.matrixWorldNeedsUpdate = true; a.sleeve.visible = true;
}

const benchHit = v => v.y < 1 && Math.abs(v.x) < 116 && Math.abs(v.z) < 43;                                         // a point inside the bench, or within a centimetre of its top
/* Where the body is: standing at the bench on your side of the work, as far back as the arms are long, the shoulders a span below your eyes;
   when you crouch to look along the bench, they come down with you, and the arms come up to the work from below the view, not across it. */
function shoulders(at) {
  const h = HH.copy(at).sub(camera.position); h.y = 0; const hd = h.length(); if (hd < 1e-3) h.set(0, 0, -1); else h.multiplyScalar(1 / hd);
  const right = HV[1].set(-h.z, 0, h.x), D = clamp(hd - 6, 16, 40), y = clamp(camera.position.y - 24, at.y + 2, at.y + 44);
  HANDS.R.S.copy(at).addScaledVector(h, -D).addScaledVector(right, ARM.shoulder); HANDS.R.S.y = y;
  HANDS.L.S.copy(at).addScaledVector(h, -D).addScaledVector(right, -ARM.shoulder); HANDS.L.S.y = y;
  return h;
}

/* The other hand holds the work down: flat on the part, a hand's breadth to the left of where the tool works and never over the line,
   or on the bench beside it when the part is too small to hold. f: the way the fingers point. */
function holdWork(a, p, w, h, lineDir) {                                                                             // lineDir: the line a saw is on, which the hand keeps clear of
  if (a.tp && a.tpOn === p && planted(a, w, h, lineDir)) { flatHand(a, a.tp, a.tpN, a.tpF, 0); return true; }            // a hand holding the work stays put while the tool moves, until the tool comes too near it or goes out of its reach
  const left = HV[2].set(h.z, 0, -h.x);
  if (lineDir) { const s = left.dot(lineDir); left.addScaledVector(lineDir, -s); if (left.lengthSq() < 1e-4) left.set(h.z, 0, -h.x); left.normalize(); }                        // straight across the line, on the left of it
  let got = null;
  for (const off of [14, 11, 8]) {
    HRAY.set(HV[3].copy(w).addScaledVector(left, off).setY(w.y + 60), HV[4].set(0, -1, 0)); const hit = HRAY.intersectObjects(SB.meshes, false)[0];
    if (hit) { const n = HV[5].copy(hit.face.normal).applyQuaternion(hit.object.quaternion); if (n.y > 0.7 && (hit.object.userData.p === p || off === 8)) { got = [hit.point, n]; break; } }
    else if (Math.abs(HV[3].x) < 112 && Math.abs(HV[3].z) < 40) { got = [HV[3].setY(0), AXV[1]]; break; }
  }
  if (!got) { a.tp = null; return false; }
  const f = lineDir ? HV[6].copy(lineDir).multiplyScalar(lineDir.dot(h) < 0 ? -1 : 1) : HV[6].copy(h).applyAxisAngle(AXV[1], -0.35);   // beside a saw the fingers lie along the line, not turned in toward the blade
  if (!a.tp) { a.tp = got[0].clone(); a.tpN = got[1].clone(); a.tpF = f.clone(); } else { a.tp.lerp(got[0], 0.25); a.tpN.copy(got[1]); a.tpF.lerp(f, 0.25).normalize(); }   // it goes there, it does not jump
  a.tpOn = a.tp.distanceTo(got[0]) < 0.5 ? p : null; flatHand(a, a.tp, a.tpN, a.tpF, 0); return true;
}
function planted(a, w, h, lineDir) {                                                                                 // is the hand still where it can stay? Not once you have walked round: then it is put down afresh
  if (a.tpF.dot(h) < 0.55 || a.tp.distanceTo(a.S) > (ARM.fore + ARM.upper) * 0.9) return false;
  const d = HV[0].copy(a.tp).sub(w); d.y = 0; const r = d.length(); if (r < 7 || r > 26) return false;
  if (lineDir) { const across = Math.abs(d.x * lineDir.z - d.z * lineDir.x); if (across < 7) return false; }
  return true;
}

/* ---------- every frame, after the tools have moved */
function handsFrame() {
  if (!HANDS.ready) return; for (const a of [HANDS.R, HANDS.L]) { a.seen = false; }
  if (HANDS.on && SB.on) handsWork();
  for (const a of [HANDS.R, HANDS.L]) if (!a.seen) { for (const n in a.poses) a.poses[n].visible = false; a.sleeve.visible = false; a.tp = null; HANDS.bend[a.side > 0 ? 0 : 1] = 0; HANDS.low[a.side > 0 ? 0 : 1] = false; } else armTo(a);
}
function handsWork() {
  const t = tool(), k = t.kind, R = HANDS.R, L = HANDS.L;
  if (k === 'hand') {                                                                                                   // the bare hand: over what it points at, pressing on what it slides
    const d = SB.drag; let at = null, lift = 4;
    if (d && !d.p.gone) { at = HV[7].copy(d.p.mesh.position).sub(d.off); at.y = d.y; lift = 0; } else if (S.hover && sbPick()) at = HV[7].copy(S.hover);
    if (!at) return; const h = shoulders(at); flatHand(R, at, AXV[1], h, lift); return;
  }
  const g = tools[t.m]; if (!g || !g.visible || !MODEL.tools[t.m]) return; g.updateMatrixWorld(true);
  const specs = gripOf(t.m), u = g.userData, w = AIM.on ? AIM.at : u.w || g.position;
  const at0 = specs.length ? HV[7].copy(specs[0].at).applyMatrix4(g.matrixWorld) : g.position; const h = shoulders(at0);
  let leftUsed = false;
  for (const s of specs) {
    const a = s.h === 'R' ? R : L, at = V3(0, 0, 0).copy(s.at).applyMatrix4(g.matrixWorld), ax = V3(0, 0, 0).copy(s.ax).transformDirection(g.matrixWorld);
    if (s.k === 'flat') flatHand(a, at, ax, s.f ? V3(0, 0, 0).copy(s.f).transformDirection(g.matrixWorld) : h, 0); else gripHand(a, s.k, at, ax);
    if (a === L) leftUsed = true;
  }
  if (leftUsed) return; const p = workPart(), line = k === 'saw' ? V3(0, 0, 1).transformDirection(g.matrixWorld).setY(0) : null;     // a saw's blade runs along its own Z
  if (line && line.lengthSq() > 1e-4) line.normalize(); if (p) holdWork(L, p, w, h, line && line.lengthSq() > 0.5 ? line : null); else L.tp = null;
}
function workPart() {
  const c = SB.cut || SB.drill || SB.chop || SB.fret || SB.rasp || SB.nailing; if (c && c.p && !c.p.gone) return c.p;
  if (!AIM.on) return null; const pk = sbPick(); return pk ? pk.object.userData.p : null;
}

/* A pencil, a brush, a gouge, a glue bottle is held leaning back toward the hand, its end toward the shoulder, whichever way you look from.
   The models lean their end toward their own +X: this is the turn about the face's normal n (as toolOn takes it) that brings that toward
   the right shoulder, a little to the right of straight back toward you. */
const HYQ = new THREE.Quaternion();
function handYaw(at, n) {
  const h = HV[0].copy(at).sub(camera.position); h.y = 0; if (h.lengthSq() < 1e-6) h.set(0, 0, -1); h.normalize();
  const d = HV[1].set(-h.x * 0.8 - h.z * 0.6, 0, -h.z * 0.8 + h.x * 0.6); HYQ.setFromUnitVectors(AXV[1], n).invert(); d.applyQuaternion(HYQ);
  return Math.atan2(-d.z, d.x);
}
