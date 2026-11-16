// Kerf · Where the tool in the hand will work: a small sight on the wood, drawn over the tool and everything else, so that a flywheel or a plane's body never hides it.
'use strict';
/* The sight lies flat on the face of the wood, so it leans with the face and reads as being on it: a ring, four ticks out from it and a dot in the middle, a light line in a dark
   one so that it shows on pale pine and on walnut alike. It is the same few pixels across however far off the view is. A drill's hole is drawn at its true size as well. */
const AIMPX = 12;                                            // the ring's radius on the screen, in pixels
{
  const g = AIM.g = new THREE.Group(), dark = new THREE.MeshBasicMaterial({ color: 0x16100b, transparent: true, opacity: 0.72, depthTest: false, depthWrite: false, side: THREE.DoubleSide }),
    light = new THREE.MeshBasicMaterial({ color: 0xfff4dc, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }),
    hot = new THREE.MeshBasicMaterial({ color: 0xff6a4d, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  const put = (geo, mat, order, x, y, rz) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; m.frustumCulled = false; m.position.set(x || 0, y || 0, 0); m.rotation.z = rz || 0; g.add(m); };
  put(new THREE.RingGeometry(0.68, 1.14, 48), dark, 22); put(new THREE.RingGeometry(0.8, 1.02, 48), light, 23);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); put(new THREE.PlaneGeometry(0.78, 0.36), dark, 22, c * 1.55, s * 1.55, a); put(new THREE.PlaneGeometry(0.62, 0.14), light, 23, c * 1.55, s * 1.55, a); }
  put(new THREE.CircleGeometry(0.26, 20), dark, 22); put(new THREE.CircleGeometry(0.16, 20), hot, 23);
  g.visible = false; scene.add(g);
  ringPrev.material = new THREE.MeshBasicMaterial({ color: 0xff6a4d, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, side: THREE.DoubleSide }); ringPrev.renderOrder = 21;   // the hole's own size, seen through the drill
}
function aimAt(at, n) { AIM.on = true; AIM.at.copy(at); AIM.n.copy(n); }
function aimSaw(p, x, a, rip, pt) {                          // where the blade will first touch: on the face toward the eye, on the line, as near the pointer as the line allows
  const s = faceSign(p), l = p.mesh.worldToLocal(VA.copy(pt)), round = p.st.kind !== 'box';
  let lx, lz; if (rip) { lx = clamp(l.x, -p.hx, p.hx); lz = x; } else { lz = round ? 0 : clamp(l.z, -p.hz, p.hz); lx = x + Math.tan(a) * lz; }
  aimAt(p.mesh.localToWorld(VA.set(lx, s * p.hy, lz)), VB.copy(AXV[1]).multiplyScalar(s).applyQuaternion(p.mesh.quaternion));
}
function aimDrill(g) { aimAt(g.p.mesh.localToWorld(VA.set(g.l[0], g.l[1], g.l[2])), VB.copy(AXV[g.ax]).multiplyScalar(g.sg).applyQuaternion(g.p.mesh.quaternion)); }
const AQ = new THREE.Quaternion(), AZ = V3(0, 0, 1);
function aimFrame(show) {
  const g = AIM.g; if (!g) return; g.visible = !!show && AIM.on; if (!g.visible) return;
  const k = camera.position.distanceTo(AIM.at) * Math.tan(camera.fov * Math.PI / 360) * 2 / window.innerHeight;     // a pixel, in centimetres, where the sight is
  g.quaternion.copy(AQ.setFromUnitVectors(AZ, AIM.n)); g.position.copy(AIM.at).addScaledVector(AIM.n, 0.02); g.scale.setScalar(AIMPX * k);
}
/* The part or piece picked out with the hand pulses a deeper amber than the rest, so that it is plain which one the keys and the buttons below will move. A box of thin lines round it was
   not enough to see on pale wood, and light added to pale wood only washes out: its own colour is darkened toward amber instead, and given back by applyLook when it is let go. */
let GLOW = []; const GT = new THREE.Color();
function selGlow(ps) {
  for (const p of GLOW) if (!ps.includes(p) && !p.gone) applyLook(p);
  const k = 0.5 + 0.5 * Math.sin(performance.now() / 260); GT.setRGB(1, 0.78 - 0.1 * k, 0.45 - 0.15 * k);      // a slow pulse: the eye finds what moves
  for (const p of ps) { applyLook(p); p.long.color.multiply(GT); p.end.color.multiply(GT); } GLOW = ps.slice();
}
