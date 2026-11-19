// Kerf · How a saw meets the wood: from above, its blade upright, in through the face that looks up, held as on film.
'use strict';
/* First principles. The sawyer stands over the bench and the saw comes down: the blade stands upright, the teeth go into the face that looks up, and the stroke runs
   along the line. So a saw can only cut a plane that stands upright. A board is sawn lying on its face (nobody saws a board balanced on its edge); a dowel lying down is
   sawn from its top, however it has rolled. A part stood on its end is sawn from above too, down its length (a dowel split, a tenon's cheek, a slot for a wedge): the line
   runs across its top, and the cut goes down to a pencil line round the part, or right through. A peg standing proud of a face is the one cut made with the saw laid flat on
   the face (flushAt): that is what a flush cut is. sawWay gives the way in, as a direction in the part's own frame (e, out of the face the teeth go into), and down when it is
   that cut; or why there is none. */
const SWQ = new THREE.Quaternion(), SWU = V3(0, 0, 0);
function sawWay(p, rip) {
  const up = SWU.set(0, 1, 0).applyQuaternion(SWQ.copy(p.mesh.quaternion).invert());
  if (Math.abs(up.x) > 0.978) return { e: V3(Math.sign(up.x), 0, 0), down: true };                                                  // stood on its end: down its length, from the end that is up
  if (p.st.kind === 'box') { if (Math.abs(up.y) > 0.978) return { e: V3(0, Math.sign(up.y), 0) };
    if (Math.abs(up.z) > 0.978) return { e: V3(0, 0, Math.sign(up.z)) };       // lying on its edge, or a square on any side: sawn from the face that is up, across it or along it (resawn, as a board is that is to come out thinner)
    return { bad: 'It is tilted, so the saw can\'t go in square. Set it flat, or stand it straight up: take the Hand (key 1), click it, and press T or F.' }; }
  if (Math.abs(up.x) > 0.21) return { bad: 'It is leaning. Stand it straight up to saw down into it, or lay it flat to saw across it: take the Hand (key 1), click it, and press T or F.' };
  return { e: V3(0, up.y, up.z).normalize() };                                                                                      // a dowel lying down: from its top, across it or split along it
}
/* Of the two lines a saw can take across the face that is up of a part lying down, across the grain or along it, it takes the one that runs away from you: the sawyer stands
   behind the line (sawStand), so the way you look says which cut you mean. Looking along the part from its end, you saw along it; from its side, across it. C takes the other
   line, for the next cut (SB.line). Any saw takes either: one filed to cut across the grain goes along it more slowly (sbMove). */
const SLC = V3(0, 0, 0);
function sawAlong(p, e) {
  if (SB.line) return SB.line === 'along'; const c = SLC.copy(eyeWay(p)); c.addScaledVector(e, -c.dot(e)); const l = c.length();
  return l > 1e-3 && Math.abs(c.x) > 0.8 * l;                                                                                         // within about 37° of looking along it
}
/* A pencil line near the pointer says which: the saw takes the line it is brought to, across or along, whichever way you look (lineWay, 05-parts.js), and a line drawn at
   an angle sets the saw to its angle (a square line leaves the saw at the angle it is set to: a mitre is cut through a length marked square, where it crosses the middle).
   C, pressed, holds the other line whatever is near. pt: the point pointed at, if there is one. */
function sawPick(p, pt) {
  const w = sawWay(p, false); if (w.bad || w.down) return { w, rip: false };
  const by = !SB.line && pt ? lineWay(p, pt, w.e, sawAngle(p, w.e, SAW_ANGLES[SB.ang] * Math.PI / 180)) : null, rip = by ? by.along : sawAlong(p, w.e); SB.lineNow = rip ? 'along' : 'across';
  return { w, rip, t: by && by.t ? by.t : null };      // t: a line drawn at an angle sets the saw to it
}
/* Along the grain, the blade stands in the plane square to ripN: for a board on its face, square to its width; on its edge, square to its thickness; a dowel, through its middle. */
const ripN = (p, e) => p.st.kind === 'box' ? (Math.abs(e.y) > 0.5 ? V3(0, 0, 1) : V3(0, 1, 0)) : V3(0, -e.z, e.y).normalize();
const ripHalf = (p, N) => p.st.kind === 'box' ? sawHalf(p, N) : p.hy;                                                           // how far the wood runs either side of the middle, square to the blade
const ripAt = p => p.hx > 6 ? clamp(SB.hl, -p.hx + 6, p.hx - 6) : 0;                                                       // where along a long part the stroke is, near the pointer; a short one, over its middle
const ripSlab = (p, N) => !(p.st.kind === 'box' && Math.abs(N.z) > 0.999);                                                     // taken out as a kerf through the cells (ripDone), not by re-making the board narrower (sbFinishCut)
/* Down a part stood on its end. The line across its top: at angle a about the part's own length (0: along y), s from the middle. u runs along it, N is square to it, O is the
   middle of the line where it crosses the wood, hb half its length there. */
function downLine(p, a, s) {
  const u = V3(0, Math.cos(a), Math.sin(a)), N = V3(0, -Math.sin(a), Math.cos(a)), O = N.clone().multiplyScalar(s); let t0 = -Infinity, t1 = Infinity;
  if (p.st.kind !== 'box') { const h = Math.sqrt(Math.max(0, p.hy * p.hy - s * s)); t0 = -h; t1 = h; }
  else for (const [i, h] of [[1, p.hy], [2, p.hz]]) { const o = O.getComponent(i), d = u.getComponent(i); if (Math.abs(d) < 1e-6) { if (Math.abs(o) > h) t0 = t1 = 0; continue; } const ta = (-h - o) / d, tb = (h - o) / d; t0 = Math.max(t0, Math.min(ta, tb)); t1 = Math.min(t1, Math.max(ta, tb)); }
  if (!(t1 > t0)) t0 = t1 = 0; O.addScaledVector(u, (t0 + t1) / 2); return { u, N, O, hb: (t1 - t0) / 2 };
}
/* Where the line goes. It runs away from you across the top, the way you look (you stand behind a saw), squared to a board's sides and then set over by the saw's angle;
   turning the saw in your hand (Option and two fingers, or , .) turns a dowel's line with it (a board's stays square to its sides, set over only by [ ], and the saw turns in the hand as across a board); a line turned across the view is then held as any saw is over a line across the view
   (SAWHELD): pointing away from you at it, until the click steps you round behind it. It goes through the pointer, and catches the middle, or a pencil line along a board. */
function downAim(p, pt, kerf) {
  const c = eyeWay(p), box = p.st.kind === 'box', g = SB.grip[SB.tool]; if (Math.hypot(c.y, c.z) < 1e-3) c.set(0, 1, 0);
  let a = Math.atan2(c.z, c.y); if (box) a = Math.round(a / (Math.PI / 2)) * Math.PI / 2 + SAW_ANGLES[SB.ang] * Math.PI / 180; else if (g) a += g[0];      // a dowel's line is just the way you look: the saw points straight away
  a = Math.atan2(Math.sin(a), Math.cos(a)); if (a > Math.PI / 2 + 1e-6) a -= Math.PI; if (a <= -Math.PI / 2 + 1e-6) a += Math.PI;      // a line and the same line turned half round are one line
  const N = V3(0, -Math.sin(a), Math.cos(a)), lim = (box ? sawHalf(p, N) : p.hy) - 0.3; CATCH.on = CATCH.tick = false; if (lim <= 0) return null;
  const l = p.mesh.worldToLocal(VA.copy(pt)), raw = l.y * N.y + l.z * N.z, fine = SB.fine != null && SB.fineP === p; let s = fine ? SB.fine : snap(raw), mid = false;
  if (!fine) { if (Math.abs(raw) < 7 / pxPerCm(p, l, 2)) { s = 0; mid = true; }                                                     // through the middle: a split, or a slot for a wedge
    else if (box && Math.abs(N.z) > 0.999) { const k = lineCatch(p, l, l.z, true, kerf); if (k != null && Math.abs(k) <= lim) s = k * N.z; else CATCH.on = false; }
    else if (box && Math.abs(N.y) > 0.999) { const k = lineCatch(p, l, l.y, true, kerf, 1); if (k != null && Math.abs(k) <= lim) s = k * N.y; else CATCH.on = false; } }      // a line along it at a height
  s = clamp(s, -lim, lim); SB.hx = s; SB.fineP = p; return { a, s, mid };
}
/* How far down a kerf already in the wood on this line goes: sawing again in it carries on from there. And how far down this cut goes: to the first pencil line round the part
   below that (the shoulder of a tenon, the length of a wedge's slot), or right through. Depths are from the top end. */
const DNP = [0, 0, 0];
function downFrom(p, L, e) {
  if (!p.cells) return 0; const H = p.hx * 2;
  for (let d = 0.05; d < H; d += 0.1) { let wood = false; for (const f of [-0.5, 0.5]) { DNP[0] = e.x * (p.hx - d); DNP[1] = L.O.y + L.u.y * L.hb * f; DNP[2] = L.O.z + L.u.z * L.hb * f; if (p.cells.some(c => inCell(c, DNP, 1e-4))) { wood = true; break; } } if (wood) return Math.max(0, d - 0.05); }
  return H;
}
function downStop(p, e, from) { const H = p.hx * 2; let d = H; for (const m of p.marks) { if (m.along || m.kind) continue; const dd = e.x > 0 ? p.hx - m.x : m.x + p.hx; if (dd > from + 0.2 && dd < H - 0.2) d = Math.min(d, dd); } return d; }
/* A loose peg stood up in a hole, pointed at on its top end, is sawn down into that end (a slot for a wedge); pointed at on its side, it is sawn off flush (flushAt). */
const endDown = (p, pk) => loose(p) && faceOf(pk).ax === 0 && !!sawWay(p, false).down;
const sawAngle = (p, e, a) => Math.abs(e.y) < 0.978 ? 0 : a;      // a dowel that has rolled, or a board on its edge, is sawn square: the angle is set about the part's own up, which is then not the room's
const sawHalf = (p, v) => Math.abs(v.x) * p.hx + (p.st.kind === 'box' ? Math.abs(v.y) * p.hy + Math.abs(v.z) * p.hz : Math.hypot(v.y, v.z) * p.hy);      // half the part's size along a direction of its own frame: how deep the cut goes is twice this along the way in. A dowel is as deep whichever way round it lies
/* A saw is held as on film (notes.md): over the wood, the handle up toward the sawyer and the toe set on the far corner, the blade rising from it toward the hand; so it shows
   which way the cut will go, and nothing of it is down in the bench. In the cut it is down in the kerf at the line, the teeth at the depth reached, near level: the handle is
   raised only as far as the toe can dip and stay above the underside of the wood, which is less and less as the cut goes down. SAWTILT: how steeply each is held over the wood
   (a Western panel saw near 40°, a frame saw a little less, a ryoba lower, a dozuki almost level). SAWTOE: how far each model's toe runs out past its origin. SAWTEETH: how far
   the lowest of the saw (the points of the teeth; the frame saw's handles) stands below the model's origin. The handle is on the side the view is from. Down into the end
   of a part stood up (Sellers sawing a tenon's cheek, notes.md) the saw starts near level across the top, the handle a little high, a third of the angle it is held at
   across a board, and is about level in the cut; looked at from higher than the film's low eye, the handle is raised to pass just over the eye line (held lower, a saw pointing
   straight back at you would have its handle across the work in front of your eye), no higher than across a board.
   e: the way in (sawWay), or for the flush cut the side of the part as a number. y over the half thickness is a saw over the wood; under it, a saw in its cut, that far down. */
const SAWTILT = { saw: 0.7, frame: 0.6, ryoba: 0.42, dozuki: 0.2 }, SAWTOE = { saw: 24, ryoba: 15, dozuki: 12, frame: 36 }, SAWTEETH = { saw: 0.4, ryoba: 0.2, dozuki: 0.1, frame: 3.3 }, SCL = V3(0, 0, 0), SWM = new THREE.Matrix4(), SAWHELD = { on: false };
/* Which way the sawyer is, in the part's frame: back from the eye along the way it looks, and down the screen. Not from the eye to the line: looking straight down, the eye is
   right over the line and that way is nothing, so the saw swung round to whatever was left of it. From above, toward you is the bottom of the screen. */
const EYEQ = new THREE.Quaternion();
function eyeWay(p) { const m = camera.matrixWorld.elements; return SCL.set(m[8] - m[4], m[9] - m[5], m[10] - m[6]).applyQuaternion(EYEQ.copy(p.mesh.quaternion).invert()); }
/* A saw over wood it cannot cut (a dowel or a board leaning): held as it is over wood it can (SAWHELD), pointing away from you with the toe a few cm over the pointer,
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
function sawFrame(p, x, a, rip, e) {                         // the blade's own axes in the part's frame: N square to the blade, B along it toward the handle; O, the middle of the line. rip 'down': down a stood part (downLine)
  const dn = rip === 'down', L = dn ? downLine(p, a, x) : null, N = dn ? L.N : rip ? ripN(p, e) : V3(Math.cos(a), 0, -Math.sin(a)), B = V3(0, 0, 0).crossVectors(N, e).normalize(), O = dn ? L.O : rip ? N.clone().multiplyScalar(x) : V3(x, 0, 0);
  if (eyeWay(p).dot(B) < 0) { N.negate(); B.negate(); } return { N, B, O, hb: dn ? L.hb : 0 };
}
function sawPose(name, p, x, a, rip, e, y, off, rate) {
  SAWHELD.on = false; const flush = typeof e === 'number'; if (flush) e = V3(0, e, 0); const dn = rip === 'down', dr = dn && p.st.kind !== 'box', rp = rip && !dn, { N, B, O, hb: hd } = sawFrame(p, x, a, rip, e), toe = SAWTOE[name] || 20, g = SB.grip[SB.tool];
  const base = dn ? clamp((SAWTILT[name] || 0.5) * 0.35 + (dr && g ? g[1] : 0), 0.03, 1.2) : SAWTILT[name] || 0.5, ca = dn ? 1 : Math.cos(a), he = sawHalf(p, e), hb = dn ? hd : rp ? p.hx : sawHalf(p, V3(0, B.y, B.z).normalize());   // down a dowel the line is the saw's: turned or tipped in the hand, the line goes with it (downAim)
  let tilt, t;                                                                                                                         // t: how far along the blade's line from its middle, toward the handle
  if (y > he) { tilt = base; if (dn) { const m9 = clamp(camera.matrixWorld.elements[9], 0, 1); tilt = clamp(Math.asin(m9) + 0.15, base, Math.max(base, SAWTILT[name] || 0.5)); }   // down a stood part: near level from a low eye, as on film; from higher the handle comes up to pass just over the eye line, not across the work in front of it, and no higher than across a board                                                                                                            // over the wood: the toe's tip on the far corner (on the pointer, ripping)
    const c0 = p.mesh.worldToLocal(camera.position.clone()).sub(O), up = c0.dot(e) / c0.length(), c = eyeWay(p).clone(); c.addScaledVector(e, -c.dot(e)).normalize(); SAWHELD.on = !flush && Math.abs(c.dot(B)) < 0.9;
    if (SAWHELD.on) { B.copy(c.applyAxisAngle(e, Math.sign(SCL.crossVectors(c, B).dot(e)) * 0.3 * clamp((1 - up) * 3, 0, 1))); N.crossVectors(e, B); tilt = clamp(Math.asin(clamp(up, 0, 1)) - 0.2, 0.12, base); }   // a line across the view: held pointing away at the line, a little to the side and below the eye (straight up the screen, from above), until you step round behind it
    const run = toe * Math.cos(tilt); y += toe * Math.sin(tilt); t = SAWHELD.on ? run : rp ? Math.sign(B.x) * off + run : (-(hb - 0.2) + run * ca) / ca; }
  else { const th = SAWTEETH[name] || 0.2; y = Math.max(y, th - he); const room = Math.max(0, he + y - th); tilt = Math.min(base * 0.3, Math.asin(clamp(room / toe, 0, 1)));   // in the cut: the points of the teeth no lower than the underside
    t = rp ? Math.sign(B.x) * off : off / ca; }
  const q = p.mesh.quaternion.clone().multiply(QT.setFromRotationMatrix(SWM.makeBasis(N, e, B))).multiply(QT.setFromAxisAngle(AXV[0], -tilt));   // blade upright, teeth down into the face, handle raised
  /* Held over the wood (not in its cut, and not laid flat for a flush cut) it is in your hand like any tool: Option and two fingers, or , . < >, turn it and tip it about the toe's
     tip where it touches the wood (applyHold). The click still puts it in the line. In the cut it goes as the cut has it. */
  const free = y > he && !flush && !dr, tip = free ? p.mesh.localToWorld(O.clone().addScaledVector(B, t - toe * Math.cos(tilt)).addScaledVector(e, y - toe * Math.sin(tilt))) : null;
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
function blocked(p, x, a, rip, e, deep) {                    // is another part lying where the blade has to go? deep: how far down a stood part the cut goes
  const m = BLADE.mesh, dn = rip === 'down', { N, B, O, hb } = sawFrame(p, x, a, rip, e), he = sawHalf(p, e); m.quaternion.copy(p.mesh.quaternion).multiply(QT.setFromRotationMatrix(SWM.makeBasis(N, e, B)));
  if (dn) { m.position.copy(p.mesh.localToWorld(O.addScaledVector(e, he + 4 - deep / 2))); BLADE.hy = deep / 2 + 4; }
  else { m.position.copy(p.mesh.localToWorld(O.addScaledVector(e, 4))); BLADE.hy = he + 4; }
  m.updateMatrixWorld(); BLADE.hz = (dn ? hb : rip ? p.ext : sawHalf(p, V3(0, B.y, B.z).normalize()) / Math.cos(a)) + 0.5;
  return SB.pieces.some(q => q !== p && obbHit(BLADE, q, 0.01));
}
/* Over a part stood on its end: the saw over the line across its top, the kerf shown as deep as it will go, and what will be left. [text, posed] */
function downFrame(p, pk, t, m) {
  const e = sawWay(p, false).e, g = downAim(p, pk.point, t.kerf); if (!g) return ['Too small to saw down into.', false];
  const L = downLine(p, g.a, g.s), from = downFrom(p, L, e), stop = spineStop(t, downStop(p, e, from)), H = p.hx * 2, ws = (p.st.kind === 'box' ? sawHalf(p, L.N) : p.hy), wa = g.s - t.kerf / 2 + ws, wb = ws - g.s - t.kerf / 2;
  if (blocked(p, g.s, g.a, 'down', e, stop)) return ['Something is in the way of the saw. Move it clear first.', false];
  showPrev(kerfPrev, p, e.x * (p.hx - stop / 2), L.O.y, L.O.z, stop + 0.05, L.hb * 2 + 0.05, t.kerf); kerfPrev.rotation.set(g.a, 0, 0);
  sawPose(m, p, g.s, g.a, 'down', e, p.hx + 1.2, 0, 22); aimSaw(p, g.s, g.a, 'down', pk.point, e); cutShow(p, L.N, L.N.dot(L.O), e, stop, from); kerfPrev.visible = false;
  const sq = p.st.kind !== 'box' || Math.abs(L.N.y) > 0.999 || Math.abs(L.N.z) > 0.999, where = (g.mid ? 'through the middle' : CATCH.on ? 'along your pencil line' : sq ? (stop < H - 1e-3 ? mm1(wa) + ' mm from one side and ' + mm1(wb) + ' mm from the other' : 'into pieces ' + mm1(wa) + ' mm and ' + mm1(wb) + ' mm across') : mm1(g.s) + ' mm off the middle') + (sq ? '' : ', at ' + Math.abs(SAW_ANGLES[SB.ang]) + '° to its sides');      // the two widths, when the line is square to the sides
  if (t.spine && from >= t.spine - 0.02) return [SPINESAY, false];
  return [(from > 0.05 ? 'Carries on down your cut, ' : 'Saws down into the end, ') + where + ', ' + (stop < H - 1e-3 ? cmS(stop) + ' cm deep' + (t.spine && stop >= t.spine - 1e-3 ? ' (its stiff back stops it there)' : ', to your line') : 'right through') + '.' + (from > 0.05 ? ' ' + (Math.round(from * 10) / 10) + ' cm is sawn already.' : ''), true];
}
/* The click: the kerf begins on the line (or in the kerf already there), and you step round behind it. Then strokes take it down (sbMove), to the line or through. */
function downStart(p, pk, t, e) {
  const g = downAim(p, pk.point, t.kerf); if (!g) return; const L = downLine(p, g.a, g.s), from = downFrom(p, L, e), stop = spineStop(t, downStop(p, e, from));
  if (from >= stop - 0.02) { toast(t.spine && from >= t.spine - 0.02 ? SPINESAY : 'Sawn that far already.'); return; } if (blocked(p, g.s, g.a, 'down', e, stop)) { toast('Something is in the way of the saw. Move it clear first.'); return; }
  const kf = new THREE.Mesh(bx(p.hx * 2 + 0.03, L.hb * 2 + 0.03, t.kerf), kerfMat); kf.position.copy(L.O); kf.rotation.x = g.a; p.mesh.add(kf);
  SB.cut = { p, lx: g.s, a: g.a, rip: false, down: true, e, N: L.N, O: L.O, hb: L.hb, he: p.hx, depth: from, from, stop, z: 0, k: t.kerf, at: 0, kf };
  el.keys.textContent = 'Hold the button and drag up and down · Esc: leave the kerf at the depth it has reached'; sawStand(p, g.s, g.a, 'down', e);
}
/* The cut is down to its line, or through, or left where it is (Esc). The kerf is taken out of the wood as a cut like any other: a slot is a part with a cut in it; sawn
   through, the part is in two, and each piece goes its own way (sunder). */
function downDone(c) {
  const p = c.p, was = SB.sel === p, H = p.hx * 2, d = Math.min(c.depth, c.stop), thru = d >= H - 1e-3; let N = c.N; const s = c.lx, k = c.k, e = c.e, n0 = SB.pieces.length;
  p.mesh.remove(c.kf); c.kf.geometry.dispose(); SB.cut = null; S.spd = 0; let q = p;
  if (d > c.from + 0.02) {
    if (p.st.kind !== 'box' && !p.cuts.length && !p.nails.length && !Object.keys(p.art).length && !p.marks.some(m => m.along) && p.holes.every(h => Math.hypot(h.p[1], h.p[2]) < 1e-3) && Math.abs(c.a) > 1e-4) {
      p.mesh.quaternion.multiply(QT.setFromAxisAngle(AXV[0], c.a)); touch(p); N = V3(0, 0, 1); c.O = V3(0, 0, s); }     // a plain dowel is all one way round: turned about its own length so the line is square to its frame, and the pieces come out 38 × 18, not slantwise in a box
    const K = [[N.x, N.y, N.z, s + k / 2], [-N.x, -N.y, -N.z, -(s - k / 2)]], lo = [e.x > 0 ? p.hx - d : -p.hx - 1, -p.hy - 1, -p.hz - 1], hi = [e.x > 0 ? p.hx + 1 : -p.hx + d, p.hy + 1, p.hz + 1];
    if (!thru) K.push([-e.x, 0, 0, -(p.hx - d)]); else { lo[0] = -p.hx - 1; hi[0] = p.hx + 1; }
    for (const i of [1, 2]) if (Math.abs(N.getComponent(i)) > 0.999) { const m = s / N.getComponent(i); lo[i] = m - k / 2 - 0.01; hi[i] = m + k / 2 + 0.01; }     // square to a side: the cut's own box is the kerf's, so the pieces either side forget it
    q = addCut(p, thru ? { K, lo, hi } : { K, lo, hi, sh: 0.7 }) || p; clack();
    const w = p.mesh.localToWorld(c.O.clone().addScaledVector(e, p.hx - d)); dust(w.x, w.y, w.z, 14, 2, 12, 0);
    if (SB.pieces.length > n0) { const ws = p.st.kind === 'box' ? sawHalf(p, N) : p.hy, sq = p.st.kind !== 'box' || Math.abs(N.y) > 0.999 || Math.abs(N.z) > 0.999; toast(!sq ? 'Sawn down its length, in two.' : (p.st.kind === 'box' ? 'Sawn down its length: ' : 'Split: ') + mm1(s - k / 2 + ws) + ' mm and ' + mm1(ws - s - k / 2) + ' mm across.'); }
    else toast('Sawn ' + (Math.round(d * 10) / 10) + ' cm down into the end.'); }
  if (was && !q.gone) SB.sel = q; setTool(SB.tool); settleAll(); sbRefresh();
}
/* Sawn along the grain through a board on its edge, or a dowel lying down: the kerf is taken out of the wood the whole length, as a cut like any other, and the part is in
   two (sunder). A plain dowel is first turned about its length so the kerf is square to its frame, as when split standing (downDone). */
function ripDone(c) {
  const p = c.p, was = SB.sel === p, k = c.k, n0 = SB.pieces.length, ws = ripHalf(p, c.N), s = c.lx; let N = c.N;
  if (c.kf) { p.mesh.remove(c.kf); c.kf.geometry.dispose(); } SB.cut = null; S.spd = 0;
  if (p.st.kind !== 'box' && plainDowel(p) && Math.abs(N.z) < 0.9999) { p.mesh.quaternion.multiply(QT.setFromAxisAngle(AXV[0], Math.atan2(-N.y, N.z))); touch(p); N = V3(0, 0, 1); }
  const K = [[N.x, N.y, N.z, s + k / 2], [-N.x, -N.y, -N.z, -(s - k / 2)]], lo = [-p.ext - 1, -p.hy - 1, -p.hz - 1], hi = [p.ext + 1, p.hy + 1, p.hz + 1];      // the whole length, to the tips of a mitred end
  for (const i of [1, 2]) if (Math.abs(N.getComponent(i)) > 0.999) { const m = s / N.getComponent(i); lo[i] = m - k / 2 - 0.01; hi[i] = m + k / 2 + 0.01; }     // square to a side: the cut's own box is the kerf's, so the pieces either side forget it
  const q = addCut(p, { K, lo, hi }) || p; clack(); const w = p.mesh.localToWorld(N.clone().multiplyScalar(s)); dust(w.x, w.y, w.z, 22, 2, 14, 0);
  if (SB.pieces.length <= n0) toast('Sawn along it, but it still holds together.'); else toast('Sawn along it: ' + mm1(s - k / 2 + ws) + ' mm and ' + mm1(ws - s - k / 2) + ' mm ' + (p.st.kind !== 'box' ? 'across.' : 'thick.'));
  if (was && !q.gone) SB.sel = q; setTool(SB.tool); settleAll(); sbRefresh();
}
/* A backsaw's spine (the dozuki's) stops it as deep as the blade is below it: a cut deeper than that is left as a kerf at that depth, for a saw with no back to carry on in. */
/* Why a saw cannot cut where it is held, said so a beginner knows what to press: too thin to cut along, too short to cut across, or tilted so far the cut would leave by the end. */
const sawNoRoom = (rip, a) => { if (CATCH.why) return CATCH.why; const tilt = SAW_ANGLES[SB.ang]; if (a && !tilt) return 'Your line is drawn at ' + Math.round(Math.abs(a) * 1800 / Math.PI) / 10 + '°, and a cut along it would come out through the end. Saw across square, away from the line, or along the grain (C).'; return rip ? 'Too thin to cut along the grain here. Press\u00a0C to cut across the grain instead.' : a ? 'The saw is angled ' + Math.abs(tilt) + '°, so this cut would come out through the end. Press\u00a0' + (tilt > 0 ? '[ (or the − button' : '] (or the + button') + ' by Angle) until it is straight, or C to cut along the grain.' : 'Too short to cut across here. Press\u00a0C to cut along the grain instead.'; };
const spineStop = (t, stop) => t.spine ? Math.min(stop, t.spine) : stop, SPINESAY = 'The stiff back on top of the blade is down on the wood, so this saw can go no deeper. A saw without a back (the hand saw or the ryoba) can carry on the cut from here.';
function kerfTo(c, d) {                                      // the saw's cut across or along a part lying down, left at depth d: a kerf as a cut, not the part in two
  const p = c.p, e = c.e, k = c.k, { N, O } = sawFrame(p, c.lx, c.a, c.rip, e), s0 = N.dot(O), K = [[N.x, N.y, N.z, s0 + k / 2], [-N.x, -N.y, -N.z, -(s0 - k / 2)], [-e.x, -e.y, -e.z, -(sawHalf(p, e) - d)]];
  if (c.kf) { p.mesh.remove(c.kf); c.kf.geometry.dispose(); } SB.cut = null; S.spd = 0; const was = SB.sel === p;
  const q = addCut(p, { K, lo: [-p.ext - 1, -p.hy - 1, -p.hz - 1], hi: [p.ext + 1, p.hy + 1, p.hz + 1], sh: 0.7 }) || p; clack(); toast('Sawn ' + cmS(d) + ' cm deep. ' + SPINESAY);
  if (was && !q.gone) SB.sel = q; setTool(SB.tool); settleAll(); sbRefresh();
}
