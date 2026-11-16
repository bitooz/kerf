// Kerf · How a saw meets the wood: from above, its blade upright, in through the face that looks up, held as on film.
'use strict';
/* First principles. The sawyer stands over the bench and the saw comes down: the blade stands upright, the teeth go into the face that looks up, and the stroke runs
   along the line. So a saw can only cut a plane that stands upright. A board is sawn lying on its face (Kerf has no vise to hold one on its edge, and nobody saws a board
   balanced on its edge); a dowel lying down is sawn from its top, however it has rolled; a part stood on its end cannot be sawn across, nor a dowel stood up, until it is
   laid down. A peg standing proud of a face is the one cut made with the saw laid flat on the face (flushAt): that is what a flush cut is. sawWay gives the way in, as a
   direction in the part's own frame (e, out of the face the teeth go into), or why there is none. */
const SWQ = new THREE.Quaternion(), SWU = V3(0, 0, 0);
function sawWay(p, rip) {
  const up = SWU.set(0, 1, 0).applyQuaternion(SWQ.copy(p.mesh.quaternion).invert());
  if (p.st.kind === 'box') { if (Math.abs(up.y) > 0.978) return { e: V3(0, Math.sign(up.y), 0) };
    if (Math.abs(up.z) > 0.978) return rip ? { bad: 'To rip it, lay it on its broad face (Hand, then T or F).' } : { e: V3(0, 0, Math.sign(up.z)) };       // lying on its edge, or a square on any side: sawn across from the face that is up
    return { bad: Math.abs(up.x) > 0.9 ? 'Stood on its end it cannot be sawn: a saw comes down from above. Lay it down first (Hand, then T or F).' : 'Set it down square to saw it (Hand, then T or F).' }; }
  if (rip) return { bad: 'A dowel cannot be ripped.' };
  if (Math.abs(up.x) > 0.21) return { bad: 'Stood up, a dowel cannot be sawn across: a saw comes down from above. Lay it down first (Hand, then T or F).' };
  return { e: V3(0, up.y, up.z).normalize() };
}
const sawAngle = (p, e, a) => Math.abs(e.y) < 0.978 ? 0 : a;      // a dowel that has rolled, or a board on its edge, is sawn square: the angle is set about the part's own up, which is then not the room's
const sawHalf = (p, v) => Math.abs(v.x) * p.hx + Math.abs(v.y) * p.hy + Math.abs(v.z) * p.hz;      // half the part's size along a direction of its own frame: how deep the cut goes is twice this along the way in
/* A saw is held as on film (notes.md): over the wood, the handle up toward the sawyer and the toe set on the far corner, the blade rising from it toward the hand; so it shows
   which way the cut will go, and nothing of it is down in the bench. In the cut it is down in the kerf at the line, the teeth at the depth reached, near level: the handle is
   raised only as far as the toe can dip and stay above the underside of the wood, which is less and less as the cut goes down. SAWTILT: how steeply each is held over the wood
   (a Western panel saw near 40°, a frame saw a little less, a ryoba lower, a dozuki almost level). SAWTOE: how far each model's toe runs out past its origin. SAWTEETH: how far
   the lowest of the saw (the points of the teeth; the frame saw's handles) stands below the model's origin. The handle is on the side the view is from.
   e: the way in (sawWay), or for the flush cut the side of the part as a number. y over the half thickness is a saw over the wood; under it, a saw in its cut, that far down. */
const SAWTILT = { saw: 0.7, frame: 0.6, ryoba: 0.42, dozuki: 0.2 }, SAWTOE = { saw: 24, ryoba: 15, dozuki: 12, frame: 36 }, SAWTEETH = { saw: 0.4, ryoba: 0.2, dozuki: 0.1, frame: 3.3 }, SCL = V3(0, 0, 0), SWM = new THREE.Matrix4(), SAWHELD = { on: false };
/* Which way the sawyer is, in the part's frame: back from the eye along the way it looks, and down the screen. Not from the eye to the line: looking straight down, the eye is
   right over the line and that way is nothing, so the saw swung round to whatever was left of it. From above, toward you is the bottom of the screen. */
const EYEQ = new THREE.Quaternion();
function eyeWay(p) { const m = camera.matrixWorld.elements; return SCL.set(m[8] - m[4], m[9] - m[5], m[10] - m[6]).applyQuaternion(EYEQ.copy(p.mesh.quaternion).invert()); }
/* A saw over wood it cannot cut (a dowel stood up, a board on its end): held as it is over wood it can (SAWHELD), pointing away from you with the toe a few cm over the pointer,
   the handle raised and, seen from low down, a little to your right, so it shows its side; not crossing the view broadside. No sight: there is no cut.
   Option and two fingers still turn it about the point. */
const SUP = V3(0, 0, 0), SUR = V3(0, 0, 0), SUQ = new THREE.Quaternion();
function sawUp(name, at) {
  SAWHELD.on = false; const m = camera.matrixWorld.elements, d = SUP.set(m[8] - m[4], 0, m[10] - m[6]).normalize(), r = SUR.set(m[0], 0, m[2]).normalize(), w = at.clone().addScaledVector(AXV[1], 5);
  const up = clamp(m[9], 0, 1), s = 0.3 * clamp((1 - up) * 3, 0, 1), tilt = clamp(Math.asin(up) - 0.2, 0.12, SAWTILT[name] || 0.5), toe = SAWTOE[name] || 20;   // m[9]: how much the eye looks down
  d.multiplyScalar(Math.cos(s)).addScaledVector(r, Math.sin(s)).normalize();
  SUQ.setFromAxisAngle(AXV[1], Math.atan2(d.x, d.z)).multiply(QT.setFromAxisAngle(AXV[0], -tilt));
  toolPose(name, w.clone().addScaledVector(d, toe * Math.cos(tilt)).addScaledVector(AXV[1], toe * Math.sin(tilt)), SUQ, 22, w, AXV[1]); AIM.on = false;
}
function sawFrame(p, x, a, rip, e) {                         // the blade's own axes in the part's frame: N square to the blade, B along it toward the handle; O, the middle of the line
  const N = rip ? V3(0, 0, 1) : V3(Math.cos(a), 0, -Math.sin(a)), B = V3(0, 0, 0).crossVectors(N, e).normalize(), O = rip ? V3(0, 0, x) : V3(x, 0, 0);
  if (eyeWay(p).dot(B) < 0) { N.negate(); B.negate(); } return { N, B, O };
}
function sawPose(name, p, x, a, rip, e, y, off, rate) {
  SAWHELD.on = false; const flush = typeof e === 'number'; if (flush) e = V3(0, e, 0); const { N, B, O } = sawFrame(p, x, a, rip, e), toe = SAWTOE[name] || 20, base = SAWTILT[name] || 0.5, ca = Math.cos(a), he = sawHalf(p, e), hb = rip ? p.hx : sawHalf(p, V3(0, B.y, B.z).normalize());
  let tilt, t;                                                                                                                         // t: how far along the blade's line from its middle, toward the handle
  if (y > he) { tilt = base;                                                                                                            // over the wood: the toe's tip on the far corner (on the pointer, ripping)
    const c0 = p.mesh.worldToLocal(camera.position.clone()).sub(O), up = c0.dot(e) / c0.length(), c = eyeWay(p).clone(); c.addScaledVector(e, -c.dot(e)).normalize(); SAWHELD.on = !flush && Math.abs(c.dot(B)) < 0.9;
    if (SAWHELD.on) { B.copy(c.applyAxisAngle(e, Math.sign(SCL.crossVectors(c, B).dot(e)) * 0.3 * clamp((1 - up) * 3, 0, 1))); N.crossVectors(e, B); tilt = clamp(Math.asin(clamp(up, 0, 1)) - 0.2, 0.12, base); }   // a line across the view: held pointing away at the line, a little to the side and below the eye (straight up the screen, from above), until you step round behind it
    const run = toe * Math.cos(tilt); y += toe * Math.sin(tilt); t = SAWHELD.on ? run : rip ? Math.sign(B.x) * off + run : (-(hb - 0.2) + run * ca) / ca; }
  else { const th = SAWTEETH[name] || 0.2; y = Math.max(y, th - he); const room = Math.max(0, he + y - th); tilt = Math.min(base * 0.3, Math.asin(clamp(room / toe, 0, 1)));   // in the cut: the points of the teeth no lower than the underside
    t = rip ? Math.sign(B.x) * off : off / ca; }
  const q = p.mesh.quaternion.clone().multiply(QT.setFromRotationMatrix(SWM.makeBasis(N, e, B))).multiply(QT.setFromAxisAngle(AXV[0], -tilt));   // blade upright, teeth down into the face, handle raised
  /* Held over the wood (not in its cut, and not laid flat for a flush cut) it is in your hand like any tool: Option and two fingers, or , . < >, turn it and tip it about the toe's
     tip where it touches the wood (applyHold). The click still puts it in the line. In the cut it goes as the cut has it. */
  const free = y > he && !flush, tip = free ? p.mesh.localToWorld(O.clone().addScaledVector(B, t - toe * Math.cos(tilt)).addScaledVector(e, y - toe * Math.sin(tilt))) : null;
  toolPose(name, p.mesh.localToWorld(O.clone().addScaledVector(B, t).addScaledVector(e, y)), q, rate, tip, free ? e.clone().applyQuaternion(p.mesh.quaternion) : null); tools[name].userData.fix = !free;
}
/* Nobody saws from the side. The sawyer stands behind the line, the eye over the back of the blade and the arm in line with it, so that the stroke goes away and comes back:
   that is how one sees that the saw runs true, and it is why the stroke here is a drag up and down the screen. So when a cut is started the view steps round behind the
   saw (you walk round the bench), looking down along the blade from a little to one side, and stays there. A line that already runs away from you moves you hardly at all. */
function sawStand(p, x, a, rip, e) { const { B, O } = sawFrame(p, x, a, rip, e); stepBehind(p.mesh.localToWorld(O.clone()), B.clone().transformDirection(p.mesh.matrixWorld), true); }
/* The same for the planes and the spokeshaves, which are pushed (or, the kanna, pulled) along the grain: you stand at the end of the board, not at its side. The view turns
   about the point under the pointer, which stays where it is on the screen, so the plane does not jump. b: the way the stroke runs, either way; you go to the nearer end. */
function stepBehind(at, b, centre) {
  const wrap = d => Math.atan2(Math.sin(d), Math.cos(d)), az0 = cam.az + cam.uaz; let az = Math.atan2(b.x, b.z); if (!centre && Math.abs(wrap(az0 - az)) > Math.PI / 2) az = wrap(az + Math.PI);
  const to = az + clamp(wrap(az0 - az), -0.25, 0.25), pol0 = clamp(cam.pol + cam.upol, 0.03, 1.56), pol = clamp(pol0, 0.55, 0.95); if (Math.abs(wrap(to - az0)) < 0.02 && pol === pol0) return;
  VW.piv.copy(at); if (centre) cam.pan.copy(VW.piv).sub(cam.t); orbitBy(wrap(to - az0), pol - pol0, true);
}
const BLADE = { mesh:new THREE.Object3D(), ext: 0.12, hy: 0, hz: 0 };
function blocked(p, x, a, rip, e) {                          // is another part lying where the blade has to go?
  const m = BLADE.mesh, { N, B, O } = sawFrame(p, x, a, rip, e); m.quaternion.copy(p.mesh.quaternion).multiply(QT.setFromRotationMatrix(SWM.makeBasis(N, e, B)));
  m.position.copy(p.mesh.localToWorld(O.addScaledVector(e, 4))); m.updateMatrixWorld(); BLADE.hy = sawHalf(p, e) + 4; BLADE.hz = (rip ? p.ext : sawHalf(p, V3(0, B.y, B.z).normalize()) / Math.cos(a)) + 0.5;
  return SB.pieces.some(q => q !== p && obbHit(BLADE, q, 0.01));
}
