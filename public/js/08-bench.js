// Kerf · What happens every frame, and the plans.
'use strict';
/* Brushes, glue, the carving tools and the burner lean back toward your right hand, whichever side of the bench you stand: the turn about the face's normal that does it. */
const HYQ = new THREE.Quaternion(), HYV = [V3(0, 0, 0), V3(0, 0, 0)];
function handYaw(at, n) {
  const h = HYV[0].copy(at).sub(camera.position); h.y = 0; if (h.lengthSq() < 1e-6) h.set(0, 0, -1); h.normalize();
  const d = HYV[1].set(-h.x * 0.8 - h.z * 0.6, 0, -h.z * 0.8 + h.x * 0.6); HYQ.setFromUnitVectors(AXV[1], n).invert(); d.applyQuaternion(HYQ);
  return Math.atan2(-d.z, d.x);
}
/* ---------- every frame */
const angLabel = tilt => { const v = $('opts').querySelector('.val'), want = 'Angle ' + (tilt != null ? tilt + '°, your line' : SAW_ANGLES[SB.ang] + '°'); if (v && v.textContent.startsWith('Angle') && v.textContent !== want) v.textContent = want; };      // the saw's angle as set, or as the line it has caught is drawn, while it is on it
function sbUpdate(dt) {
  glueFrame(); undoWatch(dt);                               // glue dries a little; and if the bench has changed, how it stood before is put by for undo
  let text = null, sawOn = false, drOn = false, rub = false; SB.hx = null; ghostLine.visible = kerfPrev.visible = ringPrev.visible = outLine.visible = doneLine.visible = false; cutClear(); SB.swing = Math.max(0, SB.swing - dt); AIM.on = false;
  const kx = (SB.held.d ? 1 : 0) - (SB.held.a ? 1 : 0), kz = (SB.held.s ? 1 : 0) - (SB.held.w ? 1 : 0);
  if (kx || kz) { const az = cam.caz, v = 150 * dt * cam.zoom; cam.pan.x += (kx * Math.cos(az) + kz * Math.sin(az)) * v; cam.pan.z += (kz * Math.cos(az) - kx * Math.sin(az)) * v; }
  const t = tool(), k = t.kind, m = t.m, busy = SB.drag || SB.cut || SB.drill || SB.tsl, pk = busy ? null : sbPick(), p = pk ? pk.object.userData.p : null;
  if (pk) S.hover = pk.point.clone(); else { const q = pointOnY(0); S.hover = q ? q.clone() : null; }
  for (const n in tools) tools[n].visible = n === m && !(n === 'rulet' && rule.visible); tapeHide(); marksFrame(k); if (k !== 'tslot' && TSL.head) TSL.head.visible = false;
  let posed = false, aim = null, tline = null, ctag = null;
  if (SB.blow) { const b = SB.blow; b.t += dt; if (k !== 'mallet') SB.blow = null; else { if (!b.hit && b.t >= BLOW[1]) { b.hit = true; blowLands(b); } strikePose(m, b.at, b.n, blowRaise(b.t), 200); posed = true; if (b.t >= BLOW[3]) SB.blow = null; } }
  if (k === 'hand') { if (p) text = describe(p) + (loose(p) || SB.hold === p.grp ? '' : '. Double-click to pick it up.'); else if (SB.drag) text = describe(SB.drag.p); }
  else if (k === 'dist') { const a = SB.tAim = tapeAim(pk), on = a && !a.end; dot(2, on ? a.b.pt : null);
    if (on) { if (m === 'tape') tapeLay(a.a, a.b); else if (!(m === 'sashigane' && squareLay(m, a)) && !(m === 'rulet' && ruleLay(m, a))) toolOn(m, a.b.pt, a.b.n, 0.3, 0, 0.4, 0, 30); posed = true; aimAt(a.b.pt, a.b.n); tline = [a.a.pt, a.b.pt, tapeSays(a, t.unit)];
      showPrev(ghostLine, a.p, a.x, 0, 0, TB.pencil.lw || 0.07, a.p.hy * 2 + 0.04, a.p.hz * 2 + 0.04); }
    tapeKeys(a); text = a && a.end ? sizeOf(a.p) + '. Point along the part to measure it.' : a ? null : 'Point along a part. The ' + t.short.toLowerCase() + ' measures from its end to the pointer.'; }      // the reading stands over the tool, and what the keys do is at the foot of the screen: nothing lies over the blade
  else if (k === 'angle') { const ms = SB.meas; if (p) text = ms && ms.ang && !ms.b && ms.a !== p && SB.pieces.includes(ms.a) ? 'The angle between this part and the first one is ' + deg(Math.acos(Math.min(1, Math.abs(axisOf(p).dot(axisOf(ms.a)))))) + '.' : (Math.abs(axisOf(p).y) < 1e-3 ? 'This part lies level on the bench.' : 'This part leans ' + deg(Math.asin(Math.min(1, Math.abs(axisOf(p).y)))) + ' from the bench.') + ' Click it, then another part, to measure the angle between them.'; else text = 'Point at a part to see how far it leans. Click two parts to measure the angle between them.'; }
  else if (k === 'caliper') { const c = calFrame(dt, pk, p, m); text = c.text; posed = c.posed; ctag = c.tag; }
  else if (k === 'mark') {
    if (SB.pen && !SB.pen.p.gone) { const pe = SB.pen, q = pe.p, mk2 = pe.k, nl = V3(0, 0, 0).setComponent(pe.f, pe.fs), at = q.mesh.localToWorld(V3(0, 0, 0).setComponent(pe.ax, pe.ax ? mk2.z : mk2.x + Math.tan(mk2.t || 0) * mk2.s[1]).setComponent(pe.lat, mk2.s[1]).setComponent(pe.f, pe.d));   // the pencil running along the square, or a rule
      const n = nl.clone().applyQuaternion(q.mesh.quaternion), ax = VA.set(0, 0, 0).setComponent(pe.lat, 1).applyQuaternion(q.mesh.quaternion), run = V3(0, 0, 0).setComponent(pe.lat, 1).applyQuaternion(q.mesh.quaternion); if (pe.sq) squareAt(q, { point: at, object: q.mesh, face: { normal: nl } }, mk2.x, pe.side);
      toolOn(m, at, n, 0.02, 0, Math.atan2(-ax.z, ax.x) + 0.4 + Math.PI / 2 + (pe.sq && pe.side > 0 ? Math.PI : 0), 0, 40); AIM.u = run; posed = true; text = 'Drawing the line: ' + cm2(Math.abs(mk2.s[1] - mk2.s[0])) + ' cm so far.'; }
    else if (p && t.along) { const g = alongAt(p, pk, t);
      if (g.bad) text = g.bad;
      else if (g.round) { toolOn(m, pk.point, pickN(pk), 0.02, 0, 0.4, 0, 22); posed = true; text = 'Click to snap an ink line along its whole length here.' + (p.marks.some(k => k.along && !k.s && Math.abs(k.z - g.z) < 0.2) ? ' Shift-click rubs out the line already here.' : ''); }
      else { const h = [p.hx, p.hy, p.hz][g.a]; markPrev(p, { ax: g.a, v: g.z, f: g.f == null ? -1 : g.f, fs: g.fs }, t.lw); toolOn(m, pk.point, pickN(pk), 0.02, 0, 0.4, 0, 22); posed = true;
        text = 'Click to mark a line ' + (g.f === 0 ? 'across the end, ' : 'along the part, ') + cm2(g.z + h) + ' cm from one ' + (g.f === 0 || g.a !== 2 ? 'face' : 'edge') + ' and ' + cm2(h - g.z) + ' cm from the other.' + (g.oc ? ' It runs on sawn wood.' : '') + (p.marks.some(k => k.along && !k.kind && (k.a || 2) === g.a && Math.abs(k.z - g.z) < 0.2 && !k.s === !g.s) ? ' Shift-click rubs out the line already here.' : ''); } }
    else if (p) { const g = markAt(p, pk); if (g) {
      if (!g.ax && !g.oc && !g.round && !g.t) { const x = g.v, side = (g.tick && g.tick.from ? g.tick.from : -1) * (SB.sqFlip ? -1 : 1), at = squareAt(p, pk, x, side), ax = VA.set(1, 0, 0).applyQuaternion(p.mesh.quaternion);      // the square in the other hand (Shift-C puts it on the other side of the line), and the pencil against its blade, leaning away from it
        showPrev(ghostLine, p, x, 0, 0, t.lw, p.hy * 2 + 0.04, p.hz * 2 + 0.04); toolOn(m, at || pk.point, pickN(pk), 0.02, 0, Math.atan2(-ax.z, ax.x) + 0.4 + (at && side > 0 ? Math.PI : 0), 0, 22); AIM.u = V3(0, 0, 0).crossVectors(pickN(pk), ax); }
      else { if (!g.side) markPrev(p, g, t.lw); else if (!g.ax) showPrev(ghostLine, p, g.v, 0, 0, t.lw, p.hy * 2 + 0.04, p.hz * 2 + 0.04); const run = (g.t && !g.ax ? V3(Math.sin(g.t), 0, Math.cos(g.t)) : V3(0, 0, 0).setComponent(g.side ? (g.ax ? 0 : 1) : g.lat, 1)).applyQuaternion(p.mesh.quaternion);      // no square: a rule laid along the line (a bevel's blade, at an angle), or the hand alone
        toolOn(m, pk.point, pickN(pk), 0.02, 0, Math.atan2(-run.z, run.x) + 0.4 + Math.PI / 2, 0, 22); AIM.u = run.clone(); }
      posed = true; text = markSays(p, g); } }
  } else if (k === 'saw') {
    const c = SB.cut, a0 = SAW_ANGLES[SB.ang] * Math.PI / 180; let lab = null;
    if (c) {
      const q = c.p; sawPose(m, q, c.lx, c.a, c.down ? 'down' : c.rip, c.e, c.he - c.depth, (c.rip ? c.at : 0) + c.z * 0.6, 60); posed = sawOn = true;
      if (!c.flush) sawCut(q, c.lx, c.a, c.down ? 'down' : c.rip, c.e, t, c.depth, c.stop);      // the line it is following, the part sawn paler (08g-cutline.js)
      clipPlane.normal.copy(c.e).applyQuaternion(q.mesh.quaternion); clipPlane.constant = -clipPlane.normal.dot(q.mesh.localToWorld((c.down ? VA.copy(c.O) : c.rip ? VA.copy(c.N).multiplyScalar(c.lx) : VA.set(c.lx, 0, 0)).addScaledVector(c.e, c.he - c.depth)));
      if (c.down) text = 'Sawn ' + (Math.round(Math.min(c.depth, c.stop) * 10) / 10).toFixed(1) + ' of ' + cmS(c.stop) + ' cm' + (c.stop < c.p.hx * 2 - 1e-3 ? ', down to your line.' : ', right through.') + ' Press\u00a0Esc to stop here.';
      meter('Stroke speed', S.spd > FAST ? (t.bind ? 'too fast' : 'fast') : S.spd > 250 ? 'steady' : '', S.spd / (FAST * 1.5), 0.12, t.bind ? 1 / 1.5 : 1, t.bind && S.spd > FAST);
      aSet('sawBP', 'frequency', S.sawDir > 0 ? 2100 : 1450, 0.02); aSet('sawG', 'gain', clamp(S.spd / 1700, 0, 1) * 0.4 * (S.down ? 1 : 0));
    } else if (p) {
      const fl = endDown(p, pk) ? null : flushAt(p, pk.point);
      if (fl) { const x = fl.sg * (p.hx - fl.proud + t.kerf / 2); showPrev(kerfPrev, p, x, 0, 0, t.kerf, p.hy * 2 + 0.05, p.hz * 2 + 0.05); sawPose(m, p, x, 0, false, faceSign(p), p.hy + 1.2, 0, 22); aimSaw(p, x, 0, false, pk.point, faceSign(p)); posed = true; text = 'Click to saw off the ' + mm2(fl.proud) + ' mm that sticks out, flush with the surface.'; }
      else if (!loose(p)) text = 'Glued parts can\'t be sawn. Knock it loose with the mallet first.';
      else { const { w, rip, t: ta } = sawPick(p, pk.point);
        if (w.bad) { text = w.bad; sawUp(m, VA.set(pk.point.x, p.box.max.y, pk.point.z)); posed = true; }      // held up in the hand over it, pointing away, teeth down: ready, not cutting (07d-saw.js)
        else if (w.down) { const r = downFrame(p, pk, t, m); text = r[0]; posed = r[1]; }
        else { const e = w.e, a = rip ? 0 : ta != null ? ta : sawAngle(p, e, a0), N = rip ? ripN(p, e) : null, x = rip ? aimRip(p, pk.point, t.kerf, N) : aimX(p, pk.point, a, t.kerf), slot = t.spine && sawHalf(p, e) * 2 > t.spine + 1e-3 ? ', ' + cmS(t.spine) + ' cm deep (its stiff back stops it there)' : '', other = ' Press\u00a0C to cut ' + (rip ? 'across' : 'along') + ' the grain instead.',
            onLine = CATCH.on ? (slot ? ' The blade runs beside your line, on its waste side.' : ' The blade runs beside the line, so the line stays on the ' + (rip ? mm2(ripHalf(p, N) - CATCH.s * x - t.kerf / 2) + ' mm' : cmS(p.hx - CATCH.s * x - t.kerf / 2) + ' cm') + ' piece.') : CATCH.tick ? ' Only a small mark is here: draw a line across with the pencil (key 3) for the saw to follow.' : '', held = () => SAWHELD.on ? ' Clicking takes you round behind the line.' : '', tilt = Math.round(a * 1800 / Math.PI) / 10;      // as set, or as the line it has caught is drawn
          if (ta != null) lab = tilt;
          if (x == null) { text = sawNoRoom(rip, a); sawUp(m, VA.set(pk.point.x, p.box.max.y, pk.point.z)); posed = true; }      // held up over it, not cutting
          else if (blocked(p, x, a, rip, e)) text = 'Something is in the way of the saw. Move it clear first.';
          else if (rip) { const ws = ripHalf(p, N), he = sawHalf(p, e); showPrev(kerfPrev, p, N.x * x, N.y * x, N.z * x, p.ext * 2 + 0.05, he * 2 + 0.05, t.kerf); kerfPrev.rotation.set(Math.atan2(-N.y, N.z), 0, 0);      // the kerf the whole length, square to N
            sawPose(m, p, x, 0, true, e, he + 1.2, ripAt(p), 22); aimSaw(p, x, 0, true, pk.point, e); sawCut(p, x, 0, true, e, t); kerfPrev.visible = false; posed = true; const w1 = CATCH.on ? mm2 : mm1, wa = w1(x + ws - t.kerf / 2), wb = w1(ws - x - t.kerf / 2), side = p.st.kind !== 'box' ? 'side' : Math.abs(N.z) > 0.999 ? 'edge' : 'face';      // stopped short by a dozuki's back, it leaves a slot, not two pieces
            text = (slot ? 'Saws a slot along the grain' + (CATCH.on ? ' on your pencil line' : '') + ', ' + wa + ' mm from one ' + side + ' and ' + wb + ' mm from the other' + slot : 'Cuts along the grain' + (CATCH.on ? ' on your pencil line' : '') + ', into pieces ' + wa + ' mm and ' + wb + ' mm ' + (side === 'side' ? 'across' : side === 'edge' ? 'wide' : 'thick')) + '.' + onLine + held() + other; }
          else { showPrev(kerfPrev, p, x, 0, 0, t.kerf, p.hy * 2 + 0.05, (p.hz * 2 + 0.05) / Math.cos(a), a); sawPose(m, p, x, a, false, e, sawHalf(p, e) + 1.2, 0, 22); aimSaw(p, x, a, false, pk.point, e); sawCut(p, x, a, false, e, t); kerfPrev.visible = false; posed = true; const on = CATCH.on ? ' on your pencil line' : '', c1 = CATCH.on ? cmS : cm1; text = (slot ? 'Saws a slot across' + (a ? ' at ' + Math.abs(tilt) + '°' : '') + on + ', ' + c1(x + p.hx - t.kerf / 2) + ' cm from one end and ' + c1(p.hx - x - t.kerf / 2) + ' cm from the other' + slot : 'Cuts across' + (a ? ' at ' + Math.abs(tilt) + '°' : '') + on + ', into pieces ' + c1(x + p.hx - t.kerf / 2) + ' cm and ' + c1(p.hx - x - t.kerf / 2) + ' cm long') + '.' + onLine + held() + other; } } }
    }
    if (!c) angLabel(lab);
  } else if (k === 'drill') {
    const d = SB.drill, u = tools[m].userData, r = t.bits[bitI(t)] / 2; u.bit.scale.set(r / u.r0, 1, r / u.r0);
    if (d) {
      const h = d.h, q = d.p; if (t.power) { drillBy(dt * 1.15 / SPECIES[q.sp].hard * clamp(1.9 / (h.d / 2), 1, 2.4)); drOn = true; aSet('drO', 'frequency', 88 + Math.random() * 6); aSet('drG', 'gain', 0.16); aSet('drNG', 'gain', 0.14); u.bit.rotation.y += dt * 45; }
      else { rub = S.down; u.bit.rotation.y += S.sandSpd * dt * 0.02; }
      drillPose(m, q, h.ax, h.sg, h.p, h.depth, 40); posed = true; meter('Depth', mm2(h.depth).replace(/\.\d+$/, '') + ' of ' + dim(d.thick) + ' mm', h.depth / d.thick, 0, 0, false);
    } else {
      meter(null); const g = pk ? drillTarget(pk, t) : null;
      if (g && !g.bad) {
        if (ringPrev.parent !== g.p.mesh) g.p.mesh.add(ringPrev); ringPrev.visible = true; ringPrev.scale.setScalar(g.r); const n = VB.copy(AXV[g.ax]).multiplyScalar(g.sg);
        ringPrev.position.set(g.l[0], g.l[1], g.l[2]).addScaledVector(n, 0.016); ringPrev.quaternion.setFromUnitVectors(AXV[2], n); drillPose(m, g.p, g.ax, g.sg, g.l, -1.2, 24); aimDrill(g); posed = true;
        const hh = [g.p.hx, g.p.hy, g.p.hz], nm = ['end', 'face', 'edge'];
        text = 'Drills a ' + dim(g.r * 2) + ' mm hole ' + (g.side ? 'into the side, ' + cm2(g.p.hx - Math.abs(g.l[0])) + ' cm from the end, ' + (g.l[3 - g.ax] ? mm2(Math.abs(g.l[3 - g.ax])) + ' mm off the middle' : 'through the middle') : g.p.st.kind === 'round' ? 'into the end, ' + (Math.hypot(g.l[1], g.l[2]) < 0.005 ? 'in the centre' : mm2(Math.hypot(g.l[1], g.l[2])) + ' mm off the centre') : [0, 1, 2].filter(i => i !== g.ax).map(i => cm2(hh[i] - Math.abs(g.l[i])) + ' cm from the ' + nm[i]).join(' and ')) + '.' + (g.lines === 2 ? ' It is where your lines cross.' : g.lines ? ' It is on your line.' : '') + (t.power ? ' Hold the button to drill.' : ' Hold the button and keep moving the mouse to turn it.');
      } else if (g) text = g.bad;
    }
  } else if (k === 'tslot') { const r = tslotFrame(dt, t, pk, p, m); text = r[0]; posed = r[1]; drOn = r[2]; }
  else if (k === 'chisel' || k === 'fret' || k === 'rasp' || k === 'nail') { const r = (k === 'chisel' ? chiselFrame : k === 'fret' ? fretFrame : k === 'rasp' ? raspFrame : nailFrame)(dt, t, pk, p, m); text = r[0]; posed = r[1]; rub = !!r[2]; sawOn = !!r[3]; }
  else if (k === 'sand') { if (p) { blockPose(m, p, pk, S.down ? 0 : 1.2); posed = true; text = Math.round((1 - p.rough) * 100) + '% smooth. Hold the button and rub back and forth.'; rub = S.down; } }
  else if (k === 'plane') {
    if (p) { const f = faceOf(pk);
      if (!loose(p)) text = 'Glued parts can\'t be planed. Knock it loose with the mallet first.';
      else { const F = p.st.kind !== 'box' && f.ax !== 0 ? facetAt(p, pk, Infinity, true) : null; if (F) showFacet(p, F); blockPose(m, p, pk, S.down ? 0 : 1.2); posed = true; rub = S.down;      // end grain, and a dowel's side: 07f-round.js
        text = (f.ax === 0 ? 'Planes the end. The part is ' + cmS(p.L) + ' cm long; each pass takes ' + mm2(t.cut) + ' mm off.' : F ? 'Each pass takes a shaving ' + mm2(t.cut) + ' mm deep along the round.' : 'Planes this ' + (f.ax === 1 ? 'face. The part is ' + mm2(p.hy * 2) + ' mm thick now.' : 'edge. The part is ' + mm2(p.hz * 2) + ' mm wide now.')) + ' Hold the button and push.'; } }
  } else if (k === 'shave') {
    if (p) { const f = faceOf(pk), oc = markFace(p, pk).oc, F = p.st.kind !== 'box' && f.ax !== 0 ? facetAt(p, pk, SHAVELEN) : null, e = f.ax === 0 || oc ? endEdge(p, pk) : null;      // along a dowel, a shaving; on an end, or a sawn curve, its edge chamfered (07f-round.js)
      if (!F && oc) { if (!e) text = 'Point at an edge of the sawn curve to bevel it.'; else { blockPose(m, p, pk, S.down ? 0 : 1); posed = true; rub = S.down; text = 'Bevels this edge of the sawn curve, ' + mm2(t.cut) + ' mm each pass.'; } } else
      if (F) { showFacet(p, F); blockPose(m, p, pk, S.down ? 0 : 1); posed = true; rub = S.down; text = 'Each pass takes a shaving ' + mm2(t.cut) + ' mm deep along the round.'; }
      else if (f.ax === 0) { if (!e) text = 'Point at an edge of the end to bevel it.'; else { blockPose(m, p, pk, S.down ? 0 : 1); posed = true; rub = S.down; text = 'Bevels this edge of the end, ' + mm2(t.cut) + ' mm each pass.'; } }
      else { const l = p.mesh.worldToLocal(VA.copy(pk.point)), i = l.y > 0 ? (l.z > 0 ? 0 : 1) : (l.z > 0 ? 3 : 2); blockPose(m, p, pk, S.down ? 0 : 1); posed = true; rub = S.down; text = 'Rounds over this corner' + (p.er[i] > 0 ? ': ' + mm2(p.er[i]) + ' mm so far.' : '.') + ' Hold the button and draw it along.'; } }
  } else if (k === 'paint' || k === 'carve' || k === 'letters') {
    if (p) { toolOn(m, pk.point, pickN(pk), 0.05, 0, handYaw(pk.point, pickN(pk)), 0, 34); posed = true; rub = S.down && k !== 'letters'; if (k === 'letters') text = SB.text.trim() ? 'Click to carve “' + SB.text + '” here.' : 'Type some words in the box below first.';
      if (markFace(p, pk).oc) { text = NOART; rub = false; } }      // a surface a saw or a chisel made takes no paint, carving or burning in Kerf yet (notes.md)
  } else if (p) { text = k === 'glue' ? glueSay(p) : k === 'mallet' ? ((aim = blowAim(p, pk)).drive && dowelRoom(p, aim.n) >= 0.03 ? 'Click to drive the ' + p.st.name + ' in.' : fitMates(p).length ? 'Click to drive the ' + p.st.name + ' home into its joint.' : loose(p) ? 'The ' + p.st.name + ' sits in no joint, so there is nothing to drive.' : 'Click to knock the ' + p.st.name + ' loose.') : 'Click to coat ' + (SB.face ? 'this face of ' : '') + 'the ' + p.st.name + ' with ' + FINS[SB.fin][0].toLowerCase() + '.'; if (k === 'mallet') { if (!SB.blow) strikePose(m, aim.at, aim.n, 0.3, 20); } else if (k === 'glue' && SB.swing > 0) toolOn(m, pk.point, pickN(pk), 0.02, 0, handYaw(pk.point, pickN(pk)), 0.55 * Math.min(1, SB.swing / 0.25), 40); else toolOn(m, pk.point, pickN(pk), 0.1, 0, handYaw(pk.point, pickN(pk)), 0, 24); posed = true; }
  if (!posed && k !== 'hand') { idle(m, k, pk); AIM.on = false; } if (k !== 'hand' && k !== 'dist' && k !== 'caliper') applyHold(m, k); if (k !== 'dist') dot(2, null);
  if (posed && !busy) { const r = toolRoom(m, k); if (r) { text = r; AIM.on = false; } } else if (!busy) SB.noRoom = null;      // the bench is solid to the tools too (08f-room.js)
  { const sig = k + ':' + (SB.sel && !SB.sel.gone ? SB.sel.id + ':' + SB.sel.grp : 0) + ':' + SB.hold; if (sig !== SB.osig) { SB.osig = sig; if (k === 'hand') renderOpts(); } }       // what can be done to the piece picked out is offered as buttons
  if (!sawOn) aSet('sawG', 'gain', 0); if (!drOn) { aSet('drG', 'gain', 0); aSet('drNG', 'gain', 0); }
  aSet('sandG', 'gain', rub ? clamp(S.sandSpd / 1400, 0, 1) * 0.28 : 0);
  { const pen = SB.pen && S.down, knife = (t.lw || 1) < 0.05; SB.penTap = Math.max(0, (SB.penTap || 0) - dt);      // the pencil's scratch: louder and brighter the faster it goes, a quick one as it touches down; the knife thinner and higher
    aSet('penG', 'gain', pen ? Math.max(clamp(S.sandSpd / 900, 0, 1) * (knife ? 0.16 : 0.22), SB.penTap > 0 ? 0.12 : 0) : 0, 0.02); if (pen) aSet('penBP', 'frequency', (knife ? 6800 : 3900) + clamp(S.sandSpd, 0, 1500) + Math.random() * 900, 0.015); }
  S.sandSpd *= Math.exp(-dt * 8);
  // the measurement that is being taken, or was taken last
  const ms = SB.meas, tag = $('mtag'); let a = null, b = null, label = null;
  if (ms && ms.ang) { if (!SB.pieces.includes(ms.a) || ms.b && !SB.pieces.includes(ms.b)) SB.meas = null; else if (ms.b) { a = ms.a.mesh.position; b = ms.b.mesh.position; label = deg(Math.acos(Math.min(1, Math.abs(axisOf(ms.a).dot(axisOf(ms.b)))))) + ' between them'; } }
  else if (tline) { a = tline[0]; b = tline[1]; label = tline[2]; }
  else if (ctag) { a = b = ctag.at; label = ctag.label; }                                                // the calipers on a part                                       // the tape, the square or the Lu Ban ruler on a part
  measLine.visible = !!(a && b) && SB.tool !== 'tape' && !ctag; tag.hidden = !label; 
  if (a && b) { const g = measLine.geometry.attributes.position; g.setXYZ(0, a.x, a.y, a.z); g.setXYZ(1, b.x, b.y, b.z); g.needsUpdate = true;
    if (label) { const v = VA.copy(a).add(b).multiplyScalar(0.5).project(camera), at = tline || ctag ? toolTop(tools[m], b) : [(v.x + 1) / 2 * window.innerWidth, (1 - v.y) / 2 * window.innerHeight - 10];      // over the top of the measuring tool, clear of it; or between the two parts
      if (tag.textContent !== label) { const i = label.indexOf('\n'); tag.textContent = ''; tag.append(mk('b', '', i < 0 ? label : label.slice(0, i)), i < 0 ? '' : label.slice(i)); } tag.style.left = at[0] + 'px'; tag.style.top = at[1] + 'px'; if (!tline && !ctag && v.z > 1) tag.hidden = true; } }
  aimFrame(k !== 'hand' && k !== 'caliper' && k !== 'saw' && !SB.drag, t, p);                     // a saw shows its whole cut instead (08g-cutline.js)                     // the sight on the wood where the tool will work
  drawBall(); const sel = SB.sel && !SB.sel.gone ? SB.sel : null, sps = sel ? (SB.hold === sel.grp || loose(sel) ? groupOf(sel) : [sel]) : []; selBox.visible = !!sel; if (sel) selBox.box.copy(sps.length > 1 ? gbox(sps) : sel.box); selGlow(k === 'hand' ? sps : []);       // only while the hand is held: the other tools pick out what they touch as well
  return text;
}

/* ---------- plans */
const PL = (s, L, x, y, z, o, mit) => ({ s, L, pos: [x, y, z], o: o || 'xyz', mit });
const four = f => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => f(a, b));
const PLANS = [
  { id: 'board', name: 'Cutting board', level: 1, note: 'One cut. Then sand it right down and oil it.', parts: [PL('slab', 40, 0, 1.6, 0)] },
  { id: 'stool', name: 'Stool', level: 1, note: 'Four Ø38 sockets in the seat, 20 mm deep and 6 cm in from the edges.', parts: [PL('slab', 30, 0, 43.6, 0), ...four((a, b) => PL('d38', 44, a * 9, 22, b * 9, 'yxz'))] },
  { id: 'crate', name: 'Crate', level: 1, note: 'The short ends fit between the long sides.', parts: [PL('b30', 40, 0, 0.9, 0), PL('b15', 40, 0, 9.3, 14.1, 'xzy'), PL('b15', 40, 0, 9.3, -14.1, 'xzy'), PL('b15', 26.4, 19.1, 9.3, 0, 'zxy'), PL('b15', 26.4, -19.1, 9.3, 0, 'zxy')] },
  { id: 'frame', name: 'Picture frame', level: 2, note: 'Set the saw to 45°, and turn it the other way for the second end. Lengths are along the centre of the board.', parts: [PL('b6', 34, 0, 0.9, 17, 'xyz', [-45, 45]), PL('b6', 34, 0, 0.9, -17, 'xyz', [45, -45]), PL('b6', 34, 17, 0.9, 0, 'zyx', [-45, 45]), PL('b6', 34, -17, 0.9, 0, 'zyx', [45, -45])] },
  { id: 'rack', name: 'Coat rack', level: 2, note: 'Five Ø19 sockets, 10 mm deep, 15 cm apart.', parts: [PL('b15', 80, 0, 7.5, 0, 'xzy'), ...[-30, -15, 0, 15, 30].map(x => PL('d19', 10, x, 7.5, 4.9, 'zyx'))] },
  { id: 'car', name: 'Toy car', level: 2, note: 'Two Ø10 holes through the body for the axles. Each wheel is a 15 mm slice of Ø38 dowel with a Ø10 hole in its centre.', parts: [PL('sq4', 16, 0, 2.6, 0), PL('sq4', 6, -2, 6.6, 0), PL('d10', 8, 5, 1.9, 0, 'zyx'), PL('d10', 8, -5, 1.9, 0, 'zyx'), ...four((a, b) => PL('d38', 1.5, a * 5, 1.9, b * 3, 'zyx'))] },
  { id: 'bench', name: 'Bench', level: 2, note: 'The rail runs between the two legs, on edge.', parts: [PL('b30', 100, 0, 42.9, 0), PL('b30', 42, 40, 21, 0, 'yxz'), PL('b30', 42, -40, 21, 0, 'yxz'), PL('b10', 78.2, 0, 28, 0, 'xzy')] },
  { id: 'shelf', name: 'Bookshelf', level: 2, note: 'Four shelves between two sides.', parts: [PL('b20', 90, 30.9, 45, 0, 'yxz'), PL('b20', 90, -30.9, 45, 0, 'yxz'), ...[6, 33, 60, 87].map(y => PL('b20', 60, 0, y, 0))] },
  { id: 'ladder', name: 'Ladder', level: 2, note: 'Ten Ø38 sockets, 20 mm deep, on the inside faces of the rails.', parts: [PL('sq4', 110, 0, 2, 20), PL('sq4', 110, 0, 2, -20), ...[-44, -22, 0, 22, 44].map(x => PL('d38', 40, x, 2, 0, 'zyx'))] },
  { id: 'shoes', name: 'Shoe rack', level: 2, note: 'Twelve Ø19 sockets, 15 mm deep, in the two sides.', parts: [PL('b30', 50, 35.9, 25, 0, 'yxz'), PL('b30', 50, -35.9, 25, 0, 'yxz'), ...[12, 34].flatMap(y => [-9, 0, 9].map(z => PL('d19', 73, 0, y, z)))] },
  { id: 'bird', name: 'Birdhouse', level: 3, note: 'A Ø38 doorway through the front, and a Ø10 socket below it for the perch.', parts: [PL('b15', 15, 0, 0.9, 0), PL('b15', 22, 0, 11, 8.4, 'yzx'), PL('b15', 22, 0, 11, -8.4, 'yzx'), PL('b15', 15, 6.6, 9.3, 0, 'yxz'), PL('b15', 15, -6.6, 9.3, 0, 'yxz'), PL('b20', 22, 0, 22.9, 0), PL('d10', 6, 0, 6, 11.3, 'zyx')] },
  { id: 'chair', name: 'Chair', level: 3, note: 'The back legs run past the seat and carry the two back rails.', parts: [PL('b30', 38, 0, 44.1, 0), PL('sq4', 43.2, 17, 21.6, 13, 'yxz'), PL('sq4', 43.2, -17, 21.6, 13, 'yxz'), PL('sq4', 88, 17, 44, -17, 'yxz'), PL('sq4', 88, -17, 44, -17, 'yxz'), PL('b10', 30, 0, 78, -17, 'xzy'), PL('b10', 30, 0, 62, -17, 'xzy')] },
  { id: 'table', name: 'Table', level: 3, note: 'Two boards make the top. Four rails on edge tie the legs together under it.', parts: [PL('b30', 100, 0, 70.9, 15), PL('b30', 100, 0, 70.9, -15), ...four((a, b) => PL('sq4', 70, a * 44, 35, b * 24, 'yxz')), PL('b10', 84, 0, 65, 24, 'xzy'), PL('b10', 84, 0, 65, -24, 'xzy'), PL('b10', 44, 44, 65, 0, 'zxy'), PL('b10', 44, -44, 65, 0, 'zxy')] }];
const UNIT = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
function orient(code) { const a = V3(...UNIT[code[0]]), b = V3(...UNIT[code[1]]), c = V3(...UNIT[code[2]]), m = new THREE.Matrix4().makeBasis(a, b, c); if (m.determinant() < 0) m.makeBasis(a, b.negate(), c); return new THREE.Quaternion().setFromRotationMatrix(m); }
function planGroup(plan, mat, edges) {
  const g = new THREE.Group();
  for (const q of plan.parts) {
    const st = STOCKBY[q.s]; let geo;
    if (st.kind === 'box') { geo = new THREE.BoxGeometry(q.L, st.t, st.w); if (q.mit) { const a = geo.attributes.position; for (let i = 0; i < a.count; i++) a.setX(i, a.getX(i) + Math.tan((a.getX(i) > 0 ? q.mit[1] : q.mit[0]) * Math.PI / 180) * a.getZ(i)); geo.computeVertexNormals(); } }
    else { geo = new THREE.CylinderGeometry(st.r, st.r, q.L, 20); geo.rotateZ(-Math.PI / 2); }
    const m = new THREE.Mesh(geo, mat); m.position.set(q.pos[0], q.pos[1], q.pos[2]); m.quaternion.copy(orient(q.o)); g.add(m);
    if (edges) { const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edgeMat); l.position.copy(m.position); l.quaternion.copy(m.quaternion); g.add(l); }
  }
  return g;
}
function cutList(plan) { const rows = []; for (const q of plan.parts) { const key = q.s + '|' + q.L + '|' + (q.mit ? 'm' : ''); let r = rows.find(r => r.key === key); if (!r) rows.push(r = { key, st: STOCKBY[q.s], L: q.L, mit: !!q.mit, n: 0 }); r.n++; } return rows; }
function matchParts(rows) { const used = new Set(); return rows.map(r => { const c = SB.pieces.filter(p => sameStock(p.st, r.st) && !used.has(p)).map(p => [Math.abs(p.L - r.L), p]).sort((a, b) => a[0] - b[0]).slice(0, r.n).filter(x => x[0] <= 5); c.forEach(x => used.add(x[1])); return c; }); }
function sbRefresh() {
  const pl = SB.plan, tb = $('sbrows'); tb.textContent = ''; $('sbcut').hidden = !pl; if (!pl) return; const rows = cutList(pl), m = matchParts(rows);
  rows.forEach((r, i) => { const made = m[i].filter(x => x[0] <= 0.3).length; addRow(tb, [r.n + ' × ' + r.st.short + (r.mit ? ' ∠45°' : ''), cmS(r.L), made + ' of ' + r.n], made >= r.n ? 'ok' : ''); });
}
function sbCheck() {
  const plan = SB.plan; if (!plan) return; const rows = cutList(plan), m = matchParts(rows), all = [], tb = $('rrows'); tb.textContent = '';
  rows.forEach((r, i) => { const got = m[i], errs = got.map(x => x[0] * 10); for (let k = 0; k < r.n; k++) all.push(k < errs.length ? clamp(1 - errs[k] / 5, 0, 1) : 0);
    addRow(tb, [r.n + ' × ' + r.st.name + (r.mit ? ', 45° ends' : ''), cmS(r.L) + ' cm', got.length ? got.map(x => cmS(x[1].L)).join(' / ') + ' cm' + (got.length < r.n ? ' · ' + (r.n - got.length) + ' missing' : '') : 'not made yet'], got.length < r.n ? 'off' : grade(Math.max(...errs), 0.5, 2)); });
  const score = Math.round(100 * all.reduce((s, v) => s + v, 0) / all.length), big = SB.pieces.length ? Math.max(...SB.pieces.map(p => groupOf(p).length)) : 0;
  $('rsub').textContent = plan.name + ' · ' + score + ' of 100 for the cut list'; $('rgrade').textContent = score >= 93 ? "Master's work" : score >= 78 ? "Journeyman's work" : score >= 58 ? "Apprentice's work" : 'Not there yet';
  $('rnote').textContent = 'This measures your parts against the cut list. ' + (big > 1 ? 'Your largest glued piece has ' + big + ' of the ' + plan.parts.length + ' parts in it. ' : '') + 'How it goes together is up to you.';
  $('again').textContent = 'Back to the bench'; $('look').hidden = $('retry').hidden = true; $('report').hidden = false;
}
function toggleGhost() { SB.ghostOn = !SB.ghostOn; if (SB.ghost) SB.ghost.visible = SB.ghostOn; $('bGhost').classList.toggle('on', SB.ghostOn); }
function snapper() {                                         // a small second renderer for the pictures in the gallery, the timber rack and the tool chest
  let r; try { r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); } catch (e) { return null; }
  const W = 640, H = 480; r.setSize(W, H, false); r.outputEncoding = THREE.sRGBEncoding; const sc = new THREE.Scene(), cm = new THREE.PerspectiveCamera(28, 4 / 3, 0.5, 3000);
  sc.add(new THREE.HemisphereLight(0xffffff, 0xa39078, 1.15)); const d = new THREE.DirectionalLight(0xffffff, 1); d.position.set(-1, 2, 1.5); sc.add(d);
  const flat = document.createElement('canvas'), out = document.createElement('canvas'); flat.width = W; flat.height = H; out.width = 320; out.height = 240; const f = flat.getContext('2d'), o = out.getContext('2d');
  return { r, shoot(g, dir) {
      sc.add(g); const b = new THREE.Box3().setFromObject(g), c = b.getCenter(V3(0, 0, 0)), rad = Math.max(2, b.getSize(V3(0, 0, 0)).length() / 2); cm.position.copy(c).add(dir.normalize().multiplyScalar(rad * 4.3)); cm.lookAt(c); r.render(sc, cm); sc.remove(g);
      // crop to the object so that small and thin things fill the picture, then give it a pale rim so that dark things show on a dark ground
      f.clearRect(0, 0, W, H); f.drawImage(r.domElement, 0, 0); const px = f.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (px[(y * W + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      o.clearRect(0, 0, 320, 240); if (x1 < 0) return out.toDataURL('image/png'); x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); const bw = Math.min(W, x1 + 3) - x0, bh = Math.min(H, y1 + 3) - y0, k = Math.min(284 / bw, 204 / bh, 1.5), w = bw * k, h = bh * k, ox = (320 - w) / 2, oy = (240 - h) / 2;
      o.shadowColor = 'rgba(255,246,222,.95)'; o.shadowBlur = 4; for (let i = 0; i < 4; i++) o.drawImage(flat, x0, y0, bw, bh, ox, oy, w, h); o.shadowColor = 'transparent'; o.shadowBlur = 0; o.drawImage(flat, x0, y0, bw, bh, ox, oy, w, h); return out.toDataURL('image/png'); },
    done() { r.dispose(); try { r.forceContextLoss(); } catch (e) {} } };
}
function thumbs() { const out = {}, s = snapper(); if (!s) return out; const mat = new THREE.MeshStandardMaterial({ color: C(0xd9a968), roughness: 0.85 }); for (const pl of PLANS) out[pl.id] = s.shoot(planGroup(pl, mat), V3(0.8, 0.62, 1)); s.done(); return out; }
function toolThumbs() {                                      // each tool as it sits in the chest. The models' metal is given this renderer's own reflections for as long as it takes
  const out = {}; if (!MODEL.ready) return out; const s = snapper(); if (!s) return out; const env = roomEnv(s.r); for (const m of MODEL.mats) m.envMap = env;
  for (const t of TOOLS) { const g = tools[t.m]; if (!g) continue; const pos = g.position.clone(), q = g.quaternion.clone(), vis = g.visible, bit = g.userData.bit; if (bit) bit.scale.set(1, 1, 1);
    g.position.set(0, 0, 0); g.quaternion.identity(); g.visible = true; for (const c of g.children) if (c.userData.loose) c.visible = true;
    out[t.id] = s.shoot(g, t.kind === 'saw' ? V3(1, 0.3, 0.55) : V3(0.55, 0.6, 1)); for (const c of g.children) if (c.userData.loose) c.visible = false; scene.add(g); g.position.copy(pos); g.quaternion.copy(q); g.visible = vis; }
  for (const m of MODEL.mats) m.envMap = MODEL.env; env.dispose(); s.done(); return out;
}
