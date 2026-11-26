// Kerf · What the mouse and the keys do in the workshop.
'use strict';
/* ---------- input */
function sbDown() {
  if (SB.noRoom && ROOMLESS[tool().kind]) { toast(SB.noRoom); return; }                       // the tool could not get in there
  const pk = sbPick(), p = pk ? pk.object.userData.p : null, t = tool(), k = t.kind;
  if (k === 'hand') { SB.sel = p; if (!p || p.grp !== SB.hold) SB.hold = 0; if (p) { const q = pointOnY(pk.point.y); if (q) SB.drag = { p, ps: groupOf(p), y: pk.point.y, off: V3(p.mesh.position.x - q.x, 0, p.mesh.position.z - q.z), lift: false, dowel: p.float && dowelIn(p) }; } return; }   /* a dowel held up only by its hole falls once it is out */
  if (k === 'dist') { if (TAPE.inp) TAPE.inp.blur(); tapeMark(tapeAim(pk)); return; }      // a pencil line where the measure reads
  if (k === 'caliper') { calClick(); return; }
  if (k === 'chisel') return chiselDown(pk, p, t); if (k === 'tslot') return tslotDown(pk, p, t); if (k === 'fret') return fretDown(pk, p, t); if (k === 'nail') return nailDown(pk, p, t);
  if (!p) return; SB.sel = p;
  if (k === 'angle') { if (!SB.meas || !SB.meas.ang || SB.meas.b) SB.meas = { ang: true, a: p, b: null }; else if (p !== SB.meas.a) SB.meas.b = p; clack(); }
  else if (k === 'mark') {
    if (t.along) { const g = alongAt(p, pk, t); if (g.bad) { toast(g.bad); return; }      // the ink line or the gauge, on the face pointed at (08c-marks.js); along a dowel, at the angle round it
      const i = p.marks.findIndex(m => m.along && !m.kind && (m.a || 2) === g.a && Math.abs(m.z - g.z) < 0.2 && !m.s === !g.s); if (i >= 0) { if (!mouse.shift) { toast('That line is drawn already. Shift-click it to rub it out.'); return; } p.mesh.remove(p.marks[i].mesh); p.marks.splice(i, 1); }
      else addMark(p, { z: g.z, along: true, a: g.a, w: t.lw, from: g.from || 0, f: g.f, fs: g.fs, s: g.s, oc: g.oc }); }
    else { const g = markAt(p, pk); if (!g) return; if (penDown(p, pk, g, t)) return; markLine(p, g, t); }
    scratch();
  }
  else if (k === 'saw' && !SB.cut) {
    const fl = endDown(p, pk) ? null : flushAt(p, pk.point); if (!fl && !loose(p)) return; const pick = fl ? { w: { e: V3(0, faceSign(p), 0) }, rip: false } : sawPick(p, pk.point), w = pick.w, rip = pick.rip; if (w.bad) { toast(w.bad); return; } if (w.down) { downStart(p, pk, t, w.e); return; }
    const a = rip || fl ? 0 : pick.t != null ? pick.t : sawAngle(p, w.e, SAW_ANGLES[SB.ang] * Math.PI / 180), N = rip ? ripN(p, w.e) : null, x = fl ? fl.sg * (p.hx - fl.proud + t.kerf / 2) : rip ? aimRip(p, pk.point, t.kerf, N) : aimX(p, pk.point, a, t.kerf); if (x == null) { toast(sawNoRoom(rip, a)); return; }
    if (!fl && blocked(p, x, a, rip, w.e)) { toast('Something is in the way of the saw. Move it clear first.'); return; }
    const he = sawHalf(p, w.e); let kf; if (rip) { kf = new THREE.Mesh(bx(p.ext * 2 + 0.03, he * 2 + 0.03, t.kerf), kerfMat); kf.position.copy(N).multiplyScalar(x); kf.rotation.x = Math.atan2(-N.y, N.z); }      // the kerf the whole length, square to N
    else { kf = new THREE.Mesh(p.st.kind === 'box' ? bx(t.kerf, p.hy * 2 + 0.03, p.hz * 2 + 0.03) : new THREE.CylinderGeometry(p.hy + 0.016, p.hy + 0.016, t.kerf, 28).rotateZ(Math.PI / 2), kerfMat); kf.position.x = x; kf.rotation.y = a; kf.scale.z = 1 / Math.cos(a); }
    p.mesh.add(kf); SB.cut = { p, lx: x, a, rip, N, e: w.e, he, depth: 0, z: 0, k: t.kerf, at: rip ? ripAt(p) : 0, flush: fl, kf, ln: CATCH.on && !fl }; el.keys.textContent = 'Hold the button and drag up and down'; if (!fl) sawStand(p, x, a, rip, w.e);
  }
  else if (k === 'drill') {
    const g = drillTarget(p.st.kind !== 'box' && roundSide(p, pk) && plainDowel(p) ? squareUp(p, pk) : pk, t); if (g.bad) { toast(g.bad); return; }      // a plain dowel turned so the bit goes in square under the pointer
    let h = p.holes.find(h => h.ax === g.ax && h.sg === g.sg && Math.abs(h.d - g.r * 2) < 0.01 && !h.through && Math.hypot(h.p[0] - g.l[0], h.p[1] - g.l[1], h.p[2] - g.l[2]) < g.r * 0.7);
    if (!h) { h = { ax: g.ax, sg: g.sg, p: g.l, d: g.r * 2, depth: 0, through: false }; addHole(p, h); } h.live = true; if (p.skin) regeo(p); SB.drill = { p, h, thick: g.thick };
  }
  else if (k === 'rasp' && t.id === 'drawknife') { const why = drawWhy(p, pk); if (why) toast(why); else { SB.raspHold = SB.rasp; stepBehind(pk.point.clone(), V3(1, 0, 0).applyQuaternion(p.mesh.quaternion), false); } }      // you stand at the end of the work and draw it toward you (07-joinery.js)
  else if (k === 'rasp') SB.raspHold = SB.rasp;
  else if (k === 'plane' || k === 'shave') { const f = faceOf(pk); SB.plf = { p, ax: f.ax, sg: f.sg }; stepBehind(pk.point.clone(), V3(0, 0, 0).copy(f.ax === 0 ? endWay(p) : AXV[0]).applyQuaternion(p.mesh.quaternion), false);      // you plane from the end of the board; end grain, from its side
  }
  else if (k === 'glue') sbGlue(p);
  else if (k === 'mallet') { if (!SB.blow) SB.blow = Object.assign(blowAim(p, pk), { t: 0, p, hit: false }); }      // the mallet is swung: what the blow does, it does as it lands (blowLands)
  else if (k === 'brush') { if (SB.face) faceFinish(p, pk); else { for (const q of mouse.shift ? groupOf(p) : [p]) { q.fin = SB.fin; applyLook(q); } scratch(); } }
  else if ((k === 'paint' || k === 'carve' || k === 'letters') && markFace(p, pk).oc) toast(NOART);      // not on a sawn surface (08c-marks.js)
  else if (k === 'paint' || k === 'carve') { SB.stroke = { p, t, last: null }; strokeAt(pk, 0); }
  else if (k === 'letters') inscribe(p, pk, t);
}
function sbUp() {
  SB.stroke = null; SB.plf = null; SB.knifed = false; SB.raspHold = null; if (SB.pen) penUp(); if (SB.tsl) tslotUp();
  if (SB.drag) { const dr = SB.drag; SB.drag = null; if (dr.ps[0].float && !dr.dowel && !pinched(dr.ps)) for (const q of dr.ps) q.float = false; settleAll(); }      // let go, a lifted piece comes down: unless it sits in a hole, or is pressed in between two parts
  if (SB.drill) drillDone();
  const c = SB.chop; if (c && c.stage === 'mark') { const r = chopRect(c), h = half(c.p), [iu, iv] = UV[c.ax];
    if (Math.min(r.ub, h[iu]) - Math.max(r.ua, -h[iu]) < 0.1 || Math.min(r.vb, h[iv]) - Math.max(r.va, -h[iv]) < 0.1) { SB.chop = null; toast('Drag out the shape of the recess first.'); }
    else { c.stage = 'chop'; c.max = Math.abs(c.s) >= h[c.ax] - 1e-3 ? h[c.ax] * 2 : c.sg > 0 ? c.s + h[c.ax] : h[c.ax] - c.s; c.stop = SB.thru ? c.max : Math.min(SB.stop, c.max); el.keys.textContent = 'Click the part, or hold the button, to strike · Esc: leave it at this depth'; } }
  fretUp();
}
function drillDone() {                                       // the bit is out: the hole is now really there in the wood
  const d = SB.drill, h = d.h; SB.drill = null; h.live = false; if (h.depth < 0.05) { d.p.mesh.remove(h.mesh); d.p.holes.splice(d.p.holes.indexOf(h), 1); } if (d.p.gone) return; regeo(d.p);
  const n0 = SB.pieces.length; tighten(d.p); if (SB.pieces.length > n0) { toast('The hole has cut it through: it is ' + (SB.pieces.length - n0 + 1) + ' pieces now.'); settleAll(); sbRefresh(); }   // holes that run into each other, or into a cut, can leave a part in two
}
function drillOn(d) {                                        // through one part and into the next: is there wood behind the hole, square to the bit?
  const h = d.h, a = d.p, n = V3(0, 0, 0).copy(AXV[h.ax]).multiplyScalar(-h.sg), dir = n.clone().applyQuaternion(a.mesh.quaternion), w = a.mesh.localToWorld(V3(h.p[0], h.p[1], h.p[2]).addScaledVector(n, d.thick)).addScaledVector(dir, 0.15);
  for (const q of SB.pieces) { if (q === a || !q.box.containsPoint(w) || !inPart(q, w)) continue; const dl = dir.clone().applyQuaternion(QT.copy(q.mesh.quaternion).invert()).toArray(), ax = dl.findIndex(v => Math.abs(v) > 0.995); if (ax < 0 || (q.st.kind === 'round' && ax !== 0)) continue;
    const l = q.mesh.worldToLocal(w.clone()).toArray(), hq = half(q), sg = dl[ax] > 0 ? -1 : 1, depth = Math.abs(sg * hq[ax] - l[ax]); l[ax] = sg * hq[ax];
    let nh = q.holes.find(x => x.ax === ax && x.sg === sg && Math.abs(x.d - h.d) < 0.01 && !x.through && Math.hypot(x.p[0] - l[0], x.p[1] - l[1], x.p[2] - l[2]) < h.d * 0.35); if (!nh) { nh = { ax, sg, p: l, d: h.d, depth: 0, through: false }; addHole(q, nh); }
    nh.depth = Math.max(nh.depth, depth); nh.live = true; if (q.skin) regeo(q); return { p: q, h: nh, thick: hq[ax] * 2 }; }
  return null;
}
function drillBy(amount) {
  const d = SB.drill, h = d.h; h.depth += amount; h.mesh.visible = true;
  if (h.depth >= d.thick) { h.depth = d.thick; h.through = true; h.exit = holeDisc(d.p, h, true); const on = drillOn(d); drillDone(); if (on) SB.drill = on; else clack(); }
  else if (Math.random() < 0.5) { const w = d.p.mesh.localToWorld(V3(h.p[0], h.p[1], h.p[2])); dust(w.x, w.y + 0.3, w.z, 1, 2.5, 20, 0); }
}
function pinched(ps) {                                       // held between two parts that touch it on opposite sides, as a tight fit holds
  const b = gbox(ps), g = new Set(ps.map(p => p.grp)), near = (q, i) => q.box.max.getComponent(i) > b.min.getComponent(i) + 0.05 && q.box.min.getComponent(i) < b.max.getComponent(i) - 0.05;
  for (const [i, j] of [[0, 2], [2, 0]]) { let lo = false, hi = false;
    for (const q of SB.pieces) { if (g.has(q.grp) || !near(q, 1) || !near(q, j)) continue; if (Math.abs(q.box.max.getComponent(i) - b.min.getComponent(i)) < 0.05) lo = true; if (Math.abs(q.box.min.getComponent(i) - b.max.getComponent(i)) < 0.05) hi = true; }
    if (lo && hi) return true; }
  return false;
}
/* A piece lifted that will not come straight up, a wheel a little off the middle of the hole it has to come out of or a tenon leaning on the side of its mortise, is felt
   about for the way out, as a hand does: up to 5 mm to the side, nearest first. */
const LIFTS = []; for (const r of [0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5]) for (let i = 0; i < 12; i++) LIFTS.push([r * Math.cos(i * Math.PI / 6), r * Math.sin(i * Math.PI / 6)]);
function liftBy(ps, dy) {
  if (dy <= 0.01) { sweep(ps, 0, dy, 0); return; } const f = sweep(ps, 0, dy, 0); if (f >= 1) return; const left = dy * (1 - f), m = ps[0].mesh.position, key = m.x.toFixed(3) + ',' + m.y.toFixed(3) + ',' + m.z.toFixed(3);
  if (LIFTS.fail === key) return;                                                                                                  // already felt about from just here, and there was no way up
  for (const [ox, oz] of LIFTS) { moveGroup(ps, ox, 0.06, oz); if (!hits(ps)) { moveGroup(ps, 0, -0.06, 0); sweep(ps, 0, left, 0); return; } moveGroup(ps, -ox, -0.06, -oz); }
  LIFTS.fail = key;
}
function sbMove(dx, dy, dtm) {
  const t = tool(), k = t.kind, dr = SB.drag, px = Math.hypot(dx, dy);
  if (k === 'hand' && dr && S.down) {
    const ps = dr.ps, p = dr.p;
    if (mouse.shift) {
      if (!dr.lift) { dr.lift = true; dr.y0 = gbox(ps).min.y; dr.my0 = mouse.cy; }
      liftBy(ps, Math.max(0, dr.y0 + (dr.my0 - mouse.cy) * cam.cd / 1400) - gbox(ps).min.y); snapGroup(ps, 'y'); for (const q of ps) q.float = true; return;
    }
    if (dr.lift) { dr.lift = false; dr.tx = null; dr.y = p.mesh.position.y; const q = pointOnY(dr.y); if (q) dr.off.set(p.mesh.position.x - q.x, 0, p.mesh.position.z - q.z); }
    const q = pointOnY(dr.y); if (!q) return; const b = gbox(ps), cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
    const tx = q.x + dr.off.x, tz = q.z + dr.off.z, hx = dr.tx == null ? 0 : tx - dr.tx, hz = dr.tx == null ? 0 : tz - dr.tz; dr.tx = tx; dr.tz = tz;
    if (p.st.kind === 'round' && ps.length === 1) drawTo(p);
    slide(ps, clamp(cx + tx - p.mesh.position.x, -118, 118) - cx, clamp(cz + tz - p.mesh.position.z, -46, 46) - cz); snapGroup(ps, 'xz');
    if (dowelSnap(p, ps, dr, hx, hz)) dr.dowel = true; else { if (dr.dowel) { dr.dowel = false; for (const r of ps) r.float = false; } holeSnap(ps); if (!p.float) fall(ps); }
  } else if (k === 'saw' && SB.cut && S.down) {
    const c = SB.cut, z = clamp(c.z + dy * 0.11, -15, 15), moved = Math.abs(z - c.z) / 0.11; c.z = z; if (moved < 0.5) return;
    S.spd = lerp(S.spd, Math.abs(dy) / dtm * 1000, 0.3); S.sawDir = dy > 0 ? 1 : -1;
    let rate = 0.00135 / SPECIES[c.p.sp].hard * t.rate * ((t.pull ? dy > 0 : dy < 0) ? 1.7 : 0.25) * (c.rip ? clamp(18 / c.p.L, 0.25, 0.8) * (t.rip ? 1 : 0.5) : c.down ? clamp(4 / (c.hb * 2), 0.35, 1.5) : 1);   // down a stood part: as hard as the line across its top is long. Along the grain, a saw filed to cut across it goes at half the speed
    if (t.bind && S.spd > FAST) { rate *= 0.3; if (toastT <= 0) toast('Too fast. The blade is binding.'); }
    c.depth += moved * rate; if (Math.random() < 0.6) { const w = c.p.mesh.localToWorld((c.down ? c.O.clone() : c.rip ? c.N.clone().multiplyScalar(c.lx).setX(c.at + c.z * 0.6) : V3(c.lx, 0, 0)).addScaledVector(c.e, c.he - c.depth)); dust(w.x, w.y + 0.2, w.z, 1, 2, 10, 0); }
    if (!c.down && t.spine && c.he * 2 > t.spine + 1e-3 && c.depth >= t.spine) kerfTo(c, t.spine);      // the dozuki's spine is down on the wood (07d-saw.js)
    else if (c.depth >= (c.down ? c.stop : c.he * 2)) sbFinishCut();
  } else if (k === 'drill' && SB.drill && S.down && !t.power) {
    S.sandSpd = lerp(S.sandSpd, px / dtm * 1000, 0.3); drillBy(px * t.gain / SPECIES[SB.drill.p.sp].hard / Math.sqrt(SB.drill.h.d));
  } else if (k === 'chisel' && SB.chop && SB.chop.stage === 'mark' && S.down) {
    const c = SB.chop, l = facePoint(c.p, c.ax, c.s), h = half(c.p), [iu, iv] = UV[c.ax]; if (l) { c.u1 = magnet(snap(l[iu]), h[iu]); c.v1 = magnet(snap(l[iv]), h[iv]); }
  } else if (k === 'fret' && SB.fret && S.down) {
    const f = SB.fret, [iu, iv] = UV[f.ax];
    if (f.stage === 'mark') { const l = facePoint(f.p, f.ax, f.s); if (!l) return; if (f.shape === 'free') { const q = f.path[f.path.length - 1]; if (Math.hypot(l[iu] - q[0], l[iv] - q[1]) > 0.08 && f.path.length < 4000) f.path.push([l[iu], l[iv]]); } else { f.u1 = snap(l[iu]); f.v1 = snap(l[iv]); } }
    else { if (f.need || f.wait) return; const moved = Math.abs(dy); if (moved < 0.5) return; S.spd = lerp(S.spd, moved / dtm * 1000, 0.3); S.sawDir = dy > 0 ? 1 : -1; f.prog += moved * 0.02 * t.rate / SPECIES[f.p.sp].hard / clamp(half(f.p)[f.ax] * 2 / 1.8, 0.6, 3);
      if (Math.random() < 0.5) { const w = tools[t.m].position; dust(w.x, w.y, w.z, 1, 1, 8, 0); } if (f.prog >= f.len) fretFinish(t); }
  } else if (SB.noRoom && ROOMLESS[k] && S.down) { return;
  } else if (k === 'rasp' && S.down) {
    S.sandSpd = lerp(S.sandSpd, px / dtm * 1000, 0.3); if (!SB.rasp || SB.knifed) return; SB.acc += t.pull ? Math.max(0, dy) : px; if (SB.acc >= t.pass) { SB.acc = 0; raspCut(SB.rasp, t); SB.rasp = SB.raspHold = null; if (t.knife) SB.knifed = true; }      // a drawknife cuts only as it is drawn toward you (down the screen); a knife one facet a stroke
  } else if (SB.pen && S.down) { S.sandSpd = lerp(S.sandSpd, px / dtm * 1000, 0.3); penMove();
  } else if (SB.stroke && S.down) {
    S.sandSpd = lerp(S.sandSpd, px / dtm * 1000, 0.3); strokeAt(sbPick(), S.sandSpd);
  } else if (k === 'shave' && S.down) {
    const pk = sbPick(); if (!pk) return; const p = pk.object.userData.p, f = faceOf(pk); if (offStroke(p, f)) return;
    const oc = markFace(p, pk).oc; if (p.st.kind !== 'box' || f.ax === 0 || oc) { S.sandSpd = lerp(S.sandSpd, px / dtm * 1000, 0.3); SB.acc += px; if (SB.acc < t.pass) return; SB.acc = 0;      // a shaving along a dowel; an end's edge, or a sawn curve's, chamfered (07f-round.js)
      let q = null; if (f.ax === 0 || oc) { const e = endEdge(p, pk); if (e) q = raspCut({ p, e }, { sizes: [t.cut], len: 4, leaves: 0 }); } else { const F = facetAt(p, pk, SHAVELEN); if (F) q = facetCut(p, F, t.cut, Math.min(p.rough, t.leaves)); } if (q && SB.plf) SB.plf.p = q; return; }
    const l = p.mesh.worldToLocal(VA.copy(pk.point)), i = l.y > 0 ? (l.z > 0 ? 0 : 1) : (l.z > 0 ? 3 : 2);
    S.sandSpd = lerp(S.sandSpd, px / dtm * 1000, 0.3); SB.acc += px; if (Math.random() < 0.4) dust(pk.point.x, pk.point.y + 0.3, pk.point.z, 1, 2, 8, 0);
    if (SB.acc >= t.pass * clamp(p.L / 40, 0.6, 3)) { SB.acc = 0; const r = Math.min(p.er[i] + t.cut, p.hz * 2 - p.er[i ^ 1], p.hy * 2 - p.er[3 - i]); if (r > p.er[i] + 1e-4) { p.er[i] = r; p.rough = Math.min(p.rough, t.leaves); applyLook(p); regeo(p); scratch(); } else if (toastT <= 0) toast('That corner is as round as it can go.'); }
  } else if (k === 'sand' && S.down) {
    const pk = sbPick(); if (!pk) return; const p = pk.object.userData.p; S.sandSpd = lerp(S.sandSpd, px / dtm * 1000, 0.3); rubOff(p, pk, 2.6);
    p.rough = Math.max(0, p.rough - px * 0.0022 / (1 + p.L * p.hz * 2 / 500)); applyLook(p);
    if (p.rough < 0.1 && p.marks.length) { for (const m of p.marks) p.mesh.remove(m.mesh); p.marks.length = 0; }
    if (Math.random() < 0.4) dust(pk.point.x, pk.point.y + 0.2, pk.point.z, 1, 2, 5, 0);
  } else if (k === 'plane' && S.down) {
    const pk = sbPick(); if (!pk) return; const p = pk.object.userData.p, f = faceOf(pk), rd = p.st.kind !== 'box' && f.ax !== 0; if (!loose(p) || offStroke(p, f)) return;
    S.sandSpd = lerp(S.sandSpd, px / dtm * 1000, 0.3); SB.acc += px; if (Math.random() < 0.5) dust(pk.point.x, pk.point.y + 0.3, pk.point.z, 1, 3, 9, 0);
    if (SB.acc >= t.pass * clamp((f.ax === 0 ? Math.max(p.hy, p.hz) * 2 : p.L) / 40, 0.6, 3)) { SB.acc = 0;      // end grain: its length; a dowel's side: a shaving along it (07f-round.js)
      let q = null; if (f.ax === 0) q = planeEnd(p, f, t); else if (rd) { const F = facetAt(p, pk, Infinity, true); if (F) q = facetCut(p, F, t.cut, Math.min(p.rough, t.leaves)); } else q = shave(p, f, t); if (q && SB.plf) SB.plf.p = q; }
  }
}
/* A plane stays on the face it was set to: a stroke that runs off it onto another face does nothing there. Round a dowel's side it is all one face; and a spokeshave
   works a corner, which belongs to the two faces either side of it. Neither runs from the side of a part onto its end. */
const offStroke = (p, f) => { const o = SB.plf; return !!o && (o.p !== p || (o.ax === 0) !== (f.ax === 0) || (p.st.kind === 'box' && tool().kind === 'plane' && (o.ax !== f.ax || o.sg !== f.sg))); };
function shave(p, f, t) {                                    // take one shaving off a face or an edge
  const w = f.ax === 2 ? p.st.w - t.cut : p.st.w, th = f.ax === 1 ? p.st.t - t.cut : p.st.t; if (Math.min(w, th) < 0.3) { if (toastT <= 0) toast('Any thinner and it will split.'); return; }
  const c = [0, 0, 0]; c[f.ax] = -f.sg * t.cut / 2; const was = SB.sel === p, q = remake(p, { st: mkStock(w, th), c, shave: h => h.ax === f.ax && h.sg === f.sg ? t.cut : 0, keepA: (ax, sg) => !(ax === f.ax && sg === f.sg) });
  q.rough = Math.min(p.rough, t.leaves); applyLook(q); removePiece(p); if (was) SB.sel = q; scratch(); sbRefresh(); return q;
}
function sbFinishCut() {
  const c = SB.cut, p = c.p, was = SB.sel === p; let a; if (c.down) return downDone(c); if (c.rip && ripSlab(p, c.N)) return ripDone(c);
  if (c.rip) {
    const wa = c.lx + p.hz - c.k / 2, wb = p.hz - c.lx - c.k / 2, tl = Math.tan(p.skL), tr = Math.tan(p.skR);
    const half = (w, zc) => remake(p, { st: mkStock(w, p.st.t), L: p.L + (tr - tl) * zc, c: [(tr + tl) * zc / 2, 0, zc], er: zc < c.lx ? [0, p.er[1], p.er[2], 0] : [p.er[0], 0, 0, p.er[3]], keepA: (ax, sg) => !(ax === 2 && sg === (zc < c.lx ? 1 : -1)), keepH: h => (h.p[2] < c.lx) === (zc < c.lx) && Math.abs(h.p[2] - c.lx) > h.d / 2, keepM: m => !m.along || m.a === 1 || (m.z < c.lx) === (zc < c.lx) });
    a = half(wa, -p.hz + wa / 2); half(wb, p.hz - wb / 2); toast((c.ln ? mm2 : mm1)(wa) + ' mm and ' + (c.ln ? mm2 : mm1)(wb) + ' mm wide.');
  } else if (c.flush) {                                      // a peg sawn off level with the face it stood out of: what is left stays in its hole, and in its joint
    const f = c.flush, la = p.L - f.proud, lb = f.proud - c.k;
    a = remake(p, { L: la, c: [-f.sg * f.proud / 2, 0, 0], keepM: m => m.along || f.sg * m.x < p.hx - f.proud }); a.grp = p.grp;
    if (lb >= 0.2) remake(p, { L: lb, c: [f.sg * (p.hx - lb / 2), 0, 0], keepM: m => !m.along && f.sg * m.x > p.hx - lb }).float = false; toast('Sawn off flush. ' + mm2(f.proud) + ' mm came off.');
  } else {
    const la = c.lx + p.hx - c.k / 2, lb = p.hx - c.lx - c.k / 2;
    a = remake(p, { L: la, c: [-p.hx + la / 2, 0, 0], skR: c.a, keepA: (ax, sg) => !(ax === 0 && sg > 0), keepH: h => h.p[0] < c.lx, keepM: m => m.along || m.x < c.lx });
    remake(p, { L: lb, c: [p.hx - lb / 2, 0, 0], skL: c.a, keepA: (ax, sg) => !(ax === 0 && sg < 0), off: p.off + la + c.k, keepH: h => h.p[0] >= c.lx, keepM: m => m.along || m.x >= c.lx }); toast((c.ln ? cmS : cm1)(la) + ' cm and ' + (c.ln ? cmS : cm1)(lb) + ' cm.');      // as the hint gave them: as drawn, when it was on a line
  }
  const w = p.mesh.localToWorld(c.rip ? V3(0, 0, c.lx) : V3(c.lx, 0, 0)); dust(w.x, w.y, w.z, 22, p.hz * 2, 14, 0);
  removePiece(p); SB.cut = null; S.spd = 0; clack(); if (was) SB.sel = a; setTool(SB.tool); settleAll(); sbRefresh();
}
function sbKey(k, e) {
  if (tool().kind === 'dist' && tapeKey(k, e)) return true;
  const i = SLOTKEYS.indexOf(k); if (k.length === 1 && i >= 0) { selectSlot(SLOTS[i][0]); return true; }
  if (k === 'tab') { openChest(); return true; }
  if (k === '0') { openTimber(); return true; }
  if (k === '[' || k === ']') { stepOpt(k === ']' ? 1 : -1, e.shiftKey); return true; }
  if (k === 'c') { const tk = tool().kind; if (tk === 'mark' && !tool().along) { if (e.shiftKey) SB.sqFlip = !SB.sqFlip; else SB.mflip = !SB.mflip; SB.fine = null; renderOpts(); } else if (tk === 'brush') { SB.face = !SB.face; renderOpts(); } else if (tk === 'chisel') { SB.dove = !SB.dove; renderOpts(); } else if (tk === 'fret') { if (!SB.fret) { SB.fshape = (SB.fshape + 1) % FSHAPES.length; renderOpts(); } } else toggleRip(); return true; }
  if (k === 'v') { toggleGhost(); return true; }
  if (k === ',' || k === '.' || k === '<' || k === '>') {      // the tool turned in the hand, or tipped
    if (SB.tool !== 'hand' && tool().kind !== 'dist') { const g = SB.grip[SB.tool] || (SB.grip[SB.tool] = [0, 0]); if (k === ',' || k === '.') g[0] += (k === ',' ? 1 : -1) * Math.PI / 12; else g[1] = clamp(g[1] + (k === '>' ? 1 : -1) * Math.PI / 18, -0.7, 0.7); renderOpts(); } return true; }
  if (k === 'escape') { if (SB.cut && SB.cut.down) { downDone(SB.cut); return true; } SB.meas = null; CAL.pin = null; if (SB.chop) endChop(); if (SB.fret) { SB.fret = null; meter(null); } if (SB.nailing) { if (!SB.nailing.p.gone) pullNail(SB.nailing.p, SB.nailing.n); SB.nailing = null; } return true; }
  if (k === 'home' || k === 'h') { fitAll(); return true; }
  if (k === 'z') { const pk = sbPick(), p = pk ? pk.object.userData.p : SB.sel; if (p) lookAt(gbox(groupOf(p)).clone(), 4.4, true); return true; }
  const t = tool();
  if ((k === 'arrowleft' || k === 'arrowright') && (t.kind === 'mark' || t.kind === 'saw') && !SB.cut) { if (SB.hx != null) SB.fine = (SB.fine == null ? SB.hx : SB.fine) + (k === 'arrowleft' ? -0.05 : 0.05); return true; }
  const p = SB.sel; if (!p || SB.cut || SB.drill || SB.chop || SB.fret) return false; const ps = groupOf(p), big = e.shiftKey ? 1 : 0.1, small = e.shiftKey ? Math.PI / 12 : Math.PI / 2;
  const nudge = (x, z) => { sweep(ps, x, 0, z); if (!p.float) fall(ps); };
  if (ps.length > 1 && SB.hold !== p.grp && ['r', 't', 'f', 'x', 'n', 'delete', 'backspace', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'pageup', 'pagedown'].includes(k)) { toast('Only one part of a joined piece is selected. Double-click the piece with the Hand to pick up the whole of it.'); return true; }
  if (k === 'r') turn(ps, AXV[1], small); else if (k === 't') turn(ps, AXV[0], small); else if (k === 'f') turn(ps, AXV[2], small);
  else if (k === 'g') sbGlue(p); else if (k === 'u') knock(p); else if (k === 'j') sbFit(p); else if (k === 'n') copyParts(p, e.shiftKey ? 0 : null);
  else if (k === 'x') { for (const q of ps) q.float = false; settleAll(); thunk(); }
  else if (k === 'delete' || k === 'backspace') { for (const q of ps) removePiece(q); settleAll(); sbRefresh(); }
  else if (k === 'arrowleft') nudge(-big, 0); else if (k === 'arrowright') nudge(big, 0); else if (k === 'arrowup') nudge(0, -big); else if (k === 'arrowdown') nudge(0, big);
  else if (k === 'pageup') { sweep(ps, 0, big, 0); for (const q of ps) q.float = true; }
  else if (k === 'pagedown') { sweep(ps, 0, -Math.min(big, gbox(ps).min.y), 0); for (const q of ps) q.float = true; }
  else return false;
  return true;
}

/* ---------- the camera in the workshop. The view turns about what is under the pointer, or the selected piece, or everything on the bench, so that what you are looking at stays where it is.
   Turn: drag empty space, right-drag, middle-drag, Alt-drag anywhere, two fingers on a trackpad, or the view ball. Slide: the same with Shift. Zoom: wheel, pinch, or Ctrl-middle-drag. */
const VW = { piv: V3(0, 0, 0), q0: new THREE.Quaternion(), q1: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YXZ'), pend: null, wheelT: 0, scroll: null, sig: '', drag: null,
  ends: [['F', 0, 0, 1, '#2c5d8a'], ['R', 1, 0, 0, '#c2452d'], ['T', 0, 1, 0, '#3f7d4e'], ['B', 0, 0, -1, '#2c5d8a'], ['L', -1, 0, 0, '#c2452d']], at: [] };
try { VW.scroll = localStorage.getItem('mt-scroll2'); } catch (e) {}
function viewPivot(pick) {
  const pk = pick ? sbPick() : null; if (pk) return VW.piv.copy(pk.point);
  const ps = SB.sel && !SB.sel.gone ? groupOf(SB.sel) : SB.pieces; if (ps.length) return gbox(ps).getCenter(VW.piv);
  return VW.piv.copy(cam.t).add(cam.pan);
}
function orbitBy(daz, dpol, glide) {                         // the camera and the point it looks at go round the pivot together
  const pol0 = clamp(cam.pol + cam.upol, 0.03, 1.56), pol1 = clamp(pol0 + dpol, 0.03, 1.56), az0 = cam.az + cam.uaz, az1 = az0 + daz;
  VW.q0.setFromEuler(VW.e.set(pol0, az0, 0)).invert(); VW.q1.setFromEuler(VW.e.set(pol1, az1, 0)).multiply(VW.q0);
  cam.pan.copy(VA.copy(cam.t).add(cam.pan).sub(VW.piv).applyQuaternion(VW.q1).add(VW.piv)).sub(cam.t); cam.uaz = az1 - cam.az; cam.upol = pol1 - cam.pol; cam.fast = glide ? 0 : 0.4;
}
function viewTo(az, pol) {                                   // look from one side, going the short way round, with the piece in the middle of the view
  viewPivot(false); cam.pan.copy(VW.piv).sub(cam.t); const az0 = cam.az + cam.uaz; let d = (az == null ? 0 : az - az0) % 6.283185307; if (d > Math.PI) d -= 6.283185307; if (d < -Math.PI) d += 6.283185307; orbitBy(d, pol - clamp(cam.pol + cam.upol, 0.03, 1.56), true);
}
function viewGrab(e) {                                       // is this press of the left button for the view? Yes with Alt held, and yes on empty space when no tool is in the middle of something
  if (e.altKey) { orbit = e.shiftKey ? 'pan' : true; viewPivot(true); return true; }
  if (SB.cut || SB.drill || SB.drag || SB.stroke || SB.pen || SB.tsl || SB.nailing || SB.chop || SB.fret) return false; const pk = sbPick();
  if (!pk) { VW.pend = { x: e.clientX, y: e.clientY, shift: e.shiftKey }; return true; }
  const p = pk.object.userData.p; if (SB.tool !== 'hand' || loose(p) || SB.hold === p.grp) return false;
  // a joined piece is picked up with a double-click. One press on it only selects the part under the pointer, and a drag from it turns the view about that spot
  const now = performance.now(), twice = SB.clickG === p.grp && now - SB.clickT < 450; SB.clickG = p.grp; SB.clickT = now; if (twice) { SB.hold = p.grp; return false; }
  VW.pend = { x: e.clientX, y: e.clientY, shift: e.shiftKey, part: p, at: pk.point.clone() }; return true;
}
function viewWheel(e) {                                      // scrolling zooms toward the pointer, and so does a pinch. Only if it is asked for do two fingers on a trackpad turn the view instead, and slide it with Shift. With Option they turn what is in hand (handWheel)
  const now = performance.now(), wd = e.wheelDeltaY, wheel = e.deltaMode !== 0 || (e.deltaX === 0 && !!wd && Math.abs(wd) % 120 === 0);
  if (e.ctrlKey || e.metaKey) return sbWheel(e.deltaY * (wheel ? 1 : 7));
  if (e.altKey) return handWheel(e, wheel);
  if (VW.scroll !== 'turn') return sbWheel(e.deltaY);
  if (now - VW.wheelT > 250) viewPivot(true); VW.wheelT = now; if (e.shiftKey) { camPan(-e.deltaX, -e.deltaY); cam.fast = 0.4; } else orbitBy(e.deltaX * 0.004, e.deltaY * 0.0035);
}
/* Option (Alt) and two fingers turn what is in hand, not the view: the tool, smoothly, the way , . < > do in steps; or, with the Hand, the piece picked out, a click of 15° at a time.
   One gesture moves one way only: the first few pixels decide whether it turns (side to side) or tips (up and down). A pause of a third of a second starts a new one. */
const ALTW = { t: 0, ax: -1, acc: 0, run: [0, 0], said: false, STEP: 90 };   // STEP: pixels of travel for each 15° click of a piece. A trackpad's coasting after the fingers lift is a few dozen more, so a click is not added by it alone
const handBusy = () => performance.now() - ALTW.t < 350;
function handWheel(e, wheel) {
  const now = performance.now(), k = wheel ? 0.4 : 1; let dx = e.deltaX * k, dy = e.deltaY * k; if (e.shiftKey && !dx) { dx = dy; dy = 0; }      // a mouse wheel with Shift held sends its turn as sideways
  if (now - ALTW.t > 330) { ALTW.ax = -1; ALTW.acc = 0; ALTW.run[0] = ALTW.run[1] = 0; ALTW.said = false; } ALTW.t = now;
  if (ALTW.ax < 0) { ALTW.run[0] += dx; ALTW.run[1] += dy; const a = Math.abs(ALTW.run[0]), b = Math.abs(ALTW.run[1]); if (Math.max(a, b) < 6) return; ALTW.ax = a >= b ? 0 : 1; dx = ALTW.run[0]; dy = ALTW.run[1]; }
  const d = ALTW.ax === 0 ? dx : dy, t = tool();
  if (t.id !== 'hand') {                                     // the tool in the hand
    if (SB.cut || SB.fret || t.kind === 'dist') return; const g = SB.grip[t.id] || (SB.grip[t.id] = [0, 0]), was = !!(g[0] || g[1]);
    if (ALTW.ax === 0) g[0] -= d * 0.006; else if (!FLAT[t.kind]) g[1] = clamp(g[1] + d * 0.004, -0.7, 0.7); else return;
    if (was !== !!(g[0] || g[1])) renderOpts(); return; }
  const p = SB.sel; if (!p || p.gone) { if (!ALTW.said) { ALTW.said = true; toast('Click a piece with the Hand first, then Option and two fingers turn it.'); } return; }
  if (groupOf(p).length > 1 && SB.hold !== p.grp) { if (!ALTW.said) { ALTW.said = true; toast('Only one part of a joined piece is picked out. Double-click it, or press Pick up the whole piece, to turn the whole of it.'); } return; }
  if (SB.cut || SB.drill || SB.chop || SB.fret || SB.drag) return;
  ALTW.acc += d; while (Math.abs(ALTW.acc) >= ALTW.STEP) { const s = Math.sign(ALTW.acc); ALTW.acc -= s * ALTW.STEP;
    if (ALTW.ax === 0) turn(groupOf(p), AXV[1], -s * Math.PI / 12); else layTurn(p, 0, s, Math.PI / 12); thunk(); }
}
function camPan(dx, dy) { const s = cam.cd * 2 * Math.tan(Math.PI / 10) / window.innerHeight, e = camera.matrixWorld.elements; cam.pan.x -= (e[0] * dx - e[4] * dy) * s; cam.pan.y -= (e[1] * dx - e[5] * dy) * s; cam.pan.z -= (e[2] * dx - e[6] * dy) * s; }
function sbWheel(d) { const old = cam.zoom; cam.zoom = clamp(old * Math.exp(d * 0.0012), 0.03, 2.6); cam.fast = 0.4; const k = 1 - cam.zoom / old, h = S.hover; if (h) { cam.pan.x += (h.x - cam.t.x - cam.pan.x) * k; cam.pan.y += (h.y - cam.t.y - cam.pan.y) * k; cam.pan.z += (h.z - cam.t.z - cam.pan.z) * k; } }
function drawBall() {                                        // the view ball: which way the bench is facing. Drag it to turn the view, click a letter to look from the front, the right, the top, the back or the left
  const cv = $('ball'), e = camera.matrixWorldInverse.elements, sig = [e[0], e[1], e[2], e[4], e[5], e[6]].map(v => v.toFixed(3)).join(); if (sig === VW.sig) return; VW.sig = sig;
  const g = cv.getContext('2d'), W = cv.width, c = W / 2, R = W * 0.34; g.clearRect(0, 0, W, W); g.fillStyle = 'rgba(21,18,15,.55)'; g.beginPath(); g.arc(c, c, c - 2, 0, 6.2832); g.fill();
  VW.at = VW.ends.map(a => ({ a, x: c + (e[0] * a[1] + e[4] * a[2] + e[8] * a[3]) * R, y: c - (e[1] * a[1] + e[5] * a[2] + e[9] * a[3]) * R, z: e[2] * a[1] + e[6] * a[2] + e[10] * a[3] })).sort((p, q) => p.z - q.z);
  g.lineWidth = W / 42; g.font = '600 ' + W / 8.4 + 'px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const p of VW.at) { const main = 'FRT'.indexOf(p.a[0]) >= 0; g.globalAlpha = 0.55 + 0.45 * clamp(p.z + 0.6, 0, 1); if (main) { g.strokeStyle = p.a[4]; g.beginPath(); g.moveTo(c, c); g.lineTo(p.x, p.y); g.stroke(); }
    g.fillStyle = main ? p.a[4] : 'rgba(21,18,15,.9)'; g.strokeStyle = p.a[4]; g.beginPath(); g.arc(p.x, p.y, W / 10.5, 0, 6.2832); g.fill(); g.stroke(); g.fillStyle = '#efe7d3'; g.fillText(p.a[0], p.x, p.y + W / 120); }
  g.globalAlpha = 1;
}
function ballSetup() {
  const cv = $('ball'), b = $('bScroll'), show = () => { b.textContent = VW.scroll === 'turn' ? 'Scroll: turns the view' : 'Scroll: zooms'; }; show();
  b.title = 'What two fingers on a trackpad do. Click to choose: zoom toward the pointer, or turn the view (then pinch zooms and Shift slides). Whichever it is, Option (Alt) and two fingers turn what is in hand: the tool, or with the Hand the piece picked out.'; b.addEventListener('click', () => { b.blur(); VW.scroll = VW.scroll === 'turn' ? null : 'turn'; try { if (VW.scroll) localStorage.setItem('mt-scroll2', VW.scroll); else localStorage.removeItem('mt-scroll2'); } catch (e) {} show(); });
  cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch (_) {} VW.drag = { x: e.clientX, y: e.clientY, far: 0 }; viewPivot(false); e.preventDefault(); });
  cv.addEventListener('pointermove', e => { const d = VW.drag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.far += Math.abs(dx) + Math.abs(dy); if (d.far > 4) orbitBy(-dx * 0.014, -dy * 0.012); });
  const up = e => { const d = VW.drag; VW.drag = null; if (!d || d.far > 4) return; const r = cv.getBoundingClientRect(), k = cv.width / r.width, x = (e.clientX - r.left) * k, y = (e.clientY - r.top) * k; let best = null, bd = cv.width / 7;
    for (const p of VW.at) { const q = Math.hypot(p.x - x, p.y - y) - p.z * 2; if (q < bd) { bd = q; best = p.a[0]; } } if (best === 'T') viewTo(null, 0.03); else if (best) viewTo({ F: 0, R: Math.PI / 2, B: Math.PI, L: -Math.PI / 2 }[best], 1.5); canvas.focus(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { VW.drag = null; });
}
function lookAt(b, pad, centre) {                            // bring a box into view. Unless centre is set, it is placed clear of the panel on the left
  const c = b.getCenter(V3(0, 0, 0)), r = b.getSize(V3(0, 0, 0)).length() / 2; cam.zoom = clamp(r * (pad || 3.4) / cam.d / Math.max(1, 1.55 / camera.aspect), 0.03, 2.6); cam.pan.set(c.x - cam.t.x, c.y - cam.t.y, c.z - cam.t.z);
  if (!centre && SB.plan) { const sh = 147 / window.innerWidth * 2 * cam.d * cam.zoom * Math.tan(Math.PI / 10) * Math.max(camera.aspect, 1.55), az = cam.az + cam.uaz; cam.pan.x -= Math.cos(az) * sh; cam.pan.z += Math.sin(az) * sh; }
}
function fitAll() { const b = new THREE.Box3(V3(-70, 0, -30), V3(70, 6, 30)); for (const p of SB.pieces) b.union(p.box); if (SB.ghost && SB.ghostOn) b.union(B2.setFromObject(SB.ghost)); lookAt(b, 3.3); }
canvas.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });
