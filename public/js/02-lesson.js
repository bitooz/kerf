// Kerf · The stool lesson, step by step.
'use strict';
/* ------------------------------------------------------------ game state */
const S = { mode: 'start', sp: null, work: null, target: null, mark: null, fine: null, legs: [], seat: null, marks: [null, null, null, null], holes: [null, null, null, null],
  res: { seat: null, sand: 0, wobble: 0, tilt: 0 }, spd: 0, sandSpd: 0, down: false, time: 0 };
let cut = null, drill = null, lines = null, stool = null;
const clipPlane = new THREE.Plane(V3(0, 1, 0), 0);
const graphite = new THREE.MeshBasicMaterial({ color: 0x2f2f33 }), ghost = new THREE.MeshBasicMaterial({ color: 0x2f6f9f, transparent: true, opacity: 0.75 }),
  kerfGhost = new THREE.MeshBasicMaterial({ color: 0xc2452d, transparent: true, opacity: 0.6 }), kerfMat = new THREE.MeshBasicMaterial({ color: 0x1b120b, clippingPlanes: [clipPlane] });

function lineFor(w, width, mat, solid) {
  const g = new THREE.Group();
  if (w.kind === 'box') {
    if (solid) part(g, new THREE.BoxGeometry(width, PLAN.seatT + 0.03, PLAN.seatW + 0.03), mat, 0, PLAN.seatT / 2, 0);
    else { part(g, new THREE.BoxGeometry(width, 0.014, PLAN.seatW), mat, 0, PLAN.seatT + 0.009, 0); part(g, new THREE.BoxGeometry(width, PLAN.seatT, 0.014), mat, 0, PLAN.seatT / 2, PLAN.seatW / 2 + 0.009); }
    g.position.y = MAT;
  } else { const c = part(g, new THREE.CylinderGeometry(PLAN.legR + 0.016, PLAN.legR + 0.016, width, 32, 1, !solid), mat, 0, 0, 0); c.rotation.z = Math.PI / 2; g.position.y = MAT + PLAN.legR; }
  g.visible = false; scene.add(g); return g;
}
function setWork(kind, len, off, skL, mesh) {
  const box = kind === 'box';
  S.work = { kind, len, off, skL, mesh, half: box ? PLAN.seatW / 2 : PLAN.legR, thick: box ? PLAN.seatT : PLAN.legR * 2, top: MAT + (box ? PLAN.seatT : PLAN.legR * 2), baseY: box ? MAT : MAT + PLAN.legR };
  rule.position.z = S.work.half + 2.3;
  if (lines) for (const k in lines) scene.remove(lines[k]);
  lines = { mark: lineFor(S.work, 0.07, graphite), ghost: lineFor(S.work, 0.07, ghost), kerfGhost: lineFor(S.work, KERF, kerfGhost), kerf: lineFor(S.work, KERF, kerfMat, true) };
}

/* ------------------------------------------------------------ pointer and keys */
const mouse = { cx: 0, cy: 0, ndc: new THREE.Vector2(), lx: 0, ly: 0, lt: 0, fx: 0, fy: 0 }, ray = new THREE.Raycaster(), plane = new THREE.Plane(V3(0, 1, 0), 0), hp = V3(0, 0, 0);
let orbit = null;
function setMouse(e) { mouse.seen = true; mouse.cx = e.clientX; mouse.cy = e.clientY; mouse.ndc.set(e.clientX / window.innerWidth * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1); mouse.shift = e.shiftKey; }
function pointOnY(y) { plane.constant = -y; ray.setFromCamera(mouse.ndc, camera); return ray.ray.intersectPlane(plane, hp); }
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  canvas.focus(); setMouse(e); try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  mouse.lx = e.clientX; mouse.ly = e.clientY; mouse.lt = performance.now();
  if (e.button === 2 || e.button === 1) { orbit = SB.on && e.shiftKey ? 'pan' : SB.on && e.button === 1 && e.ctrlKey ? 'zoom' : true; if (SB.on) viewPivot(true); return; }
  if (e.button === 0) { if (SB.on && viewGrab(e)) return; S.down = true; onDown(); }
});
canvas.addEventListener('pointermove', e => {
  if (S.down && e.pointerType === 'mouse' && !(e.buttons & 1)) release();      // the button came up where we did not hear it (a trackpad's drag can end so): a stroke does not go on following the pointer
  setMouse(e); const dx = e.clientX - mouse.lx, dy = e.clientY - mouse.ly, now = performance.now(), dtm = Math.max(4, now - mouse.lt);
  mouse.lx = e.clientX; mouse.ly = e.clientY; mouse.lt = now;
  if (VW.pend) { if (Math.hypot(e.clientX - VW.pend.x, e.clientY - VW.pend.y) < 5) return; orbit = VW.pend.shift ? 'pan' : true; if (VW.pend.at) VW.piv.copy(VW.pend.at); else viewPivot(false); VW.pend = null; }      // a drag that began on empty space turns the view
  if (orbit === 'pan') { camPan(dx, dy); cam.fast = 0.4; return; }
  if (orbit === 'zoom') { sbWheel(dy * 4); return; }
  if (orbit && SB.on) { orbitBy(-dx * 0.006, -dy * 0.005); return; }
  if (orbit) { cam.uaz = clamp(cam.uaz - dx * 0.006, -1.3, 1.3); cam.upol = clamp(cam.upol - dy * 0.005, -0.8, 0.8); return; }
  // a reading set with the arrow keys holds until the pointer has gone six pixels from where it was: a hand settling on the button does not lose it, and a slow drift does
  if ((S.fine != null || SB.fine != null) && Math.hypot(e.clientX - mouse.fx, e.clientY - mouse.fy) > 6) S.fine = SB.fine = null;
  if (S.fine == null && SB.fine == null) { mouse.fx = e.clientX; mouse.fy = e.clientY; }
  onMove(dx, dy, dtm);
});
const release = () => { orbit = null; if (VW.pend) { const pd = VW.pend; VW.pend = null; if (!pd.part) { S.down = true; onDown(); } else if (!pd.part.gone) { SB.sel = pd.part; SB.hold = 0; } }      /* a click, not a drag: on empty space the tool gets it after all, on a joined piece it selects the one part */
  if (S.down) { S.down = false; onUp(); } };
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
canvas.addEventListener('wheel', e => {
  e.preventDefault(); if (SB.on) return viewWheel(e); const old = cam.zoom; cam.zoom = clamp(cam.zoom * Math.exp(e.deltaY * 0.0012), 0.22, 1.5);
  if (cam.zoom < old && S.hover) { cam.pan.x = lerp(cam.pan.x, S.hover.x - cam.t.x, 0.35); cam.pan.z = lerp(cam.pan.z, S.hover.z - cam.t.z, 0.35); }
  if (cam.zoom >= 1) cam.pan.multiplyScalar(0.6);
}, { passive: false });
window.addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') { if (e.key === 'Escape' || e.key === 'Enter') e.target.blur(); return; }
  if ((e.metaKey || e.ctrlKey) && !e.altKey && (e.code === 'KeyZ' || e.code === 'KeyY' || /^[zy]$/i.test(e.key))) {             // undo and redo, by the key itself, so that they work in any alphabet
    if (SB.on && $('chest').hidden && $('timber').hidden && $('save').hidden && $('gallery').hidden && $('report').hidden) { e.preventDefault(); if (e.shiftKey || e.code === 'KeyY' || /^y$/i.test(e.key)) redo(); else undo(); } return; }
  const k = (/^Key[A-Z]$/.test(e.code || '') && !/^[a-z]$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey ? e.code.slice(3) : e.key).toLowerCase();   /* a letter key means its letter whatever alphabet the keyboard is set to */
  if ([' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(k)) e.preventDefault();
  if (SB.on) { if (!$('chest').hidden || !$('timber').hidden) { if (k === 'tab' || k === 'escape' || k === '0') { $('chest').hidden = $('timber').hidden = true; e.preventDefault(); } else if (!$('chest').hidden) chestKey(k); return; } if (!$('save').hidden) { if (k === 'escape') { $('save').hidden = true; e.preventDefault(); } return; } if (!$('gallery').hidden || !$('report').hidden) return; SB.held[k] = true; if (sbKey(k, e)) { e.preventDefault(); return; } }
  if (SB.on && (k === 'q' || k === 'e')) { viewPivot(false); orbitBy(k === 'q' ? 0.2 : -0.2, 0); } else { if (k === 'q') cam.uaz = clamp(cam.uaz + 0.2, -1.3, 1.3); if (k === 'e') cam.uaz = clamp(cam.uaz - 0.2, -1.3, 1.3); }
  if ((k === ' ' || k === 'enter') && !e.repeat && nextFn && !el.next.hidden && document.activeElement !== el.next) nextFn();
  if ((k === 'arrowleft' || k === 'arrowright') && (S.mode === 'mark' || S.mode === 'place') && S.hx != null) S.fine = clamp((S.fine == null ? S.hx : S.fine) + (k === 'arrowleft' ? -0.05 : 0.05), X0 + S.target.lo, X0 + S.target.hi);
  if (k === 'escape' && S.mode === 'place') toMark();
});

/* ------------------------------------------------------------ step 1 to 3: mark and saw */
const snap = x => Math.round(x * 20) / 20;
function hoverWork() {
  const w = S.work, p = pointOnY(w.top); S.hover = p ? p.clone() : null;
  if (!p || Math.abs(p.z) > w.half + 9 || p.x < X0 - 5 || p.x > X0 + S.target.hi + 10) return null;
  return S.fine != null ? S.fine : snap(clamp(p.x, X0 + S.target.lo, X0 + S.target.hi));
}
function bringStock(kind, len) { const m = makePiece(kind, len, 0, 0, 0); m.position.set(X0 + 260, kind === 'box' ? MAT : MAT + PLAN.legR, 0); scene.add(m); setWork(kind, len, 0, 0, m); moveTo(m, V3(X0, m.position.y, 0), 0.9, () => thunk(), 0, 0.2); }
function toMark() {
  S.mode = 'mark'; setNext(S.mark != null ? 'Pick up the saw' : null, toPlace); toolHome('saw'); lines.kerfGhost.visible = false; meter(null);
  const t = S.target, n = t.name === 'seat' ? 'the seat' : 'leg ' + (S.legs.length + 1) + ' of 4';
  step((t.name === 'seat' ? '1 · Mark ' : '2 · Mark ') + n, 'It should be ' + cmS(t.plan) + ' cm long, measured from the stop on the left. Hover over the timber, read the length, and click to draw a pencil line. You can redraw it as often as you like.',
    'Scroll: zoom · ← →: nudge 0.5 mm · Right-drag or Q/E: look around');
  curRow(t.name === 'seat' ? 'seat' : 'leg' + S.legs.length);
}
function toPlace() {
  S.mode = 'place'; setNext(null); toolHome('pencil'); lines.ghost.visible = false;
  step(el.step.textContent.replace('Mark', 'Cut'), 'The blade removes 2 mm of wood. Put it on the waste side of your line, to the right, so the kerf does not eat into the part you keep. Click to start the cut. It cannot be undone.',
    'Scroll: zoom · ← →: nudge 0.5 mm · Esc: back to the pencil');
}
function startCut(x) {
  S.mode = 'cut'; cut = { x, depth: 0, ang: 0, dir: Math.random() < 0.5 ? -1 : 1, bad: 0, dist: 0, z: 0 };
  lines.kerfGhost.visible = false; lines.kerf.position.x = x; lines.kerf.visible = true; clipPlane.constant = -S.work.top; tip(null);
  step(el.step.textContent, 'Hold the mouse button and drag up and down in long, steady strokes. Let the saw do the work. If you rush, the blade binds and wanders off square.', 'Hold and drag up and down');
}
function finishCut() {
  const w = S.work, keep = cut.x - KERF / 2 - X0, rest = w.len - keep - KERF, ang = cut.ang, deg = Math.abs(ang) * 57.3;
  scene.remove(w.mesh); lines.kerf.visible = false; lines.mark.visible = false; meter(null); S.mark = null; toolHome('saw'); S.spd = 0; clack();
  const a = makePiece(w.kind, keep, w.off, w.skL, ang); a.position.copy(w.mesh.position); scene.add(a);
  const b = makePiece(w.kind, rest, w.off + keep + KERF, ang, 0); b.position.set(cut.x + KERF / 2, w.baseY, 0); scene.add(b);
  const errMm = Math.abs(keep - S.target.plan) * 10, cls = grade(errMm, 0.5, 2);
  dust(cut.x, w.top - w.thick, 0, 26, w.half * 2, 14, MAT);
  if (S.target.name === 'seat') {
    S.res.seat = { len: keep, deg }; S.seatMesh = a; row('seat', cmS(keep) + ' cm', cls);
    moveTo(a, V3(-106, 0, 0), 0.9, thunk, 9, 0.35); moveTo(b, V3(125, -89.9, 62), 1.0, null, 12, 0.5);
    S.mode = 'wait'; after(1.5, () => { S.target = { name: 'leg', plan: PLAN.leg, lo: 30, hi: 50 }; bringStock('round', 205); toMark(); });
  } else {
    const i = S.legs.length; S.legs.push({ mesh: a, len: keep, deg }); row('leg' + i, cmS(keep) + ' cm', cls);
    moveTo(a, V3(40, PLAN.legR, -24.5 - i * 4.3), 0.8, clack, 8, 0.3);
    if (S.legs.length < 4) { setWork(w.kind, rest, w.off + keep + KERF, ang, b); S.mode = 'wait'; moveTo(b, V3(X0, w.baseY, 0), 0.7, () => { thunk(); toMark(); }, 0, 0.45); }
    else { moveTo(b, V3(140, -88, 70), 1.0, null, 10, 0.5); S.mode = 'wait'; after(1.4, toSand); }
  }
  toast(errMm <= 0.5 ? 'On the line: ' + cmS(keep) + ' cm.' : cmS(keep) + ' cm. ' + (keep > S.target.plan ? 'A little long.' : 'A little short.'));
}

/* ------------------------------------------------------------ step 4: sand */
let ovCtx = null, ovTex = null; const GRID = 22, sanded = new Uint8Array(GRID * GRID);
function toSand() {
  const len = S.res.seat.len, g = new THREE.Group(); g.position.set(-106 + len / 2, PLAN.seatT / 2, 0); scene.add(g); g.add(S.seatMesh); S.seatMesh.position.set(-len / 2, -PLAN.seatT / 2, 0);
  S.seat = { g, len, cx: X0 + 35, cz: 1 }; S.work = null; for (const k in lines) lines[k].visible = false; rule.visible = false;
  ovTex = canvasTex(512, 512, (c, W, H) => {
    ovCtx = c; const r = mulberry32(21); c.fillStyle = 'rgba(96,84,70,0.16)'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 46; i++) { c.fillStyle = 'rgba(70,60,50,' + (0.05 + r() * 0.08) + ')'; c.fillRect(0, r() * H, W, 1 + r() * 3); }                       // planer marks
    c.strokeStyle = 'rgba(52,52,58,0.62)'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath();                                                           // the scribble
    for (let x = 14; x <= W - 14; x += 3) { const y = H / 2 + Math.sin(x * 0.085) * (H * 0.4) + Math.sin(x * 0.31) * 9; x === 14 ? c.moveTo(x, y) : c.lineTo(x, y); }
    c.stroke();
  });
  const ov = new THREE.Mesh(new THREE.PlaneGeometry(len, PLAN.seatW), new THREE.MeshBasicMaterial({ map: ovTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  ov.rotation.x = -Math.PI / 2; ov.position.y = PLAN.seatT / 2 + 0.012; g.add(ov);
  moveTo(g, V3(S.seat.cx, MAT + PLAN.seatT / 2, S.seat.cz), 0.9, () => { thunk(); S.mode = 'sand'; }, 10);
  camTo(S.seat.cx - 8, 2, 2, 82, 0.5, 0); curRow('sand');
  step('3 · Sand the seat', 'A pencil scribble across the face shows where you have sanded. Hold the mouse button and rub the block over the wood until the pencil is gone.', 'Hold and rub · Scroll: zoom');
}
function sandAt(p, px) {
  const s = S.seat, u = (p.x - s.cx) / s.len + 0.5, v = (p.z - s.cz) / PLAN.seatW + 0.5; if (u < 0 || u > 1 || v < 0 || v > 1) return;
  const R = 62; ovCtx.globalCompositeOperation = 'destination-out';
  const gr = ovCtx.createRadialGradient(u * 512, v * 512, 0, u * 512, v * 512, R); gr.addColorStop(0, 'rgba(0,0,0,' + clamp(px * 0.012, 0.05, 0.5) + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  ovCtx.fillStyle = gr; ovCtx.fillRect(u * 512 - R, v * 512 - R, R * 2, R * 2); ovCtx.globalCompositeOperation = 'source-over'; ovTex.needsUpdate = true;
  const gi = clamp(u * GRID | 0, 0, GRID - 1), gj = clamp(v * GRID | 0, 0, GRID - 1);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const i = gi + a, j = gj + b; if (i < 0 || j < 0 || i >= GRID || j >= GRID) continue; const n = j * GRID + i; if (sanded[n] < 250) sanded[n] = Math.min(250, sanded[n] + px * (a || b ? 0.5 : 1)); }
  let done = 0; for (let n = 0; n < sanded.length; n++) if (sanded[n] >= 75) done++;
  S.res.sand = done / sanded.length; row('sand', Math.round(S.res.sand * 100) + '%', S.res.sand > 0.95 ? 'ok' : S.res.sand > 0.7 ? 'near' : 'off');
  if (S.res.sand > 0.45 && !nextFn) setNext('Turn the seat over', toHoles);
  if (Math.random() < 0.5) dust(p.x, MAT + PLAN.seatT + 0.2, p.z, 1, 3, 5, MAT + PLAN.seatT);
}

/* ------------------------------------------------------------ step 5 and 6: mark and drill the sockets */
const crossMat = graphite, holeTex = canvasTex(128, 128, (g, W) => { const gr = g.createRadialGradient(W * 0.42, W * 0.42, 4, W / 2, W / 2, W / 2); gr.addColorStop(0, '#0d0906'); gr.addColorStop(0.8, '#231710'); gr.addColorStop(1, '#4a3320'); g.fillStyle = gr; g.beginPath(); g.arc(W / 2, W / 2, W / 2, 0, 6.283); g.fill(); });
let guideX, guideZ, ring;
function toHoles() {
  S.mode = 'wait'; setNext(null); toolHome('block'); aSet('sandG', 'gain', 0); const g = S.seat.g, y0 = g.position.y;
  tween(1.0, k => { g.rotation.x = Math.PI * k; g.position.y = y0 + Math.sin(k * Math.PI) * 18; }, () => { thunk(); S.mode = 'holes'; });
  guideX = add(new THREE.BoxGeometry(1, 0.012, 0.06), ghost, 0, 0, 0, false); guideZ = add(new THREE.BoxGeometry(0.06, 0.012, 1), ghost, 0, 0, 0, false); guideX.visible = guideZ.visible = false;
  ring = add(new THREE.RingGeometry(PLAN.legR - 0.08, PLAN.legR + 0.05, 40), kerfGhost, 0, 0, 0, false); ring.rotation.x = -Math.PI / 2; ring.visible = false;
  curRow('sock');
  step('4 · Mark four sockets', 'The seat is face down. Each leg sits ' + cm2(PLAN.inset) + ' cm in from both edges. Click once near each corner to pencil a cross. Click again in a corner to move its cross.', 'Scroll: zoom · Right-drag or Q/E: look around');
}
function seatHover() {
  const s = S.seat, top = MAT + PLAN.seatT, p = pointOnY(top); S.hover = p ? p.clone() : null; if (!p) return null;
  const dx = p.x - s.cx, dz = p.z - s.cz, hx = s.len / 2, hz = PLAN.seatW / 2; if (Math.abs(dx) > hx + 3 || Math.abs(dz) > hz + 3) return null;
  const x = s.cx + clamp(dx, -hx + 2.4, hx - 2.4), z = s.cz + clamp(dz, -hz + 2.4, hz - 2.4);
  return { x, z, q: (x > s.cx ? 1 : 0) + (z > s.cz ? 2 : 0), ex: hx - Math.abs(x - s.cx), ez: hz - Math.abs(z - s.cz), sx: x > s.cx ? 1 : -1, sz: z > s.cz ? 1 : -1 };
}
function placeCross(h) {
  if (S.marks[h.q]) scene.remove(S.marks[h.q].g);
  const g = new THREE.Group(); part(g, new THREE.BoxGeometry(1.5, 0.012, 0.07), crossMat, 0, 0, 0); part(g, new THREE.BoxGeometry(0.07, 0.012, 1.5), crossMat, 0, 0, 0);
  g.position.set(h.x, MAT + PLAN.seatT + 0.01, h.z); scene.add(g); S.marks[h.q] = { g, x: h.x, z: h.z }; scratch();
  if (S.marks.every(Boolean)) setNext('Pick up the drill', toDrill);
}
function toDrill() {
  S.mode = 'drill'; setNext(null); toolHome('pencil'); guideX.visible = guideZ.visible = false; camTo(S.seat.cx - 6, 2, 3, 100, 0.62, 0);
  step('5 · Drill the sockets', 'Aim the bit at each cross, then hold the mouse button to drill. Stop at ' + mm(PLAN.socket) + ' mm. The seat is only ' + mm(PLAN.seatT) + ' mm thick, and a bit that goes through ruins the face.', 'Hold: drill · Release: stop · Hold again on the same hole to go deeper');
}
function drillDown() {
  const h = seatHover(); if (!h) return; const old = S.holes[h.q];
  if (old && Math.hypot(old.x - h.x, old.z - h.z) > 0.7) { toast('There is already a socket in this corner. Put the bit back in it to go deeper.'); return; }
  if (old && old.through) return;
  if (!old) { const m = add(new THREE.CircleGeometry(PLAN.legR, 40), new THREE.MeshBasicMaterial({ map: holeTex, transparent: true, polygonOffset: true, polygonOffsetFactor: -3 }), h.x, MAT + PLAN.seatT + 0.012, h.z, false); m.rotation.x = -Math.PI / 2; m.visible = false; S.holes[h.q] = { x: h.x, z: h.z, depth: 0, through: false, mesh: m, q: h.q, ex: h.ex, ez: h.ez }; }
  drill = S.holes[h.q];
}
function drillUp() { if (!drill) return; drill = null; sockRow(); if (S.holes.every(h => h && h.depth >= 0.3)) setNext('Glue in the legs', toGlue); }
function sockRow() { const ds = S.holes.filter(Boolean); if (!ds.length) return; const worst = Math.max(...ds.map(h => h.through ? 99 : Math.abs(h.depth - PLAN.socket) * 10)); row('sock', ds.map(h => h.through ? 'thru' : Math.round(h.depth * 10)).join(' '), grade(worst, 1, 3)); }

/* ------------------------------------------------------------ step 7: glue up, then stand it on its feet */
function toGlue() {
  S.mode = 'glue'; setNext(null); toolHome('drill'); ring.visible = false; meter(null); camTo(S.seat.cx - 4, 16, 0, 138, 0.98, 0.3);
  for (const m of S.marks) if (m) S.seat.g.attach(m.g); for (const h of S.holes) S.seat.g.attach(h.mesh);
  step('6 · Glue in the legs', 'Click a socket to glue a leg into it. Each leg goes in as deep as its socket, so uneven sockets make uneven legs.', 'Click each socket');
}
function glueLeg(h) {
  const i = S.holes.filter(x => x.leg != null).length, leg = S.legs[i], m = leg.mesh; h.leg = i; S.mode = 'wait';
  const top = MAT + PLAN.seatT, from = m.position.clone(), above = V3(h.x, top + 7, h.z), seatY = top - h.depth;
  tween(0.75, k => { m.position.lerpVectors(from, above, k); m.position.y += Math.sin(k * Math.PI) * 14; m.rotation.z = Math.PI / 2 * k; }, () => {
    tween(0.22, k => { m.position.y = lerp(above.y, seatY + 0.7, k); }, () => {
      thunk(); tween(0.12, k => { m.position.y = lerp(seatY + 0.7, seatY + 0.25, k); }, () => {
        thunk(); m.position.y = seatY; h.mesh.visible = false;
        const t = add(new THREE.TorusGeometry(PLAN.legR + 0.06, 0.11, 6, 28), std(0xf0e4c0, 0.5), h.x, top + 0.04, h.z, false); t.rotation.x = Math.PI / 2; h.ring = t;
        S.mode = 'glue'; if (S.holes.every(x => x.leg != null)) setNext('Leave it overnight', toFinish);
      }, 0.16);
    });
  });
}
const UP = V3(0, 1, 0);
function toFinish() {
  S.mode = 'wait'; setNext(null);
  fadeThrough('The next morning', () => {
    stool = new THREE.Group(); stool.position.copy(S.seat.g.position); scene.add(stool); stool.attach(S.seat.g);
    for (const h of S.holes) { stool.attach(S.legs[h.leg].mesh); stool.attach(h.ring); if (h.through) { const m = new THREE.Mesh(new THREE.RingGeometry(PLAN.legR - 0.05, PLAN.legR + 0.32, 9), new THREE.MeshBasicMaterial({ color: 0x1b120b, polygonOffset: true, polygonOffsetFactor: -3 })); m.rotation.x = Math.PI / 2; m.position.set(h.x, MAT - 0.012, h.z); scene.add(m); stool.attach(m); } }
    mat.visible = stop.visible = false;
    const eff = S.holes.map(h => S.legs[h.leg].len - h.depth), mx = Math.max(...eff);
    stool.rotation.x = Math.PI; stool.position.set(0, PLAN.seatT / 2 + mx, 4); stool.updateMatrixWorld(true);
    const P0 = stool.position.clone(), Q0 = stool.quaternion.clone();
    const feet = S.holes.map(h => { const l = S.legs[h.leg]; return l.mesh.localToWorld(V3(l.len, 0, 0)); }).sort((a, b) => Math.atan2(a.z - P0.z, a.x - P0.x) - Math.atan2(b.z - P0.z, b.x - P0.x));
    const g = (feet[0].y + feet[2].y) - (feet[1].y + feet[3].y), [d0, d1, o0, o1] = g > 0 ? [1, 3, 0, 2] : [0, 2, 1, 3];
    const pose = (a, b, c) => { const n = V3(0, 0, 0).subVectors(feet[b], feet[a]).cross(V3(0, 0, 0).subVectors(feet[c], feet[a])).normalize(); if (n.y < 0) n.negate();
      const q = new THREE.Quaternion().setFromUnitVectors(n, UP); return { q: q.clone().multiply(Q0), p: feet[a].clone().setY(0).add(P0.clone().sub(feet[a]).applyQuaternion(q)), tilt: Math.acos(clamp(n.y, -1, 1)) * 57.3 }; };
    S.poseA = pose(d0, d1, o0); S.poseB = pose(d0, d1, o1); S.res.wobble = Math.abs(g); S.res.tilt = Math.min(S.poseA.tilt, S.poseB.tilt);
    stool.quaternion.copy(S.poseA.q); stool.position.copy(S.poseA.p);
    camTo(0, 19, 2, 172, 1.1, 0.55); S.mode = 'finish'; curRow('wob');
    step('7 · Choose a finish', 'The glue has set and the stool is on its feet. Pick a finish. Any pencil you did not sand away will stay under it for good.', 'Right-drag or Q/E: look around · Scroll: zoom');
    el.choices.hidden = false;
  });
}
const FIN = { oil: ['Rub in oil', 0xe8c58c, 0.42], stain: ['Dark stain', 0x94633f, 0.5], raw: ['Leave it bare', 0xffffff, 0.8] };
for (const key in FIN) { const b = document.createElement('button'); b.className = 'choice'; b.type = 'button'; b.textContent = FIN[key][0]; b.addEventListener('click', () => applyFinish(key)); el.choices.appendChild(b); }
function applyFinish(key) {
  if (S.mode !== 'finish') return; S.mode = 'wait'; el.choices.hidden = true; S.res.finish = FIN[key][0]; const to = C(FIN[key][1]), from = M.long.color.clone(), r0 = M.long.roughness;
  if (key !== 'raw') aSet('sandG', 'gain', 0.05);
  tween(key === 'raw' ? 0.2 : 1.8, k => { M.long.color.copy(from).lerp(to, k); M.end.color.copy(from).lerp(to, k).multiplyScalar(1 - 0.12 * k); M.long.roughness = lerp(r0, FIN[key][2], k); }, () => {
    aSet('sandG', 'gain', 0); step('8 · The test', 'Press down on each corner in turn. A stool with legs of equal length does not move.', ''); S.mode = 'test'; S.testT = 0;
    const w = S.res.wobble * 10; row('wob', w.toFixed(1), grade(w, 0.4, 1.5)); after(w > 0.3 ? 5.2 : 2.2, showReport);
  });
}
function showReport() {
  const r = S.res, legs = S.legs.map(l => l.len), legErr = legs.map(l => Math.abs(l - PLAN.leg) * 10), holes = S.holes, thru = holes.filter(h => h.through).length;
  const depthErr = holes.map(h => h.through ? 12 : Math.abs(h.depth - PLAN.socket) * 10), posErr = holes.map(h => Math.hypot(h.ex - PLAN.inset, h.ez - PLAN.inset) * 10);
  const avg = a => a.reduce((s, v) => s + v, 0) / a.length, sq = avg([r.seat.deg, ...S.legs.map(l => l.deg)]), wob = r.wobble * 10, seatErr = Math.abs(r.seat.len - PLAN.seat) * 10;
  const pts = (e, full) => clamp(1 - e / full, 0, 1);
  const score = Math.round(25 * avg(legErr.map(e => pts(e, 5))) + 8 * pts(seatErr, 5) + 17 * avg(depthErr.map(e => pts(e, 6))) + 10 * avg(posErr.map(e => pts(e, 12))) + 10 * pts(sq, 3) + 10 * r.sand + 20 * pts(wob, 4));
  const title = score >= 93 ? 'Master' : score >= 78 ? 'Journeyman' : score >= 58 ? 'Apprentice' : 'Firewood';
  $('rsub').textContent = S.sp.name + ' stool · ' + r.finish.toLowerCase() + ' · ' + score + ' of 100'; $('rgrade').textContent = title === 'Firewood' ? 'Firewood' : title + "'s work";
  const worst = [[thru ? 99 : 0, 'The bit went through the seat. A depth mark on the drill, a strip of tape, stops that.'], [wob * 4, 'It rocks. The legs or the sockets are uneven, and the stool adds those errors together.'],
    [Math.max(...legErr) * 2, 'The legs are off the plan. Watch which side of the pencil line the 2 mm kerf lands on.'], [avg(depthErr) * 3, 'The sockets are uneven. Ease off the trigger early and creep up on 20 mm.'],
    [(1 - r.sand) * 14, 'Pencil is still on the seat, sealed under the finish. Sand until every mark is gone.'], [sq * 4, 'The cuts are out of square. Slower, longer strokes keep the blade straight.'], [avg(posErr), 'The sockets wandered from their crosses. Zoom in before you drill.']].sort((a, b) => b[0] - a[0])[0];
  $('rnote').textContent = worst[0] < 2.5 ? 'Nothing to fault. Flat, square and solid. This is what measuring twice gets you.' : worst[1];
  const rows = [['Seat length', '30 cm', cmS(r.seat.len) + ' cm', grade(seatErr, 0.5, 2)], ['Legs', '44 cm', legs.map(cmS).join(' / ') + ' cm', grade(Math.max(...legErr), 0.5, 2)],
    ['Socket depth', '20 mm', holes.map(h => h.through ? 'through' : Math.round(h.depth * 10)).join(' / '), grade(Math.max(...depthErr), 1, 3)], ['Socket position', 'on the cross', 'off by ' + avg(posErr).toFixed(1) + ' mm', grade(avg(posErr), 2, 5)],
    ['Cuts out of square', '0.0°', sq.toFixed(1) + '°', grade(sq, 0.4, 1.2)], ['Seat sanded', '100%', Math.round(r.sand * 100) + '%', r.sand > 0.95 ? 'ok' : r.sand > 0.7 ? 'near' : 'off'],
    ['Wobble at the foot', '0.0 mm', wob.toFixed(1) + ' mm', grade(wob, 0.4, 1.5)], ['Seat out of level', '0.0°', r.tilt.toFixed(1) + '°', grade(r.tilt, 0.3, 1)]];
  const tb = $('rrows'); tb.textContent = ''; for (const [a, b, c, cls] of rows) { const tr = document.createElement('tr'); for (const [t, k] of [[a], [b], [c, cls]]) { const td = document.createElement('td'); td.textContent = t; if (k) td.className = k; tr.appendChild(td); } tb.appendChild(tr); }
  $('report').hidden = false; S.score = score;
}
$('look').addEventListener('click', () => { $('report').hidden = true; setNext('Show the report', () => { $('report').hidden = false; }); });
$('again').addEventListener('click', () => { if (SB.on) { $('report').hidden = true; canvas.focus(); } else goShop(); });

/* ------------------------------------------------------------ input handlers by step */
function onDown() {
  if (SB.on) return sbDown();
  if (S.mode === 'mark') { const x = hoverWork(); if (x == null) return; S.mark = x; lines.mark.position.x = x; lines.mark.visible = true; scratch(); setNext('Pick up the saw', toPlace); }
  else if (S.mode === 'place') { const x = hoverWork(); if (x != null) startCut(x); }
  else if (S.mode === 'holes') { const h = seatHover(); if (h) placeCross(h); }
  else if (S.mode === 'drill') drillDown();
  else if (S.mode === 'glue') { const p = pointOnY(MAT + PLAN.seatT); if (!p) return; const h = S.holes.find(x => x.leg == null && Math.hypot(x.x - p.x, x.z - p.z) < PLAN.legR + 1.2); if (h) glueLeg(h); }
}
function onUp() { if (SB.on) return sbUp(); if (S.mode === 'drill') drillUp(); }
const FAST = 1900;
function onMove(dx, dy, dtm) {
  if (SB.on) return sbMove(dx, dy, dtm);
  if (S.mode === 'cut' && S.down && cut) {
    const z = clamp(cut.z + dy * 0.11, -15, 15), moved = Math.abs(z - cut.z) / 0.11; cut.z = z; if (moved < 0.5) return;
    const inst = Math.abs(dy) / dtm * 1000; S.spd = lerp(S.spd, inst, 0.3); S.sawDir = dy > 0 ? 1 : -1;
    let rate = 0.00135 / S.sp.hard;
    if (S.spd > FAST) { rate *= 0.3; cut.bad += moved; cut.ang = clamp(cut.ang + cut.dir * (S.spd / FAST - 1) * moved * 1.5e-5, -0.07, 0.07); if (toastT <= 0) toast('Too fast. The blade is binding and wandering.'); }
    cut.dist += moved; cut.depth += moved * rate; clipPlane.constant = -(S.work.top - cut.depth);
    if (Math.random() < 0.6) dust(cut.x, S.work.top - cut.depth + 0.2, cut.z * 0.3 + S.work.half * (Math.random() < 0.5 ? 1 : -1), 1, 1, 10, MAT);
    if (cut.depth >= S.work.thick) finishCut();
  } else if (S.mode === 'sand' && S.down) {
    const p = pointOnY(MAT + PLAN.seatT); if (!p) return; const px = Math.hypot(dx, dy); S.sandSpd = lerp(S.sandSpd, px / dtm * 1000, 0.3); sandAt(p, px);
  }
}

/* ------------------------------------------------------------ per-frame */
function update(dt) {
  S.time += dt; const w = S.work; let tipText = null; S.hx = null;
  if (S.mode === 'start') cam.uaz = Math.sin(S.time * 0.12) * 0.35;
  if (SB.on) tipText = sbUpdate(dt); else aimFrame(false);
  if (S.mode === 'mark' || S.mode === 'place') {
    const x = hoverWork(); S.hx = x; const marking = S.mode === 'mark';
    lines.ghost.visible = marking && x != null; lines.kerfGhost.visible = !marking && x != null;
    if (x != null) {
      if (marking) { lines.ghost.position.x = x; toolTo('pencil', x, w.top + 0.02, w.half * 0.2, 0, 0.4, 0, 22); tipText = 'Click to draw the line ' + cmS(x - X0) + ' cm from the stop.'; }
      else { lines.kerfGhost.position.x = x; toolTo('saw', x, w.top + 1.2, 0, -0.05, 0, 0, 22); tipText = 'The blade will cut from ' + cmS(x - KERF / 2 - X0) + ' to ' + cmS(x + KERF / 2 - X0) + ' cm from the stop. Click to set the saw here.'; }
    } else if (marking) toolHome('pencil'); else toolTo('saw', X0 + S.target.plan, w.top + 5, 0, -0.05, 0, 0, 8);
  }
  if (S.mode === 'cut' && cut) {
    toolTo('saw', cut.x, w.top - cut.depth, cut.z, -0.05, cut.ang, 0, 60);
    meter('Stroke speed', S.spd > FAST ? 'too fast' : S.spd > 250 ? 'steady' : '', S.spd / (FAST * 1.5), 0.12, 1 / 1.5, S.spd > FAST);
    aSet('sawBP', 'frequency', S.sawDir > 0 ? 2100 : 1450, 0.02); aSet('sawG', 'gain', clamp(S.spd / 1700, 0, 1) * 0.4 * (S.down ? 1 : 0));
  } else if (!SB.on) aSet('sawG', 'gain', 0);
  S.spd *= Math.exp(-dt * 7);
  if (S.mode === 'sand') {
    const p = pointOnY(MAT + PLAN.seatT); S.hover = p ? p.clone() : null;
    if (p && Math.abs(p.x - S.seat.cx) < S.seat.len / 2 + 6 && Math.abs(p.z - S.seat.cz) < PLAN.seatW / 2 + 6) toolTo('block', p.x, MAT + PLAN.seatT + (S.down ? 0 : 1.6), p.z, 0, 0, 0, 30); else toolHome('block');
    aSet('sandG', 'gain', S.down ? clamp(S.sandSpd / 1400, 0, 1) * 0.28 : 0); S.sandSpd *= Math.exp(-dt * 8);
  }
  if (S.mode === 'holes') {
    const h = seatHover(); guideX.visible = guideZ.visible = !!h;
    if (h) { const y = MAT + PLAN.seatT + 0.012; guideX.scale.x = h.ex; guideX.position.set(h.x + h.sx * h.ex / 2, y, h.z); guideZ.scale.z = h.ez; guideZ.position.set(h.x, y, h.z + h.sz * h.ez / 2);
      toolTo('pencil', h.x, y, h.z, 0, 0.4, 0, 22); tipText = 'Click to mark the hole ' + cm2(h.ex) + ' cm from the side and ' + cm2(h.ez) + ' cm from the ' + (h.sz > 0 ? 'front' : 'back') + '.'; } else toolHome('pencil');
  }
  if (S.mode === 'drill') {
    const top = MAT + PLAN.seatT, bit = tools.drill.userData.bit;
    if (drill) {
      if (!drill.through) { drill.depth += dt * 1.15 / S.sp.hard; drill.mesh.visible = true;
        if (drill.depth >= PLAN.seatT) { drill.depth = PLAN.seatT; drill.through = true; hit(90, 0.8, 0.2, 500); toast('The bit broke through the face of the seat.'); }
        if (Math.random() < 0.7) dust(drill.x + (Math.random() - 0.5) * 3, top + 0.3, drill.z, 1, 3.5, 22, top); }
      toolTo('drill', drill.x, top - drill.depth, drill.z, 0, 0, 0, 40); bit.rotation.y += dt * 45; ring.visible = false;
      const d = drill.depth * 10; meter('Depth', d.toFixed(0) + ' mm', d / 36, 18 / 36, 22 / 36, d > 24);
      aSet('drO', 'frequency', drill.through ? 150 : 88 + Math.random() * 6); aSet('drG', 'gain', 0.16); aSet('drNG', 'gain', drill.through ? 0.02 : 0.14);
    } else {
      const h = seatHover(); ring.visible = !!h; aSet('drG', 'gain', 0); aSet('drNG', 'gain', 0);
      if (h) { ring.position.set(h.x, top + 0.014, h.z); toolTo('drill', h.x, top + 1.4, h.z, 0, 0, 0, 24); } else toolHome('drill');
      meter('Depth', 'stop at 20', 0, 18 / 36, 22 / 36, false);
    }
  }
  if (S.mode === 'test' && stool) {
    S.testT += dt; const rock = S.res.wobble > 0.03, s = rock ? clamp(0.5 + Math.sin(S.testT * 3.1) * 0.85, 0, 1) : 0, k = ease(s);
    stool.quaternion.copy(S.poseA.q).slerp(S.poseB.q, k); stool.position.lerpVectors(S.poseA.p, S.poseB.p, k);
    if (rock && ((s === 0) !== S.t0 || (s === 1) !== S.t1)) { if (s === 0 || s === 1) hit(210, 0.3, 0.05, 900); S.t0 = s === 0; S.t1 = s === 1; }
  }
  tip(tipText);
  for (const n in tools) { const g = tools[n], u = g.userData, k = 1 - Math.exp(-u.rate * dt); g.position.x = lerp(g.position.x, u.t[0], k); g.position.y = lerp(g.position.y, u.t[1], k); g.position.z = lerp(g.position.z, u.t[2], k);
    if (u.q) g.quaternion.slerp(u.q, k); else if (SB.on) g.quaternion.slerp(QT.setFromEuler(EU.set(u.t[3], u.t[4], u.t[5])), k);
    else { g.rotation.x = lerp(g.rotation.x, u.t[3], k); g.rotation.y = lerp(g.rotation.y, u.t[4], k); g.rotation.z = lerp(g.rotation.z, u.t[5], k); } }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) el.toast.classList.remove('on'); }
}
let last = performance.now();
function frame(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; updateTweens(dt); update(dt); updateDust(dt); updateCam(dt); renderer.render(scene, camera); requestAnimationFrame(frame); }
