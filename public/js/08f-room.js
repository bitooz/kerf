// Kerf · The bench is solid to the tools as well as to the wood: no tool is shown, or used, going down into it.
'use strict';
/* First principles. A tool is a solid thing in a hand: it cannot pass into the bench any more than a board can. A drill held flat to bore into the edge of a board lying on
   the bench has its chuck in the bench; a plane laid against that edge has half its sole below the bench top; a mallet swung at it hits the bench first. Where a tool, as it
   would stand to work, goes below the bench top over the bench:
   · it is first turned round in the hand, about the point it works at (a pencil leant up instead of down);
   · a sanding block is slid up the face until it is clear, as it is held higher on an edge, and a rasp is lifted clear at the handle;
   · a mallet or a hammer struck level at something low is held higher, so the blow lands on the lower part of its face, as far as the face reaches (STRIKEFACE: half its height, less a little);
   · a tool that cannot work there (ROOMLESS) is held clear instead, and says what would give it room: the face turned up, the work stood on edge or hung over the edge.
   A pump drill works only straight down, its flywheel pumped up and down, so it wants a face that looks up wherever the work is. */
const ROOMLESS = { drill: 1, tslot: 1, plane: 1, shave: 1, mallet: 1, nail: 1, chisel: 1 }, STRIKEFACE = { mallet: 3, hammer: 1.1, genno: 1.3, zhuding: 2 }, RM = new THREE.Matrix4(), RV = V3(0, 0, 0), RS = V3(1, 1, 1), RQ = new THREE.Quaternion(), RP = V3(0, 0, 0);
function toolBox(g) {                                       // the box round what is seen of a tool, in its own frame: found once. From the triangles, not the points: the tape's case shares its points with the blade it has lost
  let bb = g.userData.bb; if (!bb) { bb = new THREE.Box3();                                                   // the box round what is seen of it, found once. From the triangles, not the points: the tape's case shares its points with the blade it has lost
    for (const c of g.children) if (c.isMesh && c.visible) { const pos = c.geometry.attributes.position, ix = c.geometry.index, n = ix ? ix.count : pos.count; TBX.makeEmpty(); for (let i = 0; i < n; i++) TBX.expandByPoint(TC.fromBufferAttribute(pos, ix ? ix.getX(i) : i)); if (!TBX.isEmpty()) bb.union(TBX.applyMatrix4(c.matrix)); }
    if (bb.isEmpty()) bb.setFromCenterAndSize(V3(0, 0, 0), V3(1, 1, 1)); g.userData.bb = bb; }
  return bb;
}
function toolLow(g, u) {                                     // the lowest corner of the tool's box as it is about to stand, in the room
  const bb = toolBox(g); RM.compose(RP.set(u.t[0], u.t[1], u.t[2]), u.q, RS.copy(g.scale)); let lo = { y: Infinity, x: 0, z: 0 };
  for (let i = 0; i < 8; i++) { RV.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(RM); if (RV.y < lo.y) lo = { y: RV.y, x: RV.x, z: RV.z }; }
  return lo;
}
const inBench = (l, tol) => l.y < -tol && Math.abs(l.x) < BENCH[0] && Math.abs(l.z) < BENCH[1];
function turnInHand(u, ang) {                                // turned about the face's normal, through the point it works at
  if (!u.n || !u.w) return; RQ.setFromAxisAngle(u.n, ang); u.q.premultiply(RQ); RV.set(u.t[0] - u.w.x, u.t[1] - u.w.y, u.t[2] - u.w.z).applyQuaternion(RQ); u.t[0] = u.w.x + RV.x; u.t[1] = u.w.y + RV.y; u.t[2] = u.w.z + RV.z;
}
function toolRoom(m, k) {                                    // every frame, with the tool posed: null, or why it cannot work here (and it is then held clear)
  SB.noRoom = null; const g = tools[m], u = g && g.userData; if (!u || !u.q || !u.t || k === 'saw' || k === 'fret' || k === 'dist' || k === 'caliper' || k === 'hand') return null;
  if (m === 'wuzuan' && u.n && u.n.y < 0.97) { const l = toolLow(g, u); if (l.y < 0.5) u.t[1] += 0.5 - l.y; return SB.noRoom = 'A pump drill only drills straight down. Turn the part so this face is on top.'; }
  let l = toolLow(g, u); if (!inBench(l, 0.3)) return null;
  turnInHand(u, Math.PI); const l2 = toolLow(g, u); if (!inBench(l2, 0.3)) return null; turnInHand(u, Math.PI);           // held the other way round, it clears
  if ((k === 'sand' && u.n && Math.abs(u.n.y) < 0.5) || k === 'rasp') { u.t[1] += -l.y + 0.05; return null; }                  // a block on an edge, held higher; a rasp or a file lifted at the handle end, clear of the bench
  if ((k === 'mallet' || k === 'nail') && u.n && Math.abs(u.n.y) < 0.5 && -l.y + 0.05 <= (STRIKEFACE[m] || 0)) { u.t[1] += -l.y + 0.05; return null; }   // struck level low down: the head held higher, the blow taken on the lower part of its face
  if (!ROOMLESS[k]) return null;
  u.t[1] += -l.y + 0.3; const n = tool().name; return SB.noRoom = 'The ' + (/^(Chinese|Japanese|T-slot|Lu Ban)/.test(n) ? n : n[0].toLowerCase() + n.slice(1)) + ' can\'t reach here: it would hit the bench. Turn the part so this face is on top, stand it on edge, or slide it out over the edge of the bench.';
}
