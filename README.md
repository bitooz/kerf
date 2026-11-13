# Measure Twice

A hand-tool woodworking bench for the desktop browser, in three.js. It has two parts:

- **The lesson** (optional). You build a four-legged stool from one board and one round bar, step by step: mark with a pencil against a steel rule, saw, sand, drill four sockets, glue in the legs and choose a finish. The finished stool is tested on the bench, and a report lists every measurement against the plan.
- **The workshop.** A timber rack, a chest of 37 tools and an empty bench, with no steps and no prompts. Pick one of 13 plans from the gallery (cutting board, stool, crate, picture frame, coat rack, toy car, bench, bookshelf, ladder, shoe rack, birdhouse, chair, table) and you get its cut list and a see-through model on the bench, or choose free build and make anything. The start screen has a button that skips the lesson.

Everything is one file, `public/index.html`. The timber, the workshop and the tools are built in code, the wood grain is drawn on a canvas, and the sound is synthesised with Web Audio. three.js r128 loads from cdnjs, so the page needs an internet connection the first time.

## Run it

Open `public/index.html` in a current desktop Chrome, Edge, Firefox or Safari. Nothing to install or build.

## Online

https://measure-twice.filo.im (also https://measure-twice.bekhruzbek-rakh.workers.dev).

One Worker, `src/worker.js`. It returns `public/index.html`, which is built into it as text, keeps shared benches in a KV namespace behind `/api/share`, and backs up each browser's own bench in an R2 bucket behind `/api/bench`.

```sh
cd measure-twice
npm install
npm run deploy     # the same Worker, from this folder, at measure-twice.filo.im
```

It has so far been put online through the Cloudflare API, with a minified copy of the page, because the sessions that built it had no wrangler login.

## Keeping, sharing, exporting

**Keep, share, export**, at the top right of the workshop, takes the whole bench: parts, cuts, holes, rounded corners, finishes, glue, paint and carving.

| | |
|---|---|
| On this device | The bench saves itself in the browser (IndexedDB) a few seconds after each change; a line under the buttons says when. Coming back to the page opens that bench straight away (`#lesson` in the address goes to the stool lesson instead). Named copies can be kept beside it. A bench that is cleared, or left from an earlier visit when a new one is started, is set aside rather than lost; the five most recent of those are kept |
| Online, by itself | While a bench is being worked on, the page also sends it to `PUT /api/bench`, at most once every 45 seconds and only when something changed (every 10 seconds if the device is refusing to store it). The line under the buttons then reads `Autosaved 16:45 · online 16:45`. If the browser has lost its own copy when the page is opened again, or could not write the last one, the online copy is opened instead. Clearing the bench, or deleting “The bench as you left it”, deletes the online copy too. There is no account: the browser makes a random key once, keeps it in local storage and sends it with each request; the Worker files the backup under the key's hash. A browser whose site data is wiped completely loses the key, and with it the way back to that backup |
| A link | `POST /api/share` stores the bench and returns an eight-letter id; the link is `measure-twice.filo.im/#s=<id>`. Whoever opens it gets their own copy. The stored bench never changes |
| A project file | `<name>.bench`, the same data as a link, gzipped JSON. No size limit, works offline |
| GLB | One file, metres. Each part is a node with its own position and rotation. Passes the Khronos glTF validator with no errors or warnings |
| OBJ | A zip of `bench.obj`, `bench.mtl` and the pictures, metres, parts already in place |
| FBX | Binary FBX 7.4, centimetres, pictures inside the file. Each part sits at its own centre with its rotation already applied to its points |

All three formats were imported into Blender 5.3 and gave the same parts, triangles and bounding box. FBX has not been opened in an Autodesk program, Unity or Unreal.

Limits on backups, set at the top of `src/worker.js` and in `wrangler.jsonc`: 6 MB a bench, 6 uploads a minute from one address (Workers rate limiting), 20,000 uploads a day for everybody together, one object per browser written over each time. The bucket, `measure-twice-saves`, should carry a lifecycle rule that deletes objects 180 days after they were last written. R2's free allowance is 10 GB and a million writes a month across the whole account; the daily count costs one KV write for every twenty uploads.

Limits on links, set at the top of `src/worker.js`: 2 MB a bench, 100 new links a day and 40 MB a day for everybody together, and a link works for a year. On Cloudflare's free plan KV allows 1,000 writes a day and 1 GB across the whole account; each new link is two writes.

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

The toolbar has nine slots (keys 1 to 9). Each slot holds one tool at a time; press its key again for the next tool in that slot, or press Tab to open the chest: pick a kind of tool on the left (or press 2 to 9), then the tool from its pictures.

| Slot | Tools | What differs |
| --- | --- | --- |
| Measure | Tape measure, sashigane 指矩, Lu Ban ruler 鲁班尺, steel rule, calipers, sliding bevel | The tape reads millimetres and inches, the sashigane adds shaku, sun and bu, and the Lu Ban ruler names which of its eight sections the length ends in. The rule is laid on a part and read by eye. Calipers give a part's size, end angles and hole sizes. The bevel gives lean and the angle between two parts |
| Mark | Carpenter's pencil, shirabiki 白引, ink line 墨斗, kebiki 罫引 | Pencil and knife mark across a part; the ink line and the marking gauge mark along it |
| Saw | Hand saw, ryoba 両刃鋸, dozuki 胴付鋸, frame saw 框锯 | Push or pull stroke, kerf of 2, 1, 0.5 or 1.5 mm, speed, and whether it can rip along the grain (ryoba and frame saw) |
| Drill | Cordless drill, brace and bit, kiri 錐, pump drill 舞钻 | The cordless drill runs while the button is held; the others only cut while the mouse moves. Each has its own bit sizes, from 3 to 38 mm |
| Shape | Sanding block, bench plane, kanna 鉋, Chinese plane 刨子, spokeshave, nankin kanna 南京鉋 | Planes take 0.5 or 1 mm off a face or an edge per pass, and leave different surfaces. Spokeshaves round over a long corner, 1 or 0.5 mm of radius per pass, up to a full quarter round |
| Carve | V-gouge, maru-tō 丸刀, kèdāo 刻刀, wood burner, inscription | Draw on any face to cut a V line, a wide scooped channel or a hairline, or to burn a brown line. Inscription cuts a typed line of words into a face |
| Join | Wood glue, mallet | Glue joins a part to what it touches; the mallet knocks it loose |
| Finish | Finishing brush, flat brush, round brush, liner, máobǐ 毛笔, hake 刷毛 | The finishing brush does a whole part or one face. The others paint freehand in any colour: broad, pointed, hair-thin, an ink brush whose line swells as you slow down, and a wide wash brush that builds up in layers |

## Controls in the workshop

| Action | Input |
| --- | --- |
| Pull timber | Press 0 or click Timber on the toolbar to open the rack: pick pine, oak or walnut, then click a size (1200 mm lengths). Shift-click pulls several without closing it |
| Slide a part | Hand: drag. Parts are solid and stop against each other, and climb onto anything up to 40 mm high |
| Lift a part and leave it in the air | Hand: Shift-drag, or Page Up and Page Down |
| Turn a part | R, T, F for a quarter turn about each axis, 15° with Shift |
| Drop, glue, knock loose, scrap | X, G, U, Delete |
| Nudge the selected part | Arrows 1 mm, 10 mm with Shift |
| Saw angle, drill bit or gauge distance | [ and ] |
| Cut across the grain or rip along it | C, with the ryoba or the frame saw |
| Finish a whole part or one face | C, with the finishing brush |
| Brush, gouge or letter size | [ and ] |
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

- Cuts are straight: across a part at up to 45°, or along it. There are no curved cuts, no chisels and no joints other than butt joints, mitres and dowels in drilled holes.
- A carved line is shaded to look cut (a shadowed wall, a lit wall, a crease) in the colour of the timber, but the surface stays flat: there is no real depth in the geometry. Carving is kept apart from paint, so sanding takes paint and scorch marks off quickly and wears a groove down only slowly. Paint laid over a groove hides it until it is sanded back.
- Paint and carving sit on the flat of each face. A rounded corner cannot be painted, and a face rounded away entirely loses what was on it. Mitred ends cannot be painted.
- In an exported model a drilled hole is a dark disc on the surface and paint and carving are a picture laid just above the face, as they are in the game. There is no real hole or groove in the mesh. Pencil lines are left out.
- Shaping is limited to rounding the four long corners of a board. There is no free sculpting.
- Collisions treat a dowel as a square bar, and parts never tip over: a part hanging off an edge stays level.
- Stroke direction is the only difference between pushing and pulling a plane; the planes differ in how much they take per pass.
- The plan check covers the cut list only, not hole positions or the assembly.
- Nothing is saved. Reloading the page clears the bench.
- The sound mix and the pacing of sawing, drilling and sanding have not been tuned on real hardware, and the game has not been played by anyone but its test scripts.
