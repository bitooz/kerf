// Kerf · Toolbar, tool chest, timber rack, gallery.
'use strict';
/* ---------- workshop interface */
function renderOpts() {
  const o = $('opts'), t = tool(); o.textContent = '';
  const stepper = text => { const a = mk('button', 'mini', '−'), b = mk('button', 'mini', '+'); a.type = b.type = 'button'; a.setAttribute('aria-label', 'Less'); b.setAttribute('aria-label', 'More'); a.onclick = () => { a.blur(); stepOpt(-1); }; b.onclick = () => { b.blur(); stepOpt(1); }; o.append(a, mk('span', 'val', text), b); };
  if (t.kind === 'saw') { const b = mk('button', 'mini wide', SB.line ? (SB.line === 'along' ? 'Along the grain (C)' : 'Across the grain (C)') : 'Your line, or the way you look (C)'); b.type = 'button'; if (SB.line) b.style.borderColor = 'var(--brass)'; b.onclick = () => { b.blur(); toggleRip(); }; o.appendChild(b); if (SB.line !== 'along') stepper('Angle ' + SAW_ANGLES[SB.ang] + '°'); }      // which line a saw takes on a part lying down: the one you look along, or (C) the other, for the next cut (sawAlong)
  else if (t.kind === 'mark' && !t.along) { const b = mk('button', 'mini wide', SB.mflip ? 'The other way (C)' : 'The line you look along (C)'), q = mk('button', 'mini wide', 'Square to the other side (⇧C)'); b.type = q.type = 'button'; if (SB.mflip) b.style.borderColor = 'var(--brass)'; b.onclick = () => { b.blur(); SB.mflip = !SB.mflip; SB.fine = null; renderOpts(); }; q.onclick = () => { q.blur(); SB.sqFlip = !SB.sqFlip; }; o.append(b, q); stepper('Angle ' + SAW_ANGLES[SB.mang] + '°'); }      // and the angle a line across a board's face is drawn at: a sliding bevel's      // which way the pencil's line runs: the way you look, or (C) the other (08c-marks.js)
  else if (t.kind === 'tslot') { const c = tslotCutter(t); stepper('Cutter Ø' + dim(c.R * 2) + ' × ' + mm2(c.H) + ' mm'); }
  else if (t.kind === 'drill') stepper('Bit Ø' + dim(t.bits[bitI(t)]) + ' mm');
  else if (t.kind === 'chisel') { const btn = (label, on, f) => { const b = mk('button', 'mini wide', label); b.type = 'button'; if (on) b.style.borderColor = 'var(--brass)'; b.onclick = () => { b.blur(); f(); renderOpts(); }; o.appendChild(b); };
    btn(SB.dove ? 'Dovetail (C)' : 'Square (C)', SB.dove, () => { SB.dove = !SB.dove; }); if (!SB.dove) { btn('◁', false, () => { SB.lean = clamp(SB.lean - 1, 0, SAW_ANGLES.length - 1); }); o.appendChild(mk('span', 'val', 'Lean ' + SAW_ANGLES[SB.lean] + '°')); btn('▷', false, () => { SB.lean = clamp(SB.lean + 1, 0, SAW_ANGLES.length - 1); }); } stepper(SB.thru ? 'Right through' : 'Stop at ' + dim(SB.stop) + ' mm');
    const th = SB.sel && !SB.sel.gone ? SB.sel.hy * 2 : 1.8; btn('⅓', false, () => { SB.thru = false; SB.stop = Math.max(0.1, Math.round(th / 3 * 20) / 20); }); btn('½', false, () => { SB.thru = false; SB.stop = Math.max(0.1, Math.round(th / 2 * 20) / 20); }); btn('Through', SB.thru, () => { SB.thru = !SB.thru; }); }
  else if (t.kind === 'fret') { FSHAPES.forEach((s, i) => { const b = mk('button', 'mini wide', s[1]); b.type = 'button'; if (i === SB.fshape) b.style.borderColor = 'var(--brass)'; b.onclick = () => { b.blur(); if (!SB.fret) SB.fshape = i; renderOpts(); }; o.appendChild(b); });
    const b = mk('button', 'mini wide', SB.offcut ? 'Keep what falls out' : 'Scrap what falls out'); b.type = 'button'; b.onclick = () => { b.blur(); SB.offcut = !SB.offcut; renderOpts(); }; o.appendChild(b); }
  else if (t.kind === 'nail') stepper('Length ' + dim(t.lens[lenI(t)]) + ' mm');
  else if (t.kind === 'dist') tapeOpts(o);
  else if (t.gauge) stepper('Gauge ' + dim(SB.gauge) + ' mm');
  else if (t.sizes) {
    if (t.kind === 'letters') { const inp = mk('input', 'words'); inp.type = 'text'; inp.maxLength = 60; inp.value = SB.text; inp.setAttribute('aria-label', 'Words to cut in'); inp.oninput = () => { SB.text = inp.value; }; o.appendChild(inp); }
    stepper((t.kind === 'letters' ? 'Height ' : t.kind === 'rasp' ? 'Takes ' : 'Width ') + dim(t.sizes[sizeI(t)]) + ' mm');
    if (t.kind === 'paint') { for (const c of ARTCOLS) { const b = mk('button', 'sw' + (c === SB.col ? ' on' : '')); b.type = 'button'; b.setAttribute('aria-label', 'Colour ' + c); b.style.background = c; b.onclick = () => { SB.col = c; renderOpts(); }; o.appendChild(b); }
      const pick = mk('input', 'mix'); pick.type = 'color'; pick.value = SB.col; pick.title = 'Mix your own colour'; pick.setAttribute('aria-label', 'Mix your own colour'); pick.oninput = () => { SB.col = pick.value; for (const b of o.querySelectorAll('.sw')) b.classList.remove('on'); }; o.appendChild(pick); }
  }
  else if (t.kind === 'brush') { const fb = mk('button', 'mini wide', SB.face ? 'One face (C)' : 'Whole part (C)'); fb.type = 'button'; fb.onclick = () => { SB.face = !SB.face; renderOpts(); }; o.appendChild(fb); for (const k in FINS) { const b = mk('button', 'sw' + (k === SB.fin ? ' on' : '')); b.type = 'button'; b.title = FINS[k][0]; b.setAttribute('aria-label', FINS[k][0]); b.style.background = k === 'bare' ? '#e6c990' : '#' + FINS[k][1].toString(16).padStart(6, '0'); b.onclick = () => { SB.fin = k; renderOpts(); }; o.appendChild(b); } }
  const key = (label, title, k, wide) => { const b = mk('button', wide ? 'mini wide' : 'mini', label); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.onclick = () => { b.blur(); sbKey(k, {}); renderOpts(); }; o.appendChild(b); };
  if (t.id === 'hand') {                                    // the piece picked out: turned and laid down from here as well as from the keys
    const p = SB.sel; if (p && !p.gone) { if (groupOf(p).length > 1 && SB.hold !== p.grp) { const b = mk('button', 'mini wide', 'Pick up the whole piece'); b.type = 'button'; b.onclick = () => { b.blur(); SB.hold = p.grp; renderOpts(); }; o.appendChild(b); key('Knock this part loose (U)', 'Free this one part from the piece it is joined to, so that it can be drawn out or lifted away', 'u', true); }
      else { const lay = (label, title, side, sign) => { const b = mk('button', 'mini wide', label); b.type = 'button'; b.title = title + ', a quarter turn. With Shift held: 15°'; b.onclick = e => { b.blur();      // over to the left or the right, toward or away: as it is seen from where the player is looking
            layTurn(p, side, sign, e.shiftKey ? Math.PI / 12 : Math.PI / 2); }; o.appendChild(b); };
        o.appendChild(mk('span', 'val', 'Lay it')); lay('← left', 'Lay it over to the left', 1, 1); lay('right →', 'Lay it over to the right', 1, -1); lay('↓ toward you', 'Lay it down toward you', 0, 1); lay('↑ away', 'Lay it down away from you', 0, -1);
        key('Spin (R)', 'Turn it a quarter turn where it stands. Shift and R: 15°', 'r', true); key('Drop (X)', 'Let it down onto whatever is under it', 'x', true); } } }
  else if (t.kind !== 'dist' && t.kind !== 'caliper') {      // the tool in the hand, held the player's own way
    const g = SB.grip[t.id]; o.appendChild(mk('span', 'val', 'Hold')); key('↶', 'Turn the tool in your hand (the comma key)', ','); key('↷', 'Turn it the other way (the full stop key)', '.');
    if (!FLAT[t.kind]) { key('⇡', 'Tip it away from you (Shift and full stop)', '>'); key('⇣', 'Tip it toward you (Shift and comma)', '<'); }
    if (g && (g[0] || g[1])) { const b = mk('button', 'mini wide', 'As it comes'); b.type = 'button'; b.title = 'Hold it the usual way again'; b.onclick = () => { b.blur(); delete SB.grip[t.id]; renderOpts(); }; o.appendChild(b); } }
  o.hidden = !o.childElementCount;
}
function layTurn(p, side, sign, ang) {                       // over to the left or the right (side 1), toward or away (side 0): as the piece is seen from where the player is looking
  const f = Math.abs(Math.sin(cam.caz)) > Math.abs(Math.cos(cam.caz)) ? V3(Math.sign(Math.sin(cam.caz)), 0, 0) : V3(0, 0, Math.sign(Math.cos(cam.caz))); turn(groupOf(p), side ? f : V3(f.z, 0, -f.x), sign * ang);
}
function toggleRip() { if (tool().kind !== 'saw' || SB.cut) return; SB.line = SB.line ? null : SB.lineNow === 'along' ? 'across' : 'along'; SB.fine = null; renderOpts(); }
function stepOpt(d, big) {
  const t = tool(); if (t.kind === 'chisel') { SB.thru = false; SB.stop = clamp(Math.round((SB.stop + d * (big ? 0.5 : 0.1)) * 20) / 20, 0.1, 30); } else if (t.kind === 'nail') SB.nlen[t.id] = clamp(lenI(t) + d, 0, t.lens.length - 1); else if (t.kind === 'saw' && !SB.cut) SB.ang = clamp(SB.ang + d, 0, SAW_ANGLES.length - 1); else if (t.kind === 'mark' && !t.along) { SB.mang = clamp(SB.mang + d, 0, SAW_ANGLES.length - 1); SB.fine = null; } else if (t.kind === 'drill') { if (t.id === 'cordless' && d > 0 && bitI(t) === t.bits.length - 1) { setTool('tslot'); toast('The bit is out and the T-slot cutter is in.'); return; } SB.bit[t.id] = clamp(bitI(t) + d, 0, t.bits.length - 1); }
  else if (t.kind === 'tslot') { const i = SB.size[t.id] || 0; if (d < 0 && i === 0) { setTool('cordless'); toast('The cutter is out and the Ø' + dim(TB.cordless.bits[bitI(TB.cordless)]) + ' bit is back in.'); return; } SB.size[t.id] = clamp(i + d, 0, t.cutters.length - 1); } else if (t.gauge) SB.gauge = clamp(SB.gauge + d * 0.5, 0.5, 15); else if (t.sizes) SB.size[t.id] = clamp(sizeI(t) + d, 0, t.sizes.length - 1);
  renderOpts();
}
function setTool(id) {
  if (SB.cut) return; if (SB.chop) endChop(); if (SB.tsl) tslotUp(); if (SB.fret && SB.fret.stage === 'saw') SB.fretKeep = SB.fret; SB.fret = null; if (TB[id].kind === 'fret' && SB.fretKeep && !SB.fretKeep.p.gone) { SB.fret = SB.fretKeep; SB.fretKeep = null; }      /* a shape marked and waiting for its hole is still there when the saw is taken up again */ if (SB.nailing) { if (!SB.nailing.p.gone) pullNail(SB.nailing.p, SB.nailing.n); SB.nailing = null; } SB.tool = id; SB.drag = null; SB.acc = 0; SB.line = null; SB.mflip = false; SB.fine = null; SB.tOver = null; CAL.pin = null; const t = TB[id]; if (t.slot !== 'hand') SB.slot[t.slot] = id;
  barPics(t.slot);
  step(t.name + (t.native ? '  ' + t.native : ''), SB.pieces.length ? t.say : 'The bench is empty. Open Timber, at the right of the toolbar, to pull a length.', (() => { const mac = /Mac|iP/.test(navigator.platform), alt = mac ? '⌥' : 'Alt'; return 'Drag the bench, or right-drag: turn the view · with Shift: slide it · Scroll or pinch: zoom · Z: look closely · ' + (mac ? '⌘' : 'Ctrl ') + 'Z: undo · ' + (t.id === 'hand' ? alt + ' and two fingers: turn the piece picked out' : t.kind === 'dist' ? 'Enter: type a length · C: hook the other end' : t.kind === 'caliper' ? 'Click: hold the calipers on the part · Esc: let go' : alt + ' and two fingers, or , and .: turn the tool in your hand'); })()); TAPE.base = el.keys.textContent; renderOpts(); meter(null);
}
function barPics(on, again) {                                // the toolbar shows, in each slot, the tool that slot holds now
  for (const b of $('tools').children) { const s = b.dataset.s; if (!s) continue; const cur = s === 'hand' ? TB.hand : TB[SB.slot[s]]; b.classList.toggle('on', s === on); b.querySelector('span').textContent = cur.short; const im = b.querySelector('img'); if (im && SB.timg[cur.id] && (again || im.dataset.t !== cur.id)) { im.src = SB.timg[cur.id]; im.dataset.t = cur.id; } }
}
function selectSlot(s) { if (s === 'hand') return setTool('hand'); const t = tool(); if (t.slot !== s) return setTool(SB.slot[s]); const list = TOOLS.filter(x => x.slot === s); setTool(list[(list.indexOf(t) + 1) % list.length].id); }
function fillChest(slot) {                                   // the tool chest shows one kind of tool at a time, chosen on the left
  SB.cat = slot; const box = $('chestb'), list = TOOLS.filter(t => t.slot === slot); box.textContent = '';
  for (const b of $('chestcats').children) { const cur = TB[SB.slot[b.dataset.s]]; b.classList.toggle('on', b.dataset.s === slot); if (SB.timg[cur.id]) b.querySelector('img').src = SB.timg[cur.id]; }
  const grid = mk('div', 'tight');
  for (const t of list) { const b = mk('button', 'planc toolc' + (SB.slot[slot] === t.id ? ' on' : '')); b.type = 'button'; b.dataset.t = t.id; if (SB.timg[t.id]) { const im = new Image(); im.src = SB.timg[t.id]; im.alt = ''; b.appendChild(im); }
    const nm = mk('b', '', t.name); if (t.native) nm.appendChild(mk('i', '', t.native)); b.appendChild(nm); if (t.from) b.appendChild(mk('em', '', t.from)); b.appendChild(mk('span', '', t.card));
    b.addEventListener('click', () => { $('chest').hidden = true; setTool(t.id); canvas.focus(); }); grid.appendChild(b); }
  box.appendChild(grid);
}
function chestKey(k) { const i = SLOTKEYS.indexOf(k); if (k.length === 1 && i >= 1) fillChest(SLOTS[i][0]); }
function openChest() { if (SB.cut) return; const t = tool(); fillChest(t.slot !== 'hand' ? t.slot : SB.cat || 'measure'); $('chest').hidden = false; }
function woodThumbs(sp) {                                    // a short length of every size, in one species
  const out = {}, s = snapper(); if (!s) return out; const m = spMats(sp);
  for (const st of STOCK) { const box = st.kind === 'box', g = timberGeo(st, clamp(4 * (box ? st.w : st.r * 2), 6, 50), 0, 0, 0, [0, 0, 0, 0]); out[st.id] = s.shoot(new THREE.Mesh(g, box ? [m.end, m.end, m.long, m.long, m.long, m.long] : [m.long, m.end, m.end]), V3(0.85, 0.6, 1)); g.dispose(); }
  s.done(); return out;
}
const WOODGROUPS = [['Boards and panels', s => s.kind === 'box' && s.w !== s.t], ['Square stock', s => s.kind === 'box' && s.w === s.t], ['Dowels', s => s.kind === 'round']];
function fillTimber() {                                      // the timber rack, shown in the species that is selected
  const sp = SB.sp, im = SB.wimg[sp] || (SB.wimg[sp] = woodThumbs(sp)), box = $('tstock'); box.textContent = '';
  for (const b of $('tspecies').children) b.classList.toggle('on', b.dataset.sp === sp);
  for (const [label, test] of WOODGROUPS) { const grp = mk('div', 'grp'); grp.appendChild(mk('h4', '', label)); const grid = mk('div', 'tight');
    for (const st of STOCK) if (test(st)) { const b = mk('button', 'planc'); b.type = 'button'; if (im[st.id]) { const i = new Image(); i.src = im[st.id]; i.alt = ''; b.appendChild(i); } b.appendChild(mk('b', '', st.name));
      b.addEventListener('click', e => { spawn(st, STOCK_LEN); thunk(); if (e.shiftKey) { toast(st.name + ' is on the bench.'); return; } $('timber').hidden = true; setTool('hand'); canvas.focus(); }); grid.appendChild(b); }
    grp.appendChild(grid); box.appendChild(grp); }
  const wi = $('bTimber').querySelector('img'); if (im.b15) wi.src = im.b15;
}
function openTimber() { if (!SB.cut) $('timber').hidden = false; }
let shopBuilt = false, galleryBuilt = false, clearT = 0;
function buildShop() {
  shopBuilt = true; SB.timg = toolThumbs(); const bar = $('tools');
  if (!MODEL.ready) whenModels(() => { SB.timg = toolThumbs(); barPics(tool().slot, true); if (SB.cat) fillChest(SB.cat); });       // the pictures of the tools are taken when their models are here
  SLOTS.forEach(([slot, label], i) => { const b = mk('button'); b.type = 'button'; b.dataset.s = slot; b.title = label + ' (press ' + SLOTKEYS[i] + ' again for the next one)'; if (slot !== 'hand') { const im = new Image(); im.alt = ''; b.appendChild(im); } else b.appendChild(mk('i', 'palm', '☞'));
    b.append(mk('span', '', label), mk('kbd', '', SLOTKEYS[i])); b.addEventListener('click', () => { b.blur(); selectSlot(slot); }); bar.appendChild(b); });
  const cb = mk('button', 'chestb', 'Tool chest'); cb.type = 'button'; cb.appendChild(mk('kbd', '', 'Tab')); cb.addEventListener('click', () => { cb.blur(); openChest(); }); bar.appendChild(cb);
  SLOTS.slice(1).forEach(([slot, label], i) => { const b = mk('button', 'wood cat'); b.type = 'button'; b.dataset.s = slot; const im = new Image(); im.alt = ''; b.append(im, mk('b', '', label), mk('kbd', '', SLOTKEYS[i + 1]));
    b.addEventListener('click', () => fillChest(slot)); $('chestcats').appendChild(b); });
  $('chestx').addEventListener('click', () => { $('chest').hidden = true; canvas.focus(); });
  const wb = mk('button', 'chestb'); wb.type = 'button'; wb.id = 'bTimber'; wb.title = 'Pull a length of timber onto the bench'; const wi = new Image(); wi.alt = ''; wb.append(wi, mk('span', '', 'Timber'), mk('kbd', '', '0')); wb.addEventListener('click', () => { wb.blur(); openTimber(); }); bar.appendChild(wb);
  for (const key in SPECIES) { const sp = SPECIES[key], b = mk('button', 'wood'); b.type = 'button'; b.dataset.sp = key; const sw = mk('i'); sw.style.background = 'repeating-linear-gradient(92deg, rgba(' + sp.dark + ',.0) 0 7px, rgba(' + sp.dark + ',.28) 7px 8px), ' + sp.base;
    b.append(sw, mk('b', '', sp.name), mk('span', '', sp.note)); b.addEventListener('click', () => { SB.sp = key; fillTimber(); }); $('tspecies').appendChild(b); }
  $('timberx').addEventListener('click', () => { $('timber').hidden = true; canvas.focus(); }); fillTimber();
  $('bGallery').addEventListener('click', () => { $('bGallery').blur(); showGallery(); });
  $('bGhost').addEventListener('click', () => { $('bGhost').blur(); toggleGhost(); });
  $('bCheck').addEventListener('click', () => { $('bCheck').blur(); sbCheck(); });
  $('bFit').addEventListener('click', () => { $('bFit').blur(); fitAll(); }); ballSetup();
  $('bClear').addEventListener('click', () => { const b = $('bClear'); b.blur(); if (performance.now() - clearT < 3000) { while (SB.pieces.length) removePiece(SB.pieces[0]); SB.meas = null; b.textContent = 'Clear the bench'; clearT = 0; sbRefresh(); setTool(SB.tool); } else { clearT = performance.now(); b.textContent = 'Click again to clear'; setTimeout(() => { b.textContent = 'Clear the bench'; }, 3000); } });
}
/* Where a new length is laid down: the clear place on the bench top nearest to where the view is looking, not on the work. Rows from the front of the bench back, then along it.
   null if the bench is full, and it then comes down where it would have before, on whatever is there. */
function clearSpot(p, x0, z0) {
  const hx = p.ext, hz = p.hz, xm = Math.max(0, 113 - hx), zl = -40 + hz, zh = 40 - hz;       // the bench top is 230 by 84, and a length is kept 2 cm in from its edges if (zl > zh) return null;
  const free = (x, z) => !SB.pieces.some(q => q !== p && q.box.min.x < x + hx + 1 && q.box.max.x > x - hx - 1 && q.box.min.z < z + hz + 1 && q.box.max.z > z - hz - 1);
  for (let dz = 0; dz <= 60; dz += 2) for (const sz of dz ? [1, -1] : [1]) { const z = clamp(z0 + sz * dz, zl, zh);
    for (let dx = 0; dx <= 230; dx += 5) for (const sx of dx ? [1, -1] : [1]) { const x = clamp(x0 + sx * dx, -xm, xm); if (free(x, z)) return [x, z]; } }
  return null;
}
function spawn(st, L) { const p = newPiece({ st, sp: SB.sp, L }), x0 = clamp(cam.t.x + cam.pan.x - 10, -55, 55), z0 = clamp(cam.t.z + cam.pan.z + 16, -25, 27), at = clearSpot(p, x0, z0); p.mesh.position.set(at ? at[0] : x0, 170, at ? at[1] : z0); touch(p); fall([p]); SB.sel = p; sbRefresh(); if (SB.pieces.length === 1 && shopBuilt) setTool(SB.tool); return p; }
function openWorkshop(id) {
  if (!shopBuilt) buildShop();
  if (!SB.on) {
    SB.on = true; S.mode = 'shop'; pMat.color = C(SPECIES.pine.dust); try { initAudio(); } catch (e) {} document.body.classList.add('sb'); mat.visible = stop.visible = rule.visible = false;
    camera.near = 0.5; camera.updateProjectionMatrix(); $('tutp').hidden = true; $('sbp').hidden = false; for (const k of ['plan', 'bar', 'foot', 'tools', 'topr']) $(k).hidden = false; camTo(0, 6, 2, 262, 0.93, 0.08);
  }
  $('start').hidden = true; $('gallery').hidden = true; canvas.focus();
  SB.plan = PLANS.find(p => p.id === id) || null; $('plan').hidden = !SB.plan; document.body.classList.toggle('nop', !SB.plan); if (SB.plan) { $('sbname').textContent = SB.plan.name; $('sbnote').textContent = SB.plan.note; }
  if (SB.ghost) { scene.remove(SB.ghost); SB.ghost = null; }
  if (SB.plan) { SB.ghost = planGroup(SB.plan, ghostMat, true); SB.ghost.position.set(42, 0, -8); SB.ghost.visible = SB.ghostOn; scene.add(SB.ghost); SB.ghost.updateMatrixWorld(true); }
  $('bCheck').hidden = $('bGhost').hidden = !SB.plan; $('bGhost').classList.toggle('on', SB.ghostOn); setTool('hand'); sbRefresh(); fitAll();
}
function showGallery() {
  $('start').hidden = true; $('gallery').hidden = false; fillResume(); $('gClose').hidden = !SB.on; $('toLesson').textContent = SB.on ? 'Leave for the stool lesson' : 'Back to the lesson'; if (galleryBuilt) return; galleryBuilt = true; const th = thumbs(), box = $('plans');
  const card = (id, name, sub, img) => { const b = mk('button', 'planc'); b.type = 'button'; if (img) { const i = new Image(); i.src = img; i.alt = ''; b.appendChild(i); } else b.appendChild(mk('div', 'ph', id ? '' : 'Anything')); b.append(mk('b', '', name), mk('span', '', sub)); b.addEventListener('click', () => openWorkshop(id)); box.appendChild(b); };
  card(null, 'Free build', 'An empty bench, every tool');
  for (const x of EXAMPLES) { const b = mk('button', 'planc'); b.type = 'button'; b.append(mk('div', 'ph', 'Example'), mk('b', '', x.name), mk('span', '', x.sub.replace('Example · ', ''))); b.addEventListener('click', () => openExample(x.id)); box.appendChild(b); }
  for (const p of PLANS) card(p.id, p.name, p.parts.length + (p.parts.length > 1 ? ' parts · ' : ' part · ') + ['', 'easy', 'moderate', 'hard'][p.level], th[p.id]);
}
function goShop() { try { window.location.hash = 'workshop'; window.location.reload(); } catch (e) {} }
$('toShop').addEventListener('click', showGallery);
$('toLesson').addEventListener('click', () => { if (!SB.on) { $('gallery').hidden = true; $('start').hidden = false; return; } try { window.location.hash = 'lesson'; window.location.reload(); } catch (e) {} });
$('gClose').addEventListener('click', () => { $('gallery').hidden = true; canvas.focus(); });
$('retry').addEventListener('click', () => { try { window.location.hash = 'lesson'; window.location.reload(); } catch (e) {} });
window.addEventListener('keyup', e => { SB.held[e.key.toLowerCase()] = false; if (/^Key[A-Z]$/.test(e.code || '')) SB.held[e.code.slice(3).toLowerCase()] = false; });
window.addEventListener('blur', () => { SB.held = {}; });
