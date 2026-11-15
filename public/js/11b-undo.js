// Kerf · Undo: the bench as it stood before the last thing that was done to it, and the one before that.
'use strict';
/* Nothing has to tell this file that something was done. Four times a second, when no tool is in the middle of anything, it asks whether the bench has
   changed (benchSig); if it has, the bench as it was is put on a pile. Undo takes the top of the pile and sets the bench out so again. One drag, one cut,
   one recess chopped out, one stroke of paint is one step, because each ends before the next look. Parts that are the same in both are left as they are. */
const UNDO = { back: [], fwd: [], cur: null, sig: '', t: 0, busy: false, MAX: 60, BYTES: 1.2e7 };   // sixty steps, or twelve million letters of them, whichever is less
const undoIdle = () => SB.on && !UNDO.busy && !handBusy() && !SB.cut && !SB.drag && !SB.stroke && !SB.drill && !SB.chop && !SB.fret && !SB.nailing && !SB.blow && !S.down;
function benchText() {                                       // the bench written down, with the pieces that go together numbered from one: the same bench always reads the same
  const st = benchState(), g = new Map(); for (const o of st.parts) { if (!g.has(o.g)) g.set(o.g, g.size + 1); o.g = g.get(o.g); } return JSON.stringify(st);
}
function undoTrim(list) { let n = 0; for (const s of list) n += s.length; while (list.length > UNDO.MAX || (n > UNDO.BYTES && list.length > 1)) n -= list.shift().length; }
function undoWatch(dt, now) {                                // called every frame. now: look at once, whatever the clock says
  if (!now && (UNDO.t -= dt) > 0) return; if (!undoIdle()) return; UNDO.t = 0.25; const sig = benchSig(); if (sig === UNDO.sig && UNDO.cur != null) return;
  const text = benchText(); if (UNDO.cur != null && text !== UNDO.cur) { UNDO.back.push(UNDO.cur); undoTrim(UNDO.back); UNDO.fwd.length = 0; } UNDO.cur = text; UNDO.sig = sig; undoShow();
}
function undoShow() { const u = $('bUndo'), r = $('bRedo'); if (u) u.disabled = !UNDO.back.length; if (r) r.disabled = !UNDO.fwd.length; }
async function undoStep(from, to, said) {                    // one step back (from the pile behind) or forward again (from the pile ahead)
  if (!SB.on) return; if (!undoIdle()) { toast('Finish what is in hand first.'); return; } undoWatch(0, true);
  if (!from.length) { toast(from === UNDO.back ? 'Nothing more to undo.' : 'Nothing to do again.'); return; }
  const text = from.pop(), was = UNDO.cur; UNDO.busy = true; try { await setBench(JSON.parse(text), JSON.parse(was)); to.push(was); undoTrim(to); UNDO.cur = text; UNDO.sig = benchSig(); toast(said); thunk(); } catch (e) { from.push(text); toast('That step could not be taken back.'); }
  UNDO.busy = false; undoShow();
}
const undo = () => undoStep(UNDO.back, UNDO.fwd, 'Undone.'), redo = () => undoStep(UNDO.fwd, UNDO.back, 'Done again.');
{ const u = $('bUndo'), r = $('bRedo'); if (u) u.addEventListener('click', () => { u.blur(); undo(); }); if (r) r.addEventListener('click', () => { r.blur(); redo(); }); undoShow(); }
