// Measure Twice · Finished examples.
'use strict';
/* ---------- examples: finished work to look at, take apart and learn from. Every shape in them is a cut one of the tools makes: a chisel's recess, a fret saw's outline, a drilled hole */
const rc = (ax, a0, a1, u0, v0, u1, v1) => ({ ax, a0, a1, pts: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] });
const qB = (x, y) => { const X = V3(x[0], x[1], x[2]).normalize(), Y = V3(y[0], y[1], y[2]).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, V3(0, 0, 0).crossVectors(X, Y))); };
function exPart(o) {                                         // one part of an example: stock, where it stands, which way it lies, and the cuts made in it
  const p = newPiece({ st: o.r ? STOCKBY[o.r] : mkStock(o.w, o.t), sp: o.sp || 'pine', L: o.L, cuts: o.cuts || [], fin: o.fin || 'tung', rough: 0.1 });
  p.mesh.position.set(o.at[0], o.at[1], o.at[2]); if (o.x) p.mesh.quaternion.copy(qB(o.x, o.y)); p.float = !!o.float; touch(p); for (const h of o.holes || []) addHole(p, h); if (o.holes) regeo(p); return tighten(p);
}
function exCarve(p, ax, sg, w, draw) {                       // V-cut lines on a face, given as points in the room
  const L = artLayer(p, ax, sg); if (!L || !L.mesh.visible) return; const ex = V3(1, 0, 0).applyEuler(L.mesh.rotation), ey = V3(0, 1, 0).applyEuler(L.mesh.rotation), t = { id: '_ex', sizes: [w], s0: 0 };
  const to = q => { const l = p.mesh.worldToLocal(V3(q[0], q[1], q[2])); return { x: (l.dot(ex) / L.du + 0.5) * L.cv.width, y: (0.5 - l.dot(ey) / L.dv) * L.cv.height }; };
  draw(pts => groove(L, t, { pts: pts.map(to), head: true }, p.sp));
}
const exOg = (ua, ub, va, vb, keep, grow) => { const g = grow || 0, s = layShape('ogive', ua - (keep ? 0 : 0), ub + g, va - g, vb + g, [1, 0]), c = { ax: 1, a0: -2, a1: 2, pts: s.pts, arcs: s.arcs }; if (keep) c.keep = 1; return c; };
function exJoints() {                                        // four joints, each a hand's width from going together
  const A = [];
  A.push(exPart({ r: 'sq4', L: 30, sp: 'oak', at: [-60, 2, 0], cuts: [rc(1, -1, 3, -0.6, -2, 0.6, 2)], holes: [{ ax: 2, sg: 1, p: [0, 0.5, 2], d: 1, depth: 4, through: true }] }));
  const tn = [rc(1, 0.6, 3, -3, -13, 3, -9), rc(1, -3, -0.6, -3, -13, 3, -9)];
  A.push(exPart({ r: 'sq4', L: 24, at: [-60, 20, 0], x: [0, 1, 0], y: [0, 0, 1], cuts: tn, float: true, holes: [{ ax: 1, sg: 1, p: [-10.5, 2, 0], d: 1, depth: 4, through: true }] }));
  A.push(exPart({ r: 'd10', L: 5, sp: 'walnut', at: [-60, 2.5, 7], x: [0, 0, 1], y: [0, 1, 0], float: true }));
  A.push(exPart({ r: 'b6', L: 30, sp: 'oak', at: [-25, 0.9, 0], cuts: [rc(1, 0, 2, -4, -3, 4, 3)] }));
  A.push(exPart({ r: 'b6', L: 30, sp: 'walnut', at: [-25, 8, 0], x: [0, 0, 1], y: [0, 1, 0], cuts: [rc(1, -2, 0, -4, -3, 4, 3)], float: true }));
  const f = 3.5 / 6; A.push(exPart({ r: 'sq4', L: 30, sp: 'oak', at: [10, 2, 0], cuts: [{ ax: 1, a0: 0, a1: 3, pts: [[-1, -1.5 - f], [2.5, -1.5], [2.5, 1.5], [-1, 1.5 + f]] }] }));
  const hw = x => 1.5 + (2 - (x + 9)) / 6, side = s => ({ ax: 1, a0: -3, a1: 3, pts: ccw([[s * hw(-7), -7], [s * 3, -7], [s * 3, -10.5], [s * hw(-10.5), -10.5]]) });
  A.push(exPart({ r: 'sq4', L: 20, at: [10, 9, 9], x: [0, 0, 1], y: [0, 1, 0], cuts: [rc(1, -3, 0, -3, -11, 3, -7), side(1), side(-1)], float: true }));
  const win = layShape('ogive', -6, 7, -4, 4, [1, 0]);
  A.push(exPart({ r: 'b20', L: 26, at: [45, 0.9, -6], cuts: [{ ax: 1, a0: -2, a1: 2, pts: win.pts, arcs: win.arcs }] }));
  A.push(exPart({ r: 'b20', L: 26, at: [45, 0.9, 16], cuts: [{ ax: 1, a0: -2, a1: 2, pts: inset(win.pts, 0.1), arcs: win.arcs, keep: 1 }] }));
  return A.filter(Boolean);
}
function exHouse() {                                         // a small timber-framed house: lapped sills, tenoned posts, pierced walls, a shingled roof and dragon-headed bargeboards
  const A = [], add = o => { const p = exPart(o); if (p) A.push(p); return p; }, px = 18.5, pz = 13.5, PI = Math.PI, apex = 26 + 20 * Math.tan(PI / 3);
  for (const s of [1, -1]) {
    add({ w: 3, t: 3, L: 46, sp: 'oak', at: [0, 1.5, s * pz], cuts: [rc(1, 0, 3, -3, px - 1.5, 3, px + 1.5), rc(1, 0, 3, -3, -px - 1.5, 3, -px + 1.5), rc(1, 1.1, 3, -0.45, -17, 0.45, 17)] });
    add({ w: 3, t: 3, L: 36, sp: 'oak', at: [s * px, 1.5, 0], x: [0, 0, 1], y: [0, 1, 0], cuts: [rc(1, -3, 0, -3, pz - 1.5, 3, pz + 1.5), rc(1, -3, 0, -3, -pz - 1.5, 3, -pz + 1.5), rc(1, 0.3, 3, -0.5, pz - 1, 0.5, pz + 1), rc(1, 0.3, 3, -0.5, -pz - 1, 0.5, -pz + 1), rc(1, 1.1, 3, -0.45, -12, 0.45, 12)],
      holes: [1, -1].map(k => ({ ax: 2, sg: 1, p: [k * pz, 0.9, 1.5], d: 0.6, depth: 3, through: true })) });
    add({ w: 3, t: 3, L: 36, sp: 'oak', at: [s * px, 24.5, 0], x: [0, 0, 1], y: [0, 1, 0], cuts: [rc(1, 0, 3, -3, pz - 1.5, 3, pz + 1.5), rc(1, 0, 3, -3, -pz - 1.5, 3, -pz + 1.5), rc(1, -3, -0.3, -0.5, pz - 1, 0.5, pz + 1), rc(1, -3, -0.3, -0.5, -pz - 1, 0.5, -pz + 1), rc(1, -3, -1.1, -0.45, -12, 0.45, 12)],
      holes: [1, -1].map(k => ({ ax: 2, sg: 1, p: [k * pz, -0.9, 1.5], d: 0.6, depth: 3, through: true })) });
    add({ w: 3, t: 3, L: 40, sp: 'oak', at: [0, 24.5, s * pz], cuts: [rc(1, -3, 0, -3, px - 1.5, 3, px + 1.5), rc(1, -3, 0, -3, -px - 1.5, 3, -px + 1.5), rc(1, -3, -1.1, -0.45, -17, 0.45, 17)] });
  }
  for (const sx of [1, -1]) for (const sz of [1, -1]) {       // posts, a tenon at each end, and the pegs that pin them
    const ten = []; for (const e of [1, -1]) { const xa = e > 0 ? 10 : -12.5, xb = e > 0 ? 12.5 : -10; ten.push(rc(1, 0.5, 3, -3, xa, 3, xb), rc(1, -3, -0.5, -3, xa, 3, xb), rc(2, 1, 3, xa, -3, xb, 3), rc(2, -3, -1, xa, -3, xb, 3)); }
    add({ w: 3, t: 3, L: 22.4, sp: 'oak', at: [sx * px, 13, sz * pz], x: [0, 1, 0], y: [1, 0, 0], cuts: ten, holes: [1, -1].map(k => ({ ax: 1, sg: 1, p: [k * 10.6, 1.5, 0], d: 0.6, depth: 3, through: true })) });
    for (const y of [2.4, 23.6]) add({ r: 'd6', L: 3.4, sp: 'walnut', at: [sx * px, y, sz * pz] });
  }
  const wins = { f: [-10.5, 10.5], b: [-9, 0, 9], s: [-5.5, 5.5] }, lat = (W, H) => { const c = [exOg(-H / 2, H / 2, -W / 2, W / 2, true)], p = 1.25, a = 0.48;       // lattice: an arch-shaped slip of thin wood, pierced with diamonds
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) for (const o of [0, 0.5]) { const u = (i + o) * p, v = (j + o) * p; if (Math.abs(u) > H / 2 + a || Math.abs(v) > W / 2 + a) continue; c.push({ ax: 1, a0: -1, a1: 1, pts: [[u + a, v], [u, v + a], [u - a, v], [u, v - a]] }); } return c; };
  const wall = (L, at, x, y, list, door, out) => {             // a wall panel standing in the grooves of sill and plate, its openings sawn out, each with a lattice in it and a carved surround outside
    const cuts = list.map(v => exOg(-4, 5, v - 2.75, v + 2.75)); if (door) cuts.push(exOg(-11, 5, -4.5, 4.5)); add({ w: 20.8, t: 0.9, L, at, x, y, cuts });
    for (const v of list.concat(door ? [0] : [])) { const d = door && v === 0, H = d ? 15 : 9, W = d ? 9 : 5.5, cy = d ? 10.5 : 13.5, c = [at[0] + x[0] * v, cy, at[2] + x[2] * v];
      if (!d) add({ w: H, t: 0.3, L: W, sp: 'walnut', at: c, x, y, cuts: lat(W, H) });
      add({ w: H + 1.8, t: 0.4, L: W + 2, sp: 'oak', at: [c[0] + out[0] * 0.65, cy + 0.45 - (d ? 0.45 : 0), c[2] + out[2] * 0.65], x, y, cuts: [exOg(-H / 2 - 0.45 - (d ? 0.45 : 0), H / 2 + 0.45 + (d ? 0.45 : 0), -W / 2 - 0.9, W / 2 + 0.9, true), exOg(-H / 2 - 2, H / 2 - 0.45 + (d ? 0.45 : 0), -W / 2, W / 2)] }); }
  };
  wall(34, [0, 13, pz], [1, 0, 0], [0, 0, -1], wins.f, true, [0, 0, 1]); wall(34, [0, 13, -pz], [1, 0, 0], [0, 0, -1], wins.b, false, [0, 0, -1]);
  wall(24, [px, 13, 0], [0, 0, 1], [1, 0, 0], wins.s, false, [1, 0, 0]); wall(24, [-px, 13, 0], [0, 0, 1], [1, 0, 0], wins.s, false, [-1, 0, 0]);
  const door = add({ w: 15, t: 0.9, L: 9, sp: 'oak', at: [0, 10.5, pz - 0.15], x: [1, 0, 0], y: [0, 0, -1], cuts: [Object.assign(exOg(-7.5, 7.5, -4.5, 4.5, true), { pts: inset(exOg(-7.5, 7.5, -4.5, 4.5).pts, 0.08) })] });
  for (const s of [1, -1]) {                                  // gables, with a pair of small windows
    add({ w: 35, t: 0.9, L: 40, at: [0, 43.5, s * pz], x: [1, 0, 0], y: [0, 0, -1], cuts: [{ ax: 1, a0: -2, a1: 2, pts: ccw([[-17.5, -20], [-17.5, 20], [apex - 43.5, 0]]), keep: 1 }, exOg(-9.5, -3, -3.9, -0.6), exOg(-9.5, -3, 0.6, 3.9)] });
    for (const v of [-2.25, 2.25]) add({ w: 6.5, t: 0.3, L: 3.3, sp: 'walnut', at: [v, 37.25, s * pz], x: [1, 0, 0], y: [0, 0, -1], cuts: lat(3.3, 6.5) });
    for (const y of [32, 43]) add({ w: 1.4, t: 0.4, L: 2 * (20 - (y + 0.7 - 26) / Math.tan(PI / 3)) - 3, sp: 'oak', at: [0, y, s * (pz + 0.65)], x: [1, 0, 0], y: [0, 0, -1] });
    for (const v of [-4.6, 0, 4.6]) add({ w: 1.2, t: 0.4, L: 9.6, sp: 'oak', at: [v, 37.5, s * (pz + 0.65)], x: [0, 1, 0], y: [0, 0, 1] });
  }
  const strip = (sx, au, bu, al, bl, t, w, sp, teeth, half) => {    // a board lying on the roof, its upper edge at au down the slope and bu above the deck, its lower edge at al, bl
    const d = [sx * 0.5, -Math.sin(PI / 3), 0], n = [sx * Math.sin(PI / 3), 0.5, 0], wl = Math.hypot(al - au, bl - bu), wa = (al - au) / wl, wb = (bl - bu) / wl, ac = (au + al) / 2 - wb * t / 2, bc = (bu + bl) / 2 + wa * t / 2 + 0.9, low = sx > 0 ? -1 : 1, cuts = [];
    if (teeth) for (let x = -21 + (half ? 1 : 0); x <= 21; x += 2) cuts.push({ ax: 1, a0: -1, a1: 1, pts: ccw([[low * (w / 2 + 0.3), x - 1.15], [low * (w / 2 + 0.3), x + 1.15], [low * (w / 2 - 1.3), x]]) });
    add({ w, t, L: 41, sp, at: [d[0] * ac + n[0] * bc, apex + d[1] * ac + n[1] * bc, 0], x: [0, 0, 1], y: [-wb * d[0] + wa * n[0], -wb * d[1] + wa * n[1], 0], cuts });
  };
  for (const sx of [1, -1]) {
    const d = [sx * 0.5, -Math.sin(PI / 3), 0], n = [sx * Math.sin(PI / 3), 0.5, 0];
    for (const z of [-15, -5, 5, 15]) add({ w: 10, t: 0.9, L: 46, at: [d[0] * 23 + n[0] * 0.45, apex + d[1] * 23 + n[1] * 0.45, z], x: d, y: n });      // roof boards, then thirteen rows of pointed shingles, then the capping
    for (let k = 0; k < 13; k++) { const al = 46.4 - k * 3.4; strip(sx, al - 4.18, 0, al, 0.42, 0.35, 4.2, 'walnut', true, k % 2); }
    strip(sx, 0.35, 0.5, 4.2, 0.95, 0.4, 3.9, 'oak', false);
  }
  add({ w: 4.6, t: 0.9, L: 42, sp: 'oak', at: [0, apex + 0.3 + 2.3, 0], x: [0, 0, 1], y: [1, 0, 0] });
  const head = [], R = 6, bend = 50 * PI / 180, E = [5 + R * Math.sin(bend), -R + R * Math.cos(bend)], hf = [Math.cos(bend), -Math.sin(bend)], hu = [Math.sin(bend), Math.cos(bend)], xc = -17, zc = -3.4, barge = [];      // the neck bends out from the board, so that the head looks away from the house
  for (let i = 0; i <= 6; i++) { const a = bend * i / 6; head.push([5 + (R - 2.25) * Math.sin(a), -R + (R - 2.25) * Math.cos(a)]); }
  for (const q of [[2, -2.6], [4.5, -2.3], [7.3, -1.7], [7.8, -1], [5.2, -0.6], [4, 0.1], [5.6, 0.6], [8.4, 0.5], [9.3, 1.4], [8.6, 2.2], [6.4, 2.1], [5.2, 3.1], [3.9, 3.2], [0.8, 5], [2.2, 2.9], [0.6, 2.35]]) head.push([E[0] + hf[0] * q[0] + hu[0] * q[1], E[1] + hf[1] * q[0] + hu[1] * q[1]]);
  for (let i = 6; i >= 0; i--) { const a = bend * i / 6; head.push([5 + (R + 2.25) * Math.sin(a), -R + (R + 2.25) * Math.cos(a)]); }
  const eye = [E[0] + hf[0] * 4.7 + hu[0] * 1.85, E[1] + hf[1] * 4.7 + hu[1] * 1.85];
  for (const s of [1, -1]) for (const sx of [1, -1]) {         // bargeboards: they cross at the ridge in a lap, and each ends in a dragon's head sawn from the board
    const X = [-sx * 0.5, Math.sin(PI / 3), 0], n = [sx * Math.sin(PI / 3), 0.5, 0], Xo = [sx * 0.5, Math.sin(PI / 3), 0], no = [-sx * Math.sin(PI / 3), 0.5, 0], O = [-0.15 * n[0], apex - 0.15 * n[1]], Oo = [-0.15 * no[0], apex - 0.15 * no[1]];
    const loc = (a, b) => { const P = [Oo[0] + Xo[0] * a + no[0] * b - O[0], Oo[1] + Xo[1] * a + no[1] * b - O[1]]; return [P[0] * n[0] + P[1] * n[1] - zc, P[0] * X[0] + P[1] * X[1] - xc]; };
    const out = [[-50, -2.25]].concat(head, [[-50, 2.25], [-52, 0]]).map(q => [q[1] - zc, q[0] - xc]);
    const p = add({ w: 12.6, t: 0.9, L: 70, sp: 'oak', at: [O[0] + X[0] * xc + n[0] * zc, O[1] + X[1] * xc + n[1] * zc, s * 20.45], x: X, y: [0, 0, s * sx], cuts: [{ ax: 1, a0: -2, a1: 2, pts: ccw(out), keep: 1 }, { ax: 1, a0: 0, a1: 2, pts: ccw([loc(-12, -2.25), loc(12, -2.25), loc(12, 2.25), loc(-12, 2.25)]) }],
      holes: [{ ax: 1, sg: 1, p: [eye[0] - xc, 0.45, eye[1] - zc], d: 0.7, depth: 0.9, through: true }] });
    if (p && s > 0) barge.push([p, sx, O, X, n]);
  }
  add({ w: 8, t: 1.5, L: 16, sp: 'oak', at: [0, 0.75, 19] }); add({ w: 4, t: 1.5, L: 12, sp: 'oak', at: [0, 2.25, 17] });
  for (const [p, sx, O, X, n] of barge) exCarve(p, 1, sx, 0.13, line => { for (const ph of [0, PI]) { const pts = []; for (let x = -46; x <= 3; x += 0.25) { const z = 1.25 * Math.sin(x * PI / 2.4 + ph); pts.push([O[0] + X[0] * x + n[0] * z, O[1] + X[1] * x + n[1] * z, 21]); } line(pts); }
    line([[-46, 1.9], [3, 1.9]].map(q => [O[0] + X[0] * q[0] + n[0] * q[1], O[1] + X[1] * q[0] + n[1] * q[1], 21])); line([[-46, -1.9], [3, -1.9]].map(q => [O[0] + X[0] * q[0] + n[0] * q[1], O[1] + X[1] * q[0] + n[1] * q[1], 21])); });
  const beam = A.find(p => Math.abs(p.mesh.position.y - 24.5) < 0.01 && Math.abs(p.mesh.position.z - pz) < 0.01 && p.L > 39);
  if (beam) exCarve(beam, 2, 1, 0.11, line => { for (let x = -15.5; x <= 15.5; x += 2.2) line([[x - 1.1, 24.5, 15], [x, 25.6, 15], [x + 1.1, 24.5, 15], [x, 23.4, 15], [x - 1.1, 24.5, 15]]); line([[-17, 25.8, 15], [17, 25.8, 15]]); line([[-17, 23.2, 15], [17, 23.2, 15]]); });
  if (door) { exCarve(door, 1, -1, 0.09, line => { for (const x of [-1.5, 1.5]) line([[x, 3.2, 14], [x, 16.4, 14]]); });
    for (const y of [5, 8.5, 12]) for (const x of [-3.3, -0.75, 0.75, 3.3]) addNail(door, { p: door.mesh.worldToLocal(V3(x, y, pz + 0.3)).toArray(), n: [0, -1, 0], len: 0.8, t: 1, sunk: 0.8 }); }
  return A.filter(p => p && !p.gone);
}
const EXAMPLES = [{ id: 'x-joints', name: 'Four joints', sub: 'Example · a pegged tenon, a cross lap, a dovetail lap and a sawn arch, ready to go together', make: exJoints, say: 'Four joints, each a hand\'s width from going together. Pick up the Hand, select a hanging part and press X to drop it into its joint, then J to drive it home. Slide the peg into its hole.' },
  { id: 'x-house', name: 'Dragon house', sub: 'Example · a timber frame with lapped sills, tenoned posts, lattice windows and a shingled roof', make: exHouse, one: true, say: 'Every part of this house is cut with the tools in the chest. It holds together by its joints: take the Mallet and knock a part loose to see how it is made.' }];
async function openExample(id) {
  const ex = EXAMPLES.find(e => e.id === id); if (!ex) return; openWorkshop(null); el.fade.textContent = 'Setting out the timber…'; el.fade.classList.add('on'); await new Promise(r => setTimeout(r, 60));
  try { if (SB.pieces.length) { try { await keep('k' + Date.now(), 'Bench before the example', { kept: 1 }); } catch (e) {} while (SB.pieces.length) removePiece(SB.pieces[0]); }
    const made = ex.make(); if (ex.one && made.length) { const g = made[0].id; for (const p of made) p.grp = g; } settleAll(); SB.sel = null; sbRefresh(); setTool('hand'); fitAll(); step(ex.name, ex.say, el.keys.textContent); } finally { el.fade.classList.remove('on'); }
}
