// Kerf · The start screen, and the first frame.
'use strict';
/* ------------------------------------------------------------ start */
for (const key in SPECIES) {
  const sp = SPECIES[key], b = document.createElement('button'); b.className = 'wood'; b.type = 'button';
  const sw = document.createElement('i'); sw.style.background = 'repeating-linear-gradient(92deg, rgba(' + sp.dark + ',.0) 0 7px, rgba(' + sp.dark + ',.28) 7px 8px), ' + sp.base;
  const n = document.createElement('b'); n.textContent = sp.name; const d = document.createElement('span'); d.textContent = sp.note; b.append(sw, n, d);
  b.addEventListener('click', () => begin(key)); $('woods').appendChild(b);
}
function begin(key) {
  if (S.mode !== 'start') return; S.sp = SPECIES[key]; M = woodMat(S.sp, 7); pMat.color = C(S.sp.dust);
  try { initAudio(); } catch (e) {}
  $('start').hidden = true; for (const id of ['plan', 'bar', 'foot']) $(id).hidden = false; canvas.focus();
  camTo(X0 + 18, 3, 5, 100, 0.8, 0); S.target = { name: 'seat', plan: PLAN.seat, lo: 18, hi: 42 }; bringStock('box', 90); toMark();
}
if (window.location.hash === '#workshop') showGallery();
document.addEventListener('visibilitychange', () => { if (!A.ctx) return; if (document.hidden) A.ctx.suspend().catch(() => {}); else A.ctx.resume().catch(() => {}); });

// handle for testing from the console
window.__shop = { models: MODEL, HANDS, gripOf, openExample, sharePicture, undo, redo, sbGlue, knock, benchState, dbg: { selBox, VW, orbitBy, viewTo, nearCrease, raspCut, partCreases, partSkin, fretShape, shapePts, partState, partFrom, copyParts, snapGroup, slide }, newPiece, addCut, tighten, remake, regeo, solidHit, partCells, removePiece, sbFit, addNail, mkStock, K: { applyCut, skin, weld, cellOf, mkPlane }, io: { IO, benchState, loadBench, benchSig, pack, unpack, makeGlb, makeObj, makeFbx, autoSave, cloudSave, dbAll }, SB, TB, TOOLS, PLANS, STOCKBY, SPECIES, orient, touch, spawn, openWorkshop, showGallery, setTool, groupOf, sbCheck, tools, hits, fall, settleAll, obbHit, fitAll, camera, artLayer, pscr: (id, x, y, z) => { const p = SB.pieces.find(q => q.id === id), v = p.mesh.localToWorld(V3(x, y, z)).project(camera); return [(v.x + 1) / 2 * window.innerWidth, (1 - v.y) / 2 * window.innerHeight]; }, S, cam, X0, MAT, PLAN, sun, sandAt: (x, z, px) => sandAt(V3(x, 0, z), px), scr: (x, y, z) => { const v = V3(x, y, z).project(camera); return [(v.x + 1) / 2 * window.innerWidth, (1 - v.y) / 2 * window.innerHeight]; } };
requestAnimationFrame(frame);
