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
const SAWTILT = { saw: 0.7, frame: 0.6, ryoba: 0.42, dozuki: 0.2 }, SAWTOE = { saw: 24, ryoba: 15, dozuki: 12, frame: 36 }, SAWTEETH = { saw: 0.4, ryoba: 0.2, dozuki: 0.1, frame: 3.3 }, SCL = V3(0, 0, 0), SWM = new THREE.Matrix4();
function sawFrame(p, x, a, rip, e) {                         // the blade's own axes in the part's frame: N square to the blade, B along it toward the handle; O, the middle of the line
  const N = rip ? V3(0, 0, 1) : V3(Math.cos(a), 0, -Math.sin(a)), B = V3(0, 0, 0).crossVectors(N, e).normalize(), O = rip ? V3(0, 0, x) : V3(x, 0, 0);
  if (p.mesh.worldToLocal(SCL.copy(camera.position)).sub(O).dot(B) < 0) { N.negate(); B.negate(); } return { N, B, O };
}
function sawPose(name, p, x, a, rip, e, y, off, rate) {
  if (typeof e === 'number') e = V3(0, e, 0); const { N, B, O } = sawFrame(p, x, a, rip, e), toe = SAWTOE[name] || 20, base = SAWTILT[name] || 0.5, ca = Math.cos(a), he = sawHalf(p, e), hb = rip ? p.hx : sawHalf(p, V3(0, B.y, B.z).normalize());
  let tilt, t;                                                                                                                         // t: how far along the blade's line from its middle, toward the handle
  if (y > he) { tilt = base; const run = toe * Math.cos(tilt); y += toe * Math.sin(tilt);                                              // over the wood: the toe's tip on the far corner (on the pointer, ripping)
    t = rip ? Math.sign(B.x) * off + run : (-(hb - 0.2) + run * ca) / ca; }
  else { const th = SAWTEETH[name] || 0.2; y = Math.max(y, th - he); const room = Math.max(0, he + y - th); tilt = Math.min(base * 0.3, Math.asin(clamp(room / toe, 0, 1)));   // in the cut: the points of the teeth no lower than the underside
    t = rip ? Math.sign(B.x) * off : off / ca; }
  const q = p.mesh.quaternion.clone().multiply(QT.setFromRotationMatrix(SWM.makeBasis(N, e, B))).multiply(QT.setFromAxisAngle(AXV[0], -tilt));   // blade upright, teeth down into the face, handle raised
  toolPose(name, p.mesh.localToWorld(O.clone().addScaledVector(B, t).addScaledVector(e, y)), q, rate); tools[name].userData.fix = true;
}
const BLADE = { mesh: new THREE.Object3D(), ext: 0.12, hy: 0, hz: 0 };
function blocked(p, x, a, rip, e) {                          // is another part lying where the blade has to go?
  const m = BLADE.mesh, { N, B, O } = sawFrame(p, x, a, rip, e); m.quaternion.copy(p.mesh.quaternion).multiply(QT.setFromRotationMatrix(SWM.makeBasis(N, e, B)));
  m.position.copy(p.mesh.localToWorld(O.addScaledVector(e, 4))); m.updateMatrixWorld(); BLADE.hy = sawHalf(p, e) + 4; BLADE.hz = (rip ? p.ext : sawHalf(p, V3(0, B.y, B.z).normalize()) / Math.cos(a)) + 0.5;
  return SB.pieces.some(q => q !== p && obbHit(BLADE, q, 0.01));
}
