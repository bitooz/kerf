// Kerf · WebMCP, the fourth part: a part set exactly in place at any angle, and a part (or a joined piece) made again, or made again as its mirror image.
'use strict';
/* Nothing here runs where the browser has no WebMCP (KMCP is null; 14-webmcp.js). A part's own frame is the one it has as it comes off the rack: its length, its width and its
   thickness, from its middle. kerf_read_bench gives each part's pose: where that middle is, and which way its length, its width and its thickness run, as vectors on the bench.
   Placing goes as a hand goes: the part is lifted clear of everything, turned in the air, carried over, and brought to its place from the side asked, as solid as ever. It stops
   against anything in the way, and stays held in the air there until it is let go. */
if (KMCP) {
const { AG, No, r2, frame, frames, sleep, no, saidSince, key, partOf, partInfo, readyToWork, json, PARTP, grip, stoppedBy } = KMCP;
const r4 = v => Math.round(v * 1e4) / 1e4, VEC = { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 };
const vec = (v, name) => { if (!Array.isArray(v) || v.length !== 3 || !v.every(x => isFinite(Number(x)))) no(name + ' is [x, y, z].'); const w = V3(Number(v[0]), Number(v[1]), Number(v[2])); if (w.length() < 1e-6) no(name + ' cannot be [0, 0, 0].'); return w.normalize(); };
function aim(p, a) {                                         // the turn that brings the part to the directions asked: the least turn that does it, where only one is given
  const L = a.length_dir != null ? vec(a.length_dir, 'length_dir') : null, T = a.thickness_dir != null ? vec(a.thickness_dir, 'thickness_dir') : null, W = a.width_dir != null ? vec(a.width_dir, 'width_dir') : null, q = p.mesh.quaternion;
  const n = [L, T, W].filter(Boolean).length; if (!n) return new THREE.Quaternion();
  if (n === 1) { const [v, i] = L ? [L, 0] : T ? [T, 1] : [W, 2]; return new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 0).setComponent(i, 1).applyQuaternion(q), v); }
  let X = L, Y = T, Z = W;      /* two of the three: the third is square to both, and the second is squared to the first */
  if (X && Y) { Y = Y.clone().addScaledVector(X, -Y.dot(X)); if (Y.length() < 1e-4) no('length_dir and thickness_dir run the same way.'); Y.normalize(); Z = V3(0, 0, 0).crossVectors(X, Y); }
  else if (X && Z) { Z = Z.clone().addScaledVector(X, -Z.dot(X)); if (Z.length() < 1e-4) no('length_dir and width_dir run the same way.'); Z.normalize(); Y = V3(0, 0, 0).crossVectors(Z, X); }
  else { Z = Z.clone().addScaledVector(Y, -Z.dot(Y)); if (Z.length() < 1e-4) no('thickness_dir and width_dir run the same way.'); Z.normalize(); X = V3(0, 0, 0).crossVectors(Y, Z); }
  const want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); return want.multiply(q.clone().invert());
}
function anchorOf(p, a) {                                    // the point of the part that is put at the place: in its own frame, from its middle; or a hole's mouth
  const an = a.anchor || {}; if (an.now_cm) { const w = an.now_cm; if (![w.x, w.y, w.z].every(v => isFinite(Number(v)))) no('anchor.now_cm is { x, y, z }.'); const W = V3(Number(w.x), Number(w.y), Number(w.z)); if (p.box.distanceToPoint(W) > 1) no('anchor.now_cm is ' + r2(p.box.distanceToPoint(W)) + ' cm from part ' + p.id + '\'s box: give a point of the part as it lies now.'); return p.mesh.worldToLocal(W); }      /* a point of the part where it is now: as a hand takes it by that point */
  if (an.hole != null) { const hs = p.holes.filter(h => h.depth > 0.01), h = hs[Number(an.hole)]; if (!h) no('Part ' + p.id + ' has ' + hs.length + ' holes (numbered from 0, as kerf_read_bench lists them).'); return V3(h.p[0], h.p[1], h.p[2]); }
  const v = [Number(an.along_cm) || 0, Number(an.up_cm) || 0, Number(an.across_cm) || 0], h = [p.hx, p.hy, p.hz]; for (let i = 0; i < 3; i++) if (Math.abs(v[i]) > h[i] + 1e-6) no('The anchor is off the part: along_cm goes from ' + r2(-p.hx) + ' to ' + r2(p.hx) + ', across_cm from ' + r2(-p.hz) + ' to ' + r2(p.hz) + ', up_cm from ' + r2(-p.hy) + ' to ' + r2(p.hy) + '.');
  return V3(v[0], v[1], v[2]);
}
const FROM = { above: [0, 1, 0], front: [0, 0, 1], back: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0] };
function hitIds(ps) { const g = ps[0].grp, out = []; for (const q of SB.pieces) { if (q.grp === g) continue; if (ps.some(p => solidHit(p, q, EPS))) out.push(q.id); } return out; }
async function place(a) {
  await readyToWork(); if (SB.cut) no('The saw is still in a cut. Saw it through first.'); const p = partOf(a.part), ps = grip(p, a.whole_piece), said = AG.said.length;
  const T = a.at_cm; if (!T || ![T.x, T.y, T.z].every(v => isFinite(Number(v)))) no('Give at_cm: { x, y, z }, where the anchor is to go.'); const at = V3(Number(T.x), Number(T.y), Number(T.z));
  const from = a.approach || 'above'; if (from !== 'none' && !FROM[from]) no('approach has to be above, front, back, left, right or none.');
  const D = aim(p, a), Al = anchorOf(p, a), save = ps.map(q => [q.mesh.position.clone(), q.mesh.quaternion.clone(), q.float]), back = () => { ps.forEach((q, i) => { q.mesh.position.copy(save[i][0]); q.mesh.quaternion.copy(save[i][1]); q.float = save[i][2]; touch(q); }); };
  const anc = () => p.mesh.localToWorld(Al.clone()), others = SB.pieces.filter(q => q.grp !== ps[0].grp), top = others.reduce((m, q) => Math.max(m, q.box.max.y), 0);
  const fail = text => { back(); no(text); };
  try {
    for (const q of ps) q.float = true;      /* held, as Page Up holds it */
    const lift = top + 2 - gbox(ps).min.y; if (lift > 0 && sweep(ps, 0, lift, 0) < 0.999) fail('It cannot be lifted clear to bring it there: ' + stoppedBy(ps) + ' holds it or lies on it. Take that off first, or knock it loose.');
    const c = gbox(ps).getCenter(V3(0, 0, 0)); for (const q of ps) { q.mesh.position.sub(c).applyQuaternion(D).add(c); q.mesh.quaternion.premultiply(D); touch(q); }      /* turned in the air, about its middle */
    let up = gbox(ps).min.y - top - 2; if (up < 0) moveGroup(ps, 0, -up, 0); for (let n = 0; n < 60 && hits(ps); n++) moveGroup(ps, 0, 2, 0);
    if (from === 'none') { const w = anc(); moveGroup(ps, at.x - w.x, at.y - w.y, at.z - w.z); if (gbox(ps).min.y < -0.001) fail('It would go into the bench top there: its lowest point would be ' + r2(-gbox(ps).min.y) + ' cm below it.');
      if (!unstick(ps)) { const ids = hitIds(ps); fail('There is no room for it there: it would be inside part' + (ids.length > 1 ? 's ' : ' ') + ids.join(', ') + '. Give an approach, and it will come to rest against what is in the way.'); } }
    else {
      const u = V3(...FROM[from]), w0 = anc(), drop = at.y - w0.y + gbox(ps).min.y; if (drop < -0.001) fail('It would go into the bench top there: its lowest point would be ' + r2(-drop) + ' cm below it.');
      const size = gbox(ps).getSize(V3(0, 0, 0)), clear = from === 'above' ? 0 : Math.abs(u.dot(size)) + 1, start = at.clone().addScaledVector(u, clear);      /* where it is let down to before it is brought in from the side: clear of where it is going by its own size */
      moveGroup(ps, start.x - w0.x, 0, start.z - w0.z);
      const w1 = anc(), down = start.y - w1.y; if (sweep(ps, 0, down, 0) < 0.999 && from !== 'above') fail('It could not be let down beside its place, ' + clear.toFixed(1) + ' cm to the ' + from + ' of it: ' + stoppedBy(ps) + ' is in the way. Bring it in from another side.');
      if (from !== 'above') { const w2 = anc(); sweep(ps, at.x - w2.x, at.y - w2.y, at.z - w2.z); }
    }
  } catch (e) { if (!(e instanceof No)) back(); throw e; }
  const w = anc(), miss = w.distanceTo(at), words = saidSince(said);
  let out = (miss < 0.005 ? 'Placed: its anchor is at ' : 'It stopped ' + r2(miss) + ' cm short of its place, against ' + stoppedBy(ps) + '; its anchor is at ') + json(w.toArray().map(v => Math.round(v * 1000) / 1000)).replace(/\n ?/g, ' ') + ' (asked ' + json(at.toArray()).replace(/\n ?/g, ' ') + ').';
  if (a.let_go) { const y0 = gbox(ps).min.y; key('x'); await frames(3); const fell = y0 - gbox(ps).min.y; out += '\nLet go: ' + (fell > 0.005 ? 'it came down ' + r2(fell) + ' cm and rests there.' : 'it rests where it is.'); }
  else out += '\nIt is held in the air there until let go (kerf_nudge_part with let_go, or glue it to what it touches).';
  return out + (words ? '\nThe game said: ' + words : '') + '\n' + json(ps.map(partInfo));
}
async function copy(a) {
  await readyToWork(); if (SB.cut) no('The saw is still in a cut. Saw it through first.'); const p = partOf(a.part), ps = grip(p, a.whole_piece), m = { none: null, left_right: 0, front_back: 2 }[a.mirror || 'none'], said = AG.said.length;
  if (m === undefined) no('mirror has to be none, left_right or front_back.'); const was = new Set(SB.pieces.map(q => q.id));
  if (m === 0) key('n', true); else if (m == null) key('n'); else copyParts(p, m);      /* N, Shift+N; a glass square to z has no key of its own */
  await frames(3); await sleep(80); await frames(1); const made = SB.pieces.filter(q => !was.has(q.id)); if (!made.length) no(saidSince(said) || 'Nothing was made.');
  return (saidSince(said) || 'Made again.') + ' Part' + (made.length > 1 ? 's ' : ' ') + made.map(q => q.id).join(', ') + (made.length > 1 ? ' are' : ' is') + ' the ' + (m == null ? 'copy' : 'mirror image') + ' of ' + ps.map(q => q.id).join(', ') + ', set down beside ' + (ps.length > 1 ? 'them' : 'it') + '.\n' + json(made.map(partInfo));
}
KMCP.register([
  { name: 'kerf_place_part',
    description: 'Sets a part (or with whole_piece, the joined piece it is in) at an exact place and at any angle, in one call. at_cm: where its anchor goes on the bench (x right, y up, z front). anchor: the point of the part that goes there, in its own frame from its middle (along_cm along its length, across_cm across its width, up_cm through its thickness, each signed: + toward the way length_dir, width_dir and thickness_dir point), or { hole: n } for the mouth of its nth hole, or { now_cm: { x, y, z } }: the point of it that is at that place on the bench now, as a hand takes it by that point (easiest: read it off the part\'s box while it lies flat; a saw or fret cut re-measures a part, and its middle moves); default its middle. The angle: give two of length_dir, width_dir and thickness_dir as [x, y, z] vectors (thickness_dir is where its top face looks), or one for the least turn that brings it that way; none keeps it as it is. kerf_read_bench gives every part\'s pose in the same terms. As a hand does it: lifted clear of everything, turned in the air, carried over, and brought in to its place from the approach side (default above: let straight down onto it; front, back, left, right: let down beside it and slid in; none: straight there, refused if it would be inside anything). It stops against anything in the way, and the reply says how far short and against what. It is then held in the air until let go (let_go true), so it can be glued or nailed to what it rests against.',
    inputSchema: { type: 'object', properties: { part: PARTP, at_cm: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' } }, required: ['x', 'y', 'z'] }, anchor: { type: 'object', properties: { now_cm: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' } }, description: 'The point of the part that is at this place on the bench now (read it off its box as it lies).' }, along_cm: { type: 'number' }, across_cm: { type: 'number' }, up_cm: { type: 'number' }, hole: { type: 'integer' } } },
      length_dir: VEC, width_dir: VEC, thickness_dir: VEC, approach: { type: 'string', enum: ['above', 'front', 'back', 'left', 'right', 'none'] }, let_go: { type: 'boolean' }, whole_piece: { type: 'boolean', description: 'Place the whole joined piece; the anchor and the directions are those of this part in it.' } }, required: ['part', 'at_cm'] },
    run: place },
  { name: 'kerf_copy_part',
    description: 'Makes another part just like a finished one (or with whole_piece, the whole joined piece), as N does: the same timber, cuts, holes, nails, paint and carving, set down beside it. mirror "left_right" makes its mirror image as in a glass square to the bench\'s x (Shift+N; the head of a bargeboard at the other end, carved on the same face), "front_back" as in a glass square to z. Returns the new parts; place them with kerf_place_part.',
    inputSchema: { type: 'object', properties: { part: PARTP, mirror: { type: 'string', enum: ['none', 'left_right', 'front_back'] }, whole_piece: { type: 'boolean' } }, required: ['part'] },
    run: copy }]);
}
