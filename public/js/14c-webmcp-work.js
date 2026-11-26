// Kerf · WebMCP, the third part: chisel recesses, fret-saw outlines, finishes, paint and carving, inscriptions, and sanding, planing and rasping.
'use strict';
/* Nothing here runs where the browser has no WebMCP (KMCP is null; 14-webmcp.js). Spots and places on a face are given as in 14b-webmcp-build.js: a face that looks top,
   front, back, left or right, and cm from the part's box. A shape or a line on a face is a list of points on it, each [a, b]: on the top, [from_left_cm, from_front_cm];
   on the front or the back, [from_left_cm, from_bottom_cm]; on the left or the right, [from_front_cm, from_bottom_cm]. The pointer is dragged through them as a hand
   draws, and what the game says comes back in its own words. */
if (KMCP) {
const { AG, r2, frame, frames, sleep, no, saidSince, ptr, PT, key, click, partOf, partInfo, readyToWork, inHand, screenOf, tipNow, json, PARTP, TOOLP, aimSpot, anySpot, spotOf, SPOTP, grip, REPEATP, repeatable, movePair, PAIRK } = KMCP;
const PAIR = { top: ['from_left_cm', 'from_front_cm'], front: ['from_left_cm', 'from_bottom_cm'], back: ['from_left_cm', 'from_bottom_cm'], left: ['from_front_cm', 'from_bottom_cm'], right: ['from_front_cm', 'from_bottom_cm'] };
function onFace(s, ab) {                                     // a point [a, b] on the plane of the face the spot is on: in the world, whether or not there is wood there
  const f = s.f, k = PAIR[f], w = s.w.clone(), b = s.b; const put = (name, v) => { if (name === 'from_left_cm') w.x = b.min.x + v; else if (name === 'from_front_cm') w.z = b.max.z - v; else w.y = b.min.y + v; };
  put(k[0], Number(ab[0])); put(k[1], Number(ab[1])); return w;
}
const atPair = (f, ab) => { const o = { face: f }; o[PAIR[f][0]] = Number(ab[0]); o[PAIR[f][1]] = Number(ab[1]); return o; };
async function dragThrough(pts, shift) {                     // the button held, the pointer drawn through screen points no more than 6 pixels at a time
  for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6)); for (let j = 1; j <= n; j++) { ptr('pointermove', x0 + (x1 - x0) * j / n, y0 + (y1 - y0) * j / n, shift); await frame(); } }
}
const changed = (p0, p) => { const a = partInfo(p); return a; };

/* ---------- the chisel: a rectangle dragged out on a face, then struck to the depth stop */
async function chisel(a, signal) {
  await readyToWork(); const t = await inHand(a, t => t.kind === 'chisel', 'Give tool "chisel" (2 mm a blow), "nomi" (4 mm) or "zao" (3 mm).'), p = partOf(a.part), f = a.face || 'top';
  if (!Array.isArray(a.from) || !Array.isArray(a.to)) no('Give from and to: two opposite corners of the recess on the face, each [a, b] in cm (' + PAIR[f] + ').');
  if (!!a.dovetail !== !!SB.dove) key('c');
  if (a.through) { if (!SB.thru) { SB.thru = true; renderOpts(); } }      /* the Through button */
  else { const want = Number(a.depth_mm) / 10; if (!(want > 0)) no('Give depth_mm, or through true.'); if (SB.thru) { SB.thru = false; renderOpts(); } for (let n = 0; n < 400 && Math.abs(SB.stop - want) > 0.01; n++) key(SB.stop < want ? ']' : '['); if (Math.abs(SB.stop - want) > 0.01) no('The depth stop goes from 1 to 300 mm, a millimetre at a time.'); }
  const s = await aimSpot(p, atPair(f, a.from), 30), said = AG.said.length, B = screenOf(onFace(s.s, a.to));
  ptr('pointerdown', s.x, s.y); try { await frame(); await dragThrough([[s.x, s.y], B]); } finally { ptr('pointerup', PT.x, PT.y); } await frames(2);
  if (!SB.chop || SB.chop.stage !== 'chop') no(saidSince(said) || 'No recess was marked.');
  const c = SB.chop, r = { ua: Math.min(a.from[0], a.to[0]), ub: Math.max(a.from[0], a.to[0]), va: Math.min(a.from[1], a.to[1]), vb: Math.max(a.from[1], a.to[1]) }, sz = s.s.b.getSize(V3(0, 0, 0)), k = PAIR[f].map(n => n === 'from_left_cm' ? sz.x : n === 'from_front_cm' ? sz.z : sz.y);
  let hold = null; for (const ab of [[r.ua - 0.6, (r.va + r.vb) / 2], [r.ub + 0.6, (r.va + r.vb) / 2], [(r.ua + r.ub) / 2, r.va - 0.6], [(r.ua + r.ub) / 2, r.vb + 0.6]]) if (ab[0] > 0.1 && ab[0] < k[0] - 0.1 && ab[1] > 0.1 && ab[1] < k[1] - 0.1) { hold = ab; break; }   /* struck with the hand beside the recess, on wood that stays */
  const H = screenOf(onFace(s.s, hold || [(r.ua + r.ub) / 2, (r.va + r.vb) / 2])), T0 = performance.now();
  ptr('pointermove', H[0], H[1]); await frame(); ptr('pointerdown', H[0], H[1]);
  try { while (SB.chop === c && performance.now() - T0 < 60000 && !(signal && signal.aborted)) { await frame(); if (!sbPick()) { ptr('pointermove', PT.x + 3, PT.y); } } } finally { ptr('pointerup', PT.x, PT.y); }
  if (SB.chop === c) key('escape'); await frames(2);      /* left at the depth it reached */
  const q = p.gone ? SB.sel || SB.pieces[SB.pieces.length - 1] : p; AG.last = q.id; return (saidSince(said) || 'Chopped.') + (q !== p ? '\nPart ' + p.id + ' is now part ' + q.id + '.' : '') + '\n' + json(partInfo(q));
}

/* ---------- the fret saws: a ready shape in a box, or a line drawn by hand, sawn right through. A ready shape stands the way that is up on the screen as it is marked (an arch's top,
   an ogive's point): the view is turned so that up is the way asked. The blade is pressed and stroked from a place on the board itself */
const POINTS = { back: [0, [0, 0, -1]], front: [Math.PI, [0, 0, 1]], right: [-Math.PI / 2, [1, 0, 0]], left: [Math.PI / 2, [-1, 0, 0]] }, RCF = new THREE.Raycaster(), DOWN = V3(0, -1, 0);
const topPlane = p => ({ f: 'top', b: p.box.clone(), w: p.box.getCenter(V3(0, 0, 0)).setY(p.box.max.y) });      /* the top face's plane, for points on it whether or not there is wood */
function woodAt(qs, w) { for (const q of qs) { RCF.set(V3(w.x, q.box.max.y + 5, w.z), DOWN); if (RCF.intersectObject(q.mesh, false).length) return q; } return null; }      /* the part with wood under that place, seen from above */
function pressAt(p, pts) {                                   // where the pointer goes down: the line's first point, or where it first comes onto the wood a hair inside the edge
  const s = topPlane(p), sz = s.b.getSize(V3(0, 0, 0)), ok = q => q[0] >= 0.05 && q[0] <= sz.x - 0.05 && q[1] >= 0.05 && q[1] <= sz.z - 0.05 && woodAt([p], onFace(s, q));
  if (ok(pts[0])) return { at: pts[0], rest: pts.slice(1) };
  for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.02));
    for (let k = 1; k <= n; k++) { const q = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]; if (ok(q)) return { at: q, rest: pts.slice(i + 1) }; } }
  no('The line never comes onto the wood of part ' + p.id + ' (its top is ' + r2(sz.x) + ' cm from left to right and ' + r2(sz.z) + ' cm from front to back).');
}
async function onPart(p) {                                   // a place on the screen where the pointer is on the part, to hold the saw's button down on
  const b = p.box; for (const [fx, fz] of [[0.5, 0.5], [0.3, 0.5], [0.7, 0.5], [0.5, 0.3], [0.5, 0.7], [0.15, 0.5], [0.85, 0.5], [0.2, 0.2], [0.8, 0.8], [0.2, 0.8], [0.8, 0.2]]) {
    const [x, y] = screenOf(V3(b.min.x + (b.max.x - b.min.x) * fx, b.max.y, b.min.z + (b.max.z - b.min.z) * fz)); if (x < 4 || y < 4 || x > window.innerWidth - 4 || y > window.innerHeight - 4) continue;
    ptr('pointermove', x, y); await frame(); const pk = sbPick(); if (pk && pk.object.userData.p === p) return [x, y]; }
  return null;
}
async function fret(a, signal) {
  await readyToWork(); const t = await inHand(a, t => t.kind === 'fret', 'Give tool "coping" (reaches 12 cm in from an edge), "mawashi" (no frame, reaches anywhere) or "gangsi" (8.5 cm).'), p = partOf(a.part), f = 'top';
  const shape = a.shape || 'free', si = FSHAPES.findIndex(x => x[0] === shape); if (si < 0) no('shape has to be one of ' + FSHAPES.map(x => x[0]).join(', ') + '.');
  const pt = a.points || 'back'; if (!POINTS[pt]) no('points has to be back, front, left or right.');
  if (SB.fret) { SB.fret = null; meter(null); }
  for (let n = 0; n < FSHAPES.length && SB.fshape !== si; n++) key('c'); if (SB.fshape !== si) no('The shape could not be chosen.');
  if (!!a.keep_offcut !== !!SB.offcut) { SB.offcut = !SB.offcut; renderOpts(); }      /* the Keep / Scrap what falls out button */
  const pts = shape === 'free' ? a.path : [a.from, a.to]; if (!Array.isArray(pts) || pts.length < 2 || pts.some(q => !Array.isArray(q) || q.length !== 2 || !q.every(v => isFinite(Number(v))))) no(shape === 'free' ? 'Give path: the line to saw along, as points [from_left_cm, from_front_cm] on the top face; it must start on the wood, and run out over an edge at both ends or close on itself.' : 'Give from and to: two opposite corners of the box the shape fills, each [from_left_cm, from_front_cm] on the top face.');
  const P = pts.map(q => [Number(q[0]), Number(q[1])]);
  if (shape === 'free') { const k = rdp(P, 0.03).length; if (k > 90) no('The fret saw follows a line of at most 90 points where it turns; this one turns at ' + k + '. Saw it as two lines, or give it fewer teeth or bends.'); }
  let go = shape === 'free' ? pressAt(p, P) : { at: P[0], rest: [P[1]] };
  if (shape !== 'free') { const sz = p.box.getSize(V3(0, 0, 0)); go.at = [clamp(P[0][0], 0.04, sz.x - 0.04), clamp(P[0][1], 0.04, sz.z - 0.04)]; }      /* a corner on the very edge: the pointer goes down a hair inside it, and the shape still runs to the edge */
  const s0 = topPlane(p), world = [go.at].concat(go.rest).map(q => onFace(s0, q));
  const s = await aimSpot(p, atPair(f, go.at), 14, { az: POINTS[pt][0], fit: world }), said = AG.said.length, scr = world.map(w => screenOf(w));
  let wrong = false; ptr('pointerdown', s.x, s.y);
  try { await frame(); const F0 = SB.fret; if (F0 && shape !== 'free') { const l = V3(...POINTS[pt][1]).applyQuaternion(p.mesh.quaternion.clone().invert()).toArray(), [iu, iv] = UV[F0.ax], up = Math.abs(l[iu]) > Math.abs(l[iv]) ? [Math.sign(l[iu]), 0] : [0, Math.sign(l[iv])]; wrong = F0.up[0] !== up[0] || F0.up[1] !== up[1]; }
    await dragThrough(scr); } finally { ptr('pointerup', PT.x, PT.y); } await frames(3);
  const F = SB.fret; if (!F || F.stage !== 'saw') no(saidSince(said) || 'No line was marked to saw along.');
  if (wrong) { key('escape'); no('The shape could not be laid pointing ' + pt + ' on this part (its top face does not run that way). Turn the part so that a side of it faces ' + pt + '.'); }
  await frames(2); if (F.need || F.wait) { const why = saidSince(said) || F.wait || 'The saw cannot start.'; key('escape'); await frames(1); no(why + (F.wait ? ' (Lift it 8 cm or more and hold it in the air with kerf_nudge_part, or slide it over the edge of the bench, then call again.)' : '')); }
  const was = SB.pieces.map(q => q.id), at = await onPart(p); if (!at) { key('escape'); no('The pointer could not be brought onto part ' + p.id + ' to saw it.'); }
  const [cx, cy] = at, T0 = performance.now(); let y = cy, dir = -1;
  ptr('pointerdown', cx, cy);
  try { while (SB.fret === F && performance.now() - T0 < 120000 && !(signal && signal.aborted)) { y += dir * 10; if (Math.abs(y - cy) >= 100) dir = -dir; ptr('pointermove', cx, y); await frame(); } } finally { ptr('pointerup', PT.x, PT.y); }
  await frames(2); const words = saidSince(said); if (SB.fret === F) { key('escape'); no((words ? words + ' ' : '') + 'It was not sawn round in two minutes, and is left unsawn.'); }
  if (F.prog < F.len) no((words || 'The saw came off the line.') + ' Nothing was sawn.');
  let made = (p.gone ? [] : [p]).concat(SB.pieces.filter(q => !was.includes(q.id))), kept = null, gone = [];      /* the board itself, if it kept its number, and what came away */
  if (a.keep_at) { const w = onFace(s0, [Number(a.keep_at[0]), Number(a.keep_at[1])]); kept = woodAt(made, w);
    if (kept) { for (const q of made) if (q !== kept && !q.gone) { gone.push(q.id); grip(q); key('delete'); } made = [kept]; setTool(t.id); await frames(1); } }      /* the Hand put the pieces away; the saw is taken up again for the next line */
  const big = made.slice().sort((u, v) => v.box.getSize(V3(0, 0, 0)).toArray().reduce((m, x) => m * x, 1) - u.box.getSize(V3(0, 0, 0)).toArray().reduce((m, x) => m * x, 1))[0];
  AG.last = (kept || (!p.gone ? p : big) || p).id;
  return (words || 'Sawn out.') + '\nThe parts now: ' + (made.length ? made.map(q => 'part ' + q.id + ' (' + r2(q.L) + ' cm long)').join(', ') : 'part ' + p.id) + '.' + (a.keep_at ? (kept ? ' Kept part ' + kept.id + ', the piece with wood at keep_at; scrapped ' + (gone.length ? 'part ' + gone.join(', part ') : 'nothing') + '.' : ' No piece has wood at keep_at, so all are kept.') : '') + '\n' + json(made.map(partInfo));
}

/* ---------- finishes, paint and carving, words cut in */
async function finish(a) {
  await readyToWork(); await inHand(a, t => t.kind === 'brush', 'Give tool "brush".'); const p = partOf(a.part); if (!FINS[a.finish]) no('finish has to be one of ' + Object.keys(FINS).join(', ') + '.');
  SB.fin = a.finish; if (!!a.one_face !== !!SB.face) key('c'); renderOpts();      /* the finish chips; C: one face or the whole part */
  const s = await anySpot(p, a), said = AG.said.length; await click(s.x, s.y, !!a.whole_piece); await frames(2);
  return (saidSince(said) ? saidSince(said) + '\n' : '') + FINS[a.finish][0] + ' on ' + (a.one_face ? 'the ' + s.s.f + ' face of part ' + p.id : a.whole_piece ? 'the whole piece part ' + p.id + ' is in (' + groupOf(p).map(q => q.id).join(', ') + ')' : 'part ' + p.id) + '.';
}
async function draw(a) {
  await readyToWork(); const t = await inHand(a, t => t.kind === 'paint' || t.kind === 'carve', 'Give a brush ("flat", "roundb", "liner", "maobi", "hake") or a carving tool ("vtool", "maruto", "kedao", "pyro").'), p = partOf(a.part), f = a.face || 'top';
  if (a.size_mm != null) { const i = t.sizes.findIndex(z => Math.abs(z - Number(a.size_mm) / 10) < 1e-3); if (i < 0) no('The ' + t.name.toLowerCase() + ' comes in ' + t.sizes.map(z => r2(z * 10)).join(', ') + ' mm.'); for (let n = 0; n < 6 && sizeI(t) !== i; n++) key(sizeI(t) < i ? ']' : '['); }
  if (a.color) { if (!/^#[0-9a-f]{6}$/i.test(a.color)) no('color is #rrggbb.'); SB.col = a.color.toLowerCase(); renderOpts(); }      /* a swatch, or the colour mixer */
  const path = a.path; if (!Array.isArray(path) || path.length < 2) no('Give path: at least two points on the face, each [a, b] in cm (' + PAIR[f] + ').');
  const s = await aimSpot(p, atPair(f, path[0]), 34), said = AG.said.length, scr = path.map(q => screenOf(onFace(s.s, q)));
  ptr('pointerdown', s.x, s.y); try { await frame(); await dragThrough(scr); } finally { ptr('pointerup', PT.x, PT.y); } await frames(2);
  const words = saidSince(said); if (words && /can't|cannot/.test(words)) no(words); AG.last = p.id;
  return (t.kind === 'paint' ? 'Painted' : t.id === 'pyro' ? 'Burnt' : 'Carved') + ' a line of ' + path.length + ' points on the ' + f + ' of part ' + p.id + ' with the ' + t.name.toLowerCase() + ' (' + r2(t.sizes[sizeI(t)] * 10) + ' mm' + (t.kind === 'paint' ? ', ' + SB.col : '') + ').' + (words ? '\nThe game said: ' + words : '');
}
async function letters(a) {
  await readyToWork(); const t = await inHand(a, t => t.kind === 'letters', 'Give tool "letters".'), p = partOf(a.part); const text = String(a.text || '').slice(0, 60); if (!text.trim()) no('Give the words, text.');
  if (a.height_mm != null) { const i = t.sizes.findIndex(z => Math.abs(z - Number(a.height_mm) / 10) < 1e-3); if (i < 0) no('Letters come ' + t.sizes.map(z => r2(z * 10)).join(', ') + ' mm high.'); for (let n = 0; n < 8 && sizeI(t) !== i; n++) key(sizeI(t) < i ? ']' : '['); }
  SB.text = text; renderOpts();      /* typed into the box */
  const s = await aimSpot(p, a, 34), said = AG.said.length; await click(s.x, s.y); await frames(2); const words = saidSince(said); if (words) no(words);
  return 'Cut "' + text + '" into the ' + s.s.f + ' of part ' + p.id + ', ' + r2(t.sizes[sizeI(t)] * 10) + ' mm high, centred on the spot.';
}

/* ---------- sanding, planing, the spokeshave and the rasp: strokes rubbed over a spot */
async function rub(a, signal) {
  await readyToWork(); const t = await inHand(a, t => ['sand', 'plane', 'shave', 'rasp'].includes(t.kind), 'Give tool "block" (sanding), a plane ("no4", "kanna", "baozi"), a spokeshave ("shave", "nankin") or a rasp ("rasp", "kiridashi", "mucuo", "drawknife").'), p = partOf(a.part);
  const n = clamp(Math.round(Number(a.strokes) || 10), 1, 80), s = await aimSpot(p, a, 34), said = AG.said.length, before = partInfo(p);
  const L = V3(1, 0, 0).applyQuaternion(p.mesh.quaternion), d = a.direction === 'across' ? V3(0, 1, 0).cross(L).normalize() : L, A = screenOf(s.s.w), B = screenOf(s.s.w.clone().addScaledVector(d, 4)), len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / len, uy = (B[1] - A[1]) / len;
  const reach = Math.min(90, len * 1.5);
  ptr('pointerdown', s.x, s.y); try { await frame(); for (let i = 0; i < n && !(signal && signal.aborted); i++) await dragThrough([[PT.x, PT.y], [s.x + ux * reach, s.y + uy * reach], [s.x - ux * reach, s.y - uy * reach], [s.x, s.y]]); } finally { ptr('pointerup', PT.x, PT.y); }
  await frames(2); const q = p.gone ? SB.sel : p, words = saidSince(said);
  return 'Rubbed ' + n + ' strokes ' + (a.direction === 'across' ? 'across' : 'along') + ' the ' + s.s.f + ' of part ' + p.id + ' with the ' + t.name.toLowerCase() + '.' + (words ? '\nThe game said: ' + words : '') + '\nBefore: ' + json(before) + '\nAfter: ' + json(q ? partInfo(q) : null);
}

const movePts = (a, k, da, db, drift) => { const v = a[k]; if (!Array.isArray(v)) return; a[k] = Array.isArray(v[0]) ? v.map(q => movePair(a.face, q, da, db, drift)) : movePair(a.face, v, da, db, drift); };      /* a path of points, or one corner */
const PATHP = d => ({ type: 'array', items: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 }, description: d });
KMCP.register([
  { name: 'kerf_chisel',
    description: 'With a chisel ("chisel" 2 mm a blow, "nomi" 4 mm, "zao" 3 mm): drags out a rectangle on a flat face, from one corner to the opposite (from, to: [a, b] in cm on the face; on the top [from_left_cm, from_front_cm], on the front or back [from_left_cm, from_bottom_cm], on the left or right [from_front_cm, from_bottom_cm]), then strikes until it is chopped down to depth_mm (or right through). A rectangle run out over an edge makes a notch or a housing; inside the face, a mortise. dovetail true makes it narrow at its mouth. repeat chops a row or a grid of the same recess (the openings of a lattice, a row of mortises). Says the size and depth chopped.',
    inputSchema: { type: 'object', properties: { part: PARTP, face: SPOTP.face, from: PATHP('One corner, [a, b] in cm.'), to: PATHP('The opposite corner.'), depth_mm: { type: 'number' }, through: { type: 'boolean' }, dovetail: { type: 'boolean' }, repeat: REPEATP, tool: TOOLP('"chisel", "nomi" or "zao".') }, required: ['part', 'from', 'to'] },
    run: repeatable(chisel, (a, da, db, d) => { movePts(a, 'from', da, db, d); movePts(a, 'to', da, db, d); return a; }) },
  { name: 'kerf_fret_cut',
    description: 'With a fret saw ("coping", "mawashi", "gangsi"): marks an outline on the top face of a part and saws round it right through. shape "free": a line through the points of path ([from_left_cm, from_front_cm] each); it either runs out over the edge at both ends (cutting off what lies beyond it: the sloped top of a gable end, a curve on an end, a sawtooth edge) or closes on itself (an opening, which needs a hole drilled right through inside it first, for the blade). A line may start or end over the edge or off the wood: it is begun where it first comes onto the wood. It may bend at up to 90 points. Other shapes ("rect", "circle", "arch", "ogive", "diamond") fill the box from one corner to the other (from, to), standing the way points says: the top of an arch or the point of an ogive toward the back (default), front, left or right of the bench, as seen from above (cut a gable lying flat with points toward the edge that will be up). The blade comes out under the board and wants 8 cm of air under the line: hold the part up 8 cm or more above the bench and anything on it (kerf_nudge_part), or slide it over the bench\'s edge first; the game says when it cannot. The coping saw\'s frame reaches 12 cm in from an edge, the wire saw 8.5, the mawashibiki anywhere. keep_offcut keeps what falls out of an opening as a part. A line from edge to edge leaves two parts or more: keep_at [from_left_cm, from_front_cm] keeps the one with wood at that place and scraps the rest. repeat saws the same line or shape again in a row or a grid (each opening needs its own hole).',
    inputSchema: { type: 'object', properties: { part: PARTP, shape: { type: 'string', enum: FSHAPES.map(x => x[0]) }, path: PATHP('shape free: the line, as points [from_left_cm, from_front_cm] on the top face.'), from: { type: 'array', items: { type: 'number' } }, to: { type: 'array', items: { type: 'number' } }, points: { type: 'string', enum: Object.keys(POINTS), description: 'Which way a ready shape stands, seen from above: its top (an arch) or its point (an ogive) toward the back (default), front, left or right.' }, keep_offcut: { type: 'boolean' }, keep_at: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2, description: '[from_left_cm, from_front_cm] on the top face, as before the cut: keep the piece with wood there, scrap the others.' }, repeat: REPEATP, tool: TOOLP('"coping", "mawashi" or "gangsi".') }, required: ['part'] },
    run: repeatable(fret, (a, da, db, d) => { for (const k of ['path', 'from', 'to']) movePts(a, k, da, db, d); if (a.keep_at) a.keep_at = movePair('top', a.keep_at, da, db, d); a.face = 'top'; return a; }) },
  { name: 'kerf_finish',
    description: 'With the finishing brush: puts a finish on a part, on one face of it (one_face, at the spot), or on the whole joined piece (whole_piece, as Shift-click). Finishes: ' + Object.keys(FINS).map(k => k + ' (' + FINS[k][0] + ')').join(', ') + '.',
    inputSchema: { type: 'object', properties: Object.assign({ part: PARTP, finish: { type: 'string', enum: Object.keys(FINS) }, one_face: { type: 'boolean' }, whole_piece: { type: 'boolean' } }, SPOTP, { tool: TOOLP('"brush".') }), required: ['part', 'finish'] },
    run: finish },
  { name: 'kerf_draw',
    description: 'Paints, carves or burns a line on a face of a part: the pointer is drawn through the points of path with the button held. Brushes ("flat", "roundb", "liner", "maobi", "hake") paint in color; gouges ("vtool", "maruto", "kedao") carve a groove; "pyro" burns a line. size_mm picks the width. On the wood\'s own faces only: not on a surface left by a saw or a chisel (the game says so). repeat draws the same line again in a row or a grid (a band of zigzags, rows of scales).',
    inputSchema: { type: 'object', properties: { part: PARTP, face: SPOTP.face, path: PATHP('Points on the face, [a, b] in cm: on the top [from_left_cm, from_front_cm], on the front or back [from_left_cm, from_bottom_cm], on the left or right [from_front_cm, from_bottom_cm].'), size_mm: { type: 'number' }, color: { type: 'string', description: '#rrggbb, for paint.' }, repeat: REPEATP, tool: TOOLP('a brush, a gouge or "pyro".') }, required: ['part', 'path'] },
    run: repeatable(draw, (a, da, db, d) => { movePts(a, 'path', da, db, d); return a; }) },
  { name: 'kerf_inscribe',
    description: 'With "letters": cuts a line of words into a face, centred on the spot and running along the part. height_mm picks the size; the game says when the words do not fit there.',
    inputSchema: { type: 'object', properties: Object.assign({ part: PARTP, text: { type: 'string' }, height_mm: { type: 'number' } }, SPOTP, { tool: TOOLP('"letters".') }), required: ['part', 'text'] },
    run: letters },
  { name: 'kerf_rub',
    description: 'Rubs a tool back and forth over a spot for a number of strokes, along the part or across it: the sanding block smooths a face and takes pencil and paint off; a plane ("no4", "kanna", "baozi") takes a shaving off the face or edge it is on with each full pass (0.5 or 1 mm); a spokeshave rounds the long corner nearest the spot; a rasp, the kiridashi or the file takes a flat off the corner nearest the spot. A plane works only on a loose part. Returns the part before and after.',
    inputSchema: { type: 'object', properties: Object.assign({ part: PARTP }, SPOTP, { strokes: { type: 'number', description: '1 to 80. Default 10.' }, direction: { type: 'string', enum: ['along', 'across'] }, tool: TOOLP('"block", a plane, a spokeshave or a rasp.') }), required: ['part'] },
    run: rub }]);
}
