# Measure Twice

A hand-tool woodworking bench for the desktop browser, in three.js. It has two parts:

- **The lesson** (optional). You build a four-legged stool from one board and one round bar, step by step: mark with a pencil against a steel rule, saw, sand, drill four sockets, glue in the legs and choose a finish. The finished stool is tested on the bench, and a report lists every measurement against the plan.
- **The workshop.** A timber rack, seven tools and an empty bench, with no steps and no prompts. Pick one of 13 plans from the gallery (cutting board, stool, crate, picture frame, coat rack, toy car, bench, bookshelf, ladder, shoe rack, birdhouse, chair, table) and you get its cut list and a see-through model on the bench, or choose free build and make anything. The start screen has a button that skips the lesson.

Everything is one file, `public/index.html`. The timber, the workshop and the tools are built in code, the wood grain is drawn on a canvas, and the sound is synthesised with Web Audio. three.js r128 loads from cdnjs, so the page needs an internet connection the first time.

## Run it

Open `public/index.html` in a current desktop Chrome, Edge, Firefox or Safari. Nothing to install or build.

## Online

https://measure-twice.filo.im (also https://measure-twice.bekhruzbek-rakh.workers.dev).

It was first put online through the Cloudflare API as a Worker that returns `public/index.html`, because the session that built it had no wrangler login. The folder is also set up like the other games here, with `public/` as static assets:

```sh
cd measure-twice
npm install
npm run deploy     # puts public/ on Cloudflare at measure-twice.filo.im, replacing that Worker
```

## Controls in the lesson

| Action | Input |
| --- | --- |
| Mark, place the saw, drill, glue | Left click |
| Saw | Hold the left button and drag up and down |
| Sand | Hold the left button and rub |
| Drill | Hold the left button, release to stop |
| Zoom in for accuracy | Scroll |
| Nudge the pencil or the saw by 0.5 mm | Left and Right arrows |
| Look around | Right-drag, or Q and E |
| Next step | Space |
| Put the saw down and mark again | Esc |

## Controls in the workshop

| Action | Input |
| --- | --- |
| Pick a tool: hand, pencil, saw, drill, sand, glue, finish | 1 to 7, or the toolbar |
| Pull timber | Click a size on the rack (pine, oak or walnut, 1200 mm lengths) |
| Slide a part | Hand: drag |
| Lift a part and leave it in the air | Hand: Shift-drag, or Page Up and Page Down |
| Turn a part | R, T, F for a quarter turn about each axis, 15° with Shift |
| Drop, glue, knock loose, scrap | X, G, U, Delete |
| Nudge the selected part | Arrows 1 mm, 10 mm with Shift |
| Saw angle (0, 15, 22.5, 30, 45°) or drill bit (Ø6, 10, 19, 38) | [ and ] |
| Move the pencil line or the blade by 0.5 mm | Left and Right arrows |
| Move the view | W A S D, scroll to zoom, right-drag or Q and E to look |
| Show or hide the plan model | V |

Parts snap face to face when they come within 7 mm, and a dowel dragged over a hole of its own diameter seats itself at the bottom of the hole. Glue joins a part to everything it touches, and glued parts then move and turn as one piece. "Check against plan" measures the parts on the bench against the cut list; it does not judge how they are assembled.

## What is modelled

- The saw removes a 2 mm kerf, so the blade has to sit on the waste side of the line.
- Sawing too fast makes the blade bind and wander, and the cut ends up out of square. Oak and walnut cut more slowly than pine.
- The grain runs continuously through a board and its offcut.
- Each leg sits as deep as its socket, so the stool's leg lengths are the cut lengths minus the socket depths. The seat is 32 mm thick, and a bit held too long breaks through its face.
- A pencil scribble shows where the seat has been sanded. Pencil left on the seat stays under the finish.
- The stool rests on three feet. The fourth foot's gap is the wobble, and the test rocks the stool across the diagonal of its two longest legs.

## Not done yet

- Cuts go across a part only. There are no rip cuts along the grain, no curves, no chisel or plane, and no joints other than butt joints, mitres and dowels in drilled holes.
- Parts do not collide. A part can be slid through another one, and a lifted part stays in the air until it is dropped or glued.
- The plan check covers the cut list only, not hole positions or the assembly.
- Nothing is saved. Reloading the page clears the bench.
- The sound mix and the pacing of sawing, drilling and sanding have not been tuned on real hardware, and the game has not been played by anyone but its test scripts.
