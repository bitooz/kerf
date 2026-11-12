# Measure Twice

A hand-tool woodworking bench for the desktop browser, in three.js. It has two parts:

- **The lesson** (optional). You build a four-legged stool from one board and one round bar, step by step: mark with a pencil against a steel rule, saw, sand, drill four sockets, glue in the legs and choose a finish. The finished stool is tested on the bench, and a report lists every measurement against the plan.
- **The workshop.** A timber rack, a chest of 25 tools and an empty bench, with no steps and no prompts. Pick one of 13 plans from the gallery (cutting board, stool, crate, picture frame, coat rack, toy car, bench, bookshelf, ladder, shoe rack, birdhouse, chair, table) and you get its cut list and a see-through model on the bench, or choose free build and make anything. The start screen has a button that skips the lesson.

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

## The tool chest

The toolbar has eight slots (keys 1 to 8). Each slot holds one tool at a time; press its key again for the next tool in that slot, or press Tab to open the chest and pick from pictures.

| Slot | Tools | What differs |
| --- | --- | --- |
| Measure | Tape measure, sashigane 指矩, Lu Ban ruler 鲁班尺, steel rule, calipers, sliding bevel | The tape reads millimetres and inches, the sashigane adds shaku, sun and bu, and the Lu Ban ruler names which of its eight sections the length ends in. The rule is laid on a part and read by eye. Calipers give a part's size, end angles and hole sizes. The bevel gives lean and the angle between two parts |
| Mark | Carpenter's pencil, shirabiki 白引, ink line 墨斗, kebiki 罫引 | Pencil and knife mark across a part; the ink line and the marking gauge mark along it |
| Saw | Hand saw, ryoba 両刃鋸, dozuki 胴付鋸, frame saw 框锯 | Push or pull stroke, kerf of 2, 1, 0.5 or 1.5 mm, speed, and whether it can rip along the grain (ryoba and frame saw) |
| Drill | Cordless drill, brace and bit, kiri 錐, pump drill 舞钻 | The cordless drill runs while the button is held; the others only cut while the mouse moves. Each has its own bit sizes, from 3 to 38 mm |
| Shape | Sanding block, bench plane, kanna 鉋, Chinese plane 刨子 | Planes take 0.5 or 1 mm off a face or an edge per pass, and leave different surfaces |
| Join | Wood glue, mallet | Glue joins a part to what it touches; the mallet knocks it loose |
| Finish | Brush | Oils, stains, urushi lacquer, paints |

## Controls in the workshop

| Action | Input |
| --- | --- |
| Pull timber | Click a size on the rack (pine, oak or walnut, 1200 mm lengths) |
| Slide a part | Hand: drag. Parts are solid and stop against each other, and climb onto anything up to 40 mm high |
| Lift a part and leave it in the air | Hand: Shift-drag, or Page Up and Page Down |
| Turn a part | R, T, F for a quarter turn about each axis, 15° with Shift |
| Drop, glue, knock loose, scrap | X, G, U, Delete |
| Nudge the selected part | Arrows 1 mm, 10 mm with Shift |
| Saw angle, drill bit or gauge distance | [ and ] |
| Cut across the grain or rip along it | C, with the ryoba or the frame saw |
| Move a line or the blade by 0.5 mm | Left and Right arrows |
| Turn the view | Right-drag, all the way round, or Q and E |
| Slide the view | Middle-drag, Shift-right-drag, or W A S D |
| Zoom | Scroll, toward the pointer, down to 8 cm from the wood |
| Look closely at a part, or see the whole bench | Z, H |
| Show or hide the plan model | V |

Parts snap face to face when they come within 7 mm, and a dowel dragged over a hole of its own diameter seats itself at the bottom of the hole and stays there until it is lifted out. Anything not held up falls. Glue joins a part to everything it touches, and glued parts then move and turn as one piece. The saw will not start a cut if another part lies across the line. "Check against plan" measures the parts on the bench against the cut list; it does not judge how they are assembled.

## What is modelled

- The saw removes a 2 mm kerf, so the blade has to sit on the waste side of the line.
- Sawing too fast makes the blade bind and wander, and the cut ends up out of square. Oak and walnut cut more slowly than pine.
- The grain runs continuously through a board and its offcut.
- Each leg sits as deep as its socket, so the stool's leg lengths are the cut lengths minus the socket depths. The seat is 32 mm thick, and a bit held too long breaks through its face.
- A pencil scribble shows where the seat has been sanded. Pencil left on the seat stays under the finish.
- The stool rests on three feet. The fourth foot's gap is the wobble, and the test rocks the stool across the diagonal of its two longest legs.

## Not done yet

- Cuts are straight: across a part at up to 45°, or along it. There are no curves, no chisels and no joints other than butt joints, mitres and dowels in drilled holes.
- Collisions treat a dowel as a square bar, and parts never tip over: a part hanging off an edge stays level.
- Stroke direction is the only difference between pushing and pulling a plane; the planes differ in how much they take per pass.
- The plan check covers the cut list only, not hole positions or the assembly.
- Nothing is saved. Reloading the page clears the bench.
- The sound mix and the pacing of sawing, drilling and sanding have not been tuned on real hardware, and the game has not been played by anyone but its test scripts.
