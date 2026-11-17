// Kerf · The T-slot (keyhole) cutter: a disc on a thin shank, put in the drill in place of a bit. It goes down into a hole, opens it out, and is run along under the face.
'use strict';
/* As on film (notes.md: Infinity's keyhole and T-slot bits, Woodworker's Journal): the cutter is plunged at one end, slid along, and comes back to the entry to be lifted out, since
   its head is caught under the face. What it leaves is a round entry, a narrow slot at the face as wide as the shank, and under it a wider channel as wide as the head: a
   wheel or a button-headed peg dropped in at the entry runs along the channel and cannot be lifted out anywhere but there.
   The cut is two stacked prisms of the usual kind (cutShapes): the neck from the face down to the channel, the channel from there to the floor; the entry is a third, the
   head's width all the way down. A drilled hole as wide as the head is where it starts: the head cuts only at its rim, sideways, and cannot open out a smaller hole (docs/tool-use: a T-slot bit enters by a relief cut or a hole at least its own size).
   SB.tsl: { p, ax, sg, c: the entry's middle [u, v], D: how deep the channel's floor is, cut: the cutter, plunge: how deep it has gone, dir: [axis, sign] once it is run, len, cuts }. */
const TSL = { head: null }, ROUNDSLOT = 'On a dowel this cutter only goes into the flat end: the drill has to slide along a flat face, and the round side has none.';      // a dowel's end is a flat face like a board's
function tslotCutter(t) { const c = t.cutters[Math.min(t.cutters.length - 1, SB.size[t.id] == null ? 0 : SB.size[t.id])]; return { R: c[0] / 2, H: c[1], r: c[2] / 2 }; }
function stadiumPts(c0, c1, r, k) {                          // a slot with round ends, from c0 to c1 on the face, r across: its points anticlockwise and its two ends as arcs. One point: a circle
  const du = c1[0] - c0[0], dv = c1[1] - c0[1], L = Math.hypot(du, dv);
  if (L < 0.01) { const n = 2 * k, R = r / Math.cos(Math.PI / n), pts = []; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 2 * Math.PI; pts.push([c0[0] + R * Math.cos(a), c0[1] + R * Math.sin(a)]); } return { pts, arcs: [[0, n, c0[0], c0[1]]] }; }
  const R = r / Math.cos(Math.PI / (2 * k)), th = Math.atan2(dv, du), pts = [];
  for (let i = 0; i <= k; i++) { const a = th - Math.PI / 2 + i / k * Math.PI; pts.push([c1[0] + R * Math.cos(a), c1[1] + R * Math.sin(a)]); }
  for (let i = 0; i <= k; i++) { const a = th + Math.PI / 2 + i / k * Math.PI; pts.push([c0[0] + R * Math.cos(a), c0[1] + R * Math.sin(a)]); }
  return { pts, arcs: [[0, k, c1[0], c1[1]], [k + 1, 2 * k + 1, c0[0], c0[1]]] };
}
function tslotCuts(s) {                                      // the cuts as they stand: the entry, and once it is run, the neck and the channel
  const h = half(s.p), f = s.sg * h[s.ax], at = d => f - s.sg * d, span = (d0, d1) => [Math.min(at(d0), at(d1)), Math.max(at(d0), at(d1))], { R, H, r } = s.cut;
  const ent = stadiumPts(s.c, s.c, R, 12), [e0, e1] = span(s.plunge, -1), out = [{ ax: s.ax, a0: e0, a1: e1, pts: ent.pts, arcs: ent.arcs, sh: 0.5 }];
  if (s.dir && s.len > 0.02) { const [iu, iv] = UV[s.ax], end = s.c.slice(); end[s.dir[0] === iu ? 0 : 1] += s.dir[1] * s.len;
    const neck = stadiumPts(s.c, end, r, 8), ch = stadiumPts(s.c, end, R, 12), [n0, n1] = span(s.D - H + 0.001, -1), [c0, c1] = span(s.D, s.D - H);
    out.push({ ax: s.ax, a0: n0, a1: n1, pts: neck.pts, arcs: neck.arcs, sh: 0.5 }, { ax: s.ax, a0: c0, a1: c1, pts: ch.pts, arcs: ch.arcs, sh: 0.5 }); }
  return out;
}
function tslotApply(s) {                                     // the cuts put in the part in place of the last ones, so that what was cut before is not worked out again
  const p = s.p, now = tslotCuts(s); for (const k of s.cuts) { const i = p.cuts.indexOf(k); if (i >= 0) p.cuts.splice(i, 1); } p.cuts.push(...now); s.cuts = now; regeo(p); s.dirty = false; s.t = 0;
}
function tslotHole(p) {                                      // the drilled hole whose mouth the pointer is over, by where it is on the screen: over a hole the pointer is on its wall, not on a face
  let best = null, bd = Infinity; const W = window.innerWidth, H = window.innerHeight;
  for (const h of p.holes) { if (!realHole(h)) continue; const l = h.p.slice(); l[h.ax] = h.sg * half(p)[h.ax]; const k = pxPerCm(p, V3(l[0], l[1], l[2]), UV[h.ax][0]), w = p.mesh.localToWorld(V3(l[0], l[1], l[2]));
    const sp = w.project(camera), d = Math.hypot((sp.x + 1) / 2 * W - mouse.cx, (1 - sp.y) / 2 * H - mouse.cy); if (sp.z < 1 && d < Math.max(h.d / 2 * k + 8, 14) && d < bd) { bd = d; best = h; } }
  return best;
}
function tslotDown(pk, p, t) {
  if (!p) return; SB.sel = p; const h = tslotHole(p); if (p.st.kind !== 'box' && (h ? h.ax !== 0 : Math.abs(pk.face.normal.x) <= 0.7)) { toast(ROUNDSLOT); return; } if (!h) { toast('Drill a hole first, as wide as the cutter\'s head (key 5): the cutter goes down it, then runs along under the surface.'); return; } const f = { ax: h.ax, sg: h.sg };
  if (!loose(p)) { toast('Glued parts can\'t be cut. Knock it loose with the mallet first.'); return; }
  const cut = tslotCutter(t), T = half(p)[f.ax] * 2, [iu, iv] = UV[f.ax]; if (h.d < cut.R * 2 - 0.02) { toast('The cutter\'s head is ' + dim(cut.R * 2) + ' mm wide and won\'t fit down a smaller hole. Drill a ' + dim(cut.R * 2) + ' mm hole first, or press [ for the smaller cutter.'); return; }      // a T-slot head cuts only at its rim, sideways: it goes in by a hole as wide as itself
  if (T < cut.H + 0.6) { toast('Too thin: this cutter needs at least ' + mm2(cut.H + 0.6) + ' mm of wood.'); return; }
  const D = clamp(h.through ? T : h.depth, cut.H + 0.3, T - 0.3);
  SB.tsl = { p, ax: f.ax, sg: f.sg, c: [h.p[iu], h.p[iv]], D, cut, plunge: h.tslD >= D - 1e-3 ? D : 0, dir: null, len: 0, cuts: [], t: 0, dirty: true, hole: h };
}
function tslotUp() {
  const s = SB.tsl; SB.tsl = null; meter(null); if (!s || s.p.gone) return; tslotApply(s); const p = s.p; if (s.plunge >= s.D - 1e-3) s.hole.tslD = s.D;      // pressed in again here, it is down already
  toast(s.len > 0.05 ? 'A slot ' + cm2(s.len) + ' cm long: ' + dim(s.cut.r * 2) + ' mm at the face, ' + dim(s.cut.R * 2) + ' mm under it, ' + mm2(s.cut.H) + ' mm high. The cutter came back out at the entry.' : 'The entry is opened out to Ø' + dim(s.cut.R * 2) + ', ' + mm2(s.plunge) + ' mm deep.' + (s.plunge >= s.D - 1e-3 ? ' Now hold the button and move along the board to run the slot.' : ''));
  tighten(p); settleAll(); sbRefresh(); scratch();
}
function tslotFrame(dt, t, pk, p, m) {                       // every frame: the cutter over a hole, or going down, or running along. Gives [text, posed, cutting]
  const cut = tslotCutter(t), u = tools[m].userData; tslotHead(cut); if (u.bit) u.bit.scale.set(cut.r / u.r0, 1, cut.r / u.r0);
  const s = SB.tsl;
  if (s && !s.p.gone) {
    const q = s.p, hard = SPECIES[q.sp].hard, [iu, iv] = UV[s.ax]; let going = false;
    if (S.down && s.plunge < s.D) { s.plunge = Math.min(s.D, s.plunge + dt * 0.55 / hard); s.dirty = true; going = true; }
    else if (S.down) {
      const l = facePoint(q, s.ax, s.sg * half(q)[s.ax]);
      if (l) { const du = l[iu] - s.c[0], dv = l[iv] - s.c[1];
        if (!s.dir && Math.hypot(du, dv) > 0.6) s.dir = Math.abs(du) >= Math.abs(dv) ? [iu, du > 0 ? 1 : -1] : [iv, dv > 0 ? 1 : -1];          // the way it is first pushed is the way the slot runs
        if (s.dir) { const a = s.dir[0], c = s.c[a === iu ? 0 : 1], lim = half(q)[a] - s.dir[1] * c + cut.R + 0.2, want = clamp((a === iu ? du : dv) * s.dir[1], 0, lim);
          if (want > s.len + 0.01) { s.len = Math.min(want, s.len + dt * 2.2 / hard); s.dirty = true; going = true; } } } }
    s.t += dt; if (s.dirty && (s.t > 0.08 || !going)) tslotApply(s);
    const l = [0, 0, 0]; l[s.ax] = s.sg * half(q)[s.ax]; l[iu] = s.c[0]; l[iv] = s.c[1]; if (s.dir) l[s.dir[0]] += s.dir[1] * s.len;
    drillPose(m, q, s.ax, s.sg, l, s.plunge, 40); aimAt(q.mesh.localToWorld(V3(l[0], l[1], l[2])), V3(0, 0, 0).copy(AXV[s.ax]).multiplyScalar(s.sg).applyQuaternion(q.mesh.quaternion));
    if (going) { aSet('drO', 'frequency', 82 + Math.random() * 8); aSet('drG', 'gain', 0.15); aSet('drNG', 'gain', 0.17); if (Math.random() < 0.5) { const w = AIM.at; dust(w.x, w.y + 0.3, w.z, 1, 2, 8, 0); } }
    if (s.plunge < s.D) { meter('Depth', mm2(s.plunge) + ' of ' + mm2(s.D) + ' mm', s.plunge / s.D, 0, 0, false); return ['Going down into the hole: ' + mm2(s.plunge) + ' of ' + mm2(s.D) + ' mm.', true, going]; }
    meter(null); return [s.dir ? 'The slot is ' + cm2(s.len) + ' cm long. Move along the board to make it longer, or let go to finish.' : 'Down to ' + mm2(s.D) + ' mm. Now move along the board to cut the slot.', true, going];
  }
  meter(null); if (!p) return [null, false, false];
  const h = tslotHole(p); if (p.st.kind !== 'box' && (h ? h.ax !== 0 : Math.abs(pk.face.normal.x) <= 0.7)) return [ROUNDSLOT, false, false];
  const f = h ? { ax: h.ax, sg: h.sg, l: h.p.slice() } : flatFace(p, pk); if (!f) return ['Point at a flat face, over a hole you have drilled.', false, false];
  const [iu, iv] = UV[f.ax], l = f.l.slice(); l[f.ax] = f.sg * half(p)[f.ax];
  drillPose(m, p, f.ax, f.sg, l, -1.2, 24);
  if (!h) return ['First drill a ' + dim(cut.R * 2) + ' mm hole, as wide as the cutter\'s head (key 5). The cutter goes down it, then runs along under the surface.', true, false];
  if (h.d < cut.R * 2 - 0.02) return ['The cutter\'s head is ' + dim(cut.R * 2) + ' mm wide and this hole only ' + dim(h.d) + ' mm, so it won\'t fit. Drill the hole out to ' + dim(cut.R * 2) + ' mm, or press [ for the smaller cutter.', true, false];
  aimAt(p.mesh.localToWorld(V3(l[0], l[1], l[2])), V3(0, 0, 0).copy(AXV[f.ax]).multiplyScalar(f.sg).applyQuaternion(p.mesh.quaternion));
  return ['Hold the button to take the cutter down this hole, then move along to cut a slot. The head is ' + dim(cut.R * 2) + ' mm wide and ' + mm2(cut.H) + ' mm tall.', true, false];
}
function tslotHead(cut) {                                    // the cutter's head on the end of the drill's shank: a steel disc, its underside at the tip
  const g = tools.drill; if (!g) return; let m = TSL.head;
  if (!m) { m = TSL.head = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 32), new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.85, roughness: 0.32 })); m.castShadow = true; g.add(m); }
  m.visible = !!cut; if (cut) { m.scale.set(cut.R, cut.H, cut.R); m.position.set(0, cut.H / 2, 0); }
}
