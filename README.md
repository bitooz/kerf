# Kerf

<p align="center"><a href="docs/media/kerf-demo.mp4"><img src="docs/media/kerf-demo.gif" width="720" alt="Kerf in about 30 seconds: a board sawn to a pencil line with the mouse, then an AI agent's build of a dragon-house front, replayed call by call through WebMCP"></a><br><sub>About 30 seconds, sped up in places. <a href="docs/media/kerf-demo.mp4">The video as MP4</a>.</sub></p>

**A hand-tool woodworking bench in the browser, built with three.js, that AI agents can play too.** You mark against a steel rule, saw to the line, plane, chisel, drill, fret-cut, glue and nail real-size timber with 50 hand tools, and every cut is a real cut in the solid. The same bench is offered to AI agents through [WebMCP](https://github.com/webmachinelearning/webmcp): 25 tools for taking timber, marking, sawing, drilling, placing and gluing parts, and looking at the result. An agent builds with the same rules a player does; at kerf.bekr.uz that works in Chrome 149 and later with no flag, through Chrome's WebMCP origin trial.

**Play it at [kerf.bekr.uz](https://kerf.bekr.uz)** (desktop Chrome, Edge, Firefox or Safari). Or open `public/index.html` from a clone: there is nothing to install.

<p align="center"><img src="docs/media/agent-dragon-birdhouse.jpg" width="560" alt="A birdhouse with a shingled roof, arched windows and crossed bargeboards ending in carved dragon heads, on the Kerf bench"><br><sub>A dragon birdhouse an AI agent built in Kerf through WebMCP calls alone: 36 parts, sawn, fret-cut, drilled, placed and glued, with no hand on the mouse.</sub></p>

The code and the tools' models are MIT-licensed (see [LICENSE](LICENSE)). The reference photographs in `models/refs/` are not: each keeps its own Creative Commons or public-domain licence, listed in [models/refs/README.md](models/refs/README.md).

The kerf is the wood a saw blade takes away. The game was first called Measure Twice; the Worker, its storage and `package.json` still carry that name, because renaming them would cut the game off from the benches players have saved.

A hand-tool woodworking bench for the desktop browser, in three.js. It has two parts:

- **The lesson** (optional). You build a four-legged stool from one board and one round bar, step by step: mark with a pencil against a steel rule, saw, sand, drill four sockets, glue in the legs and choose a finish. The finished stool is tested on the bench, and a report lists every measurement against the plan.
- **The workshop.** A timber rack, a chest of 50 tools and an empty bench, with no steps and no prompts. Pick one of 13 plans from the gallery (cutting board, stool, crate, picture frame, coat rack, toy car, bench, bookshelf, ladder, shoe rack, birdhouse, chair, table) and you get its cut list and a see-through model on the bench, or choose free build and make anything. Two finished examples are in the gallery too, to look at and take apart: four joints ready to go together, and a small timber-framed house with a dragon on each bargeboard. The start screen has a button that skips the lesson.

The timber and the workshop are built in code, the wood grain is drawn on a canvas, and the sound is synthesised with Web Audio. The tools are models made in Blender (see “The tools' models” below). three.js r128 loads from cdnjs, so the page needs an internet connection the first time.

## Run it

Open `public/index.html` in a current desktop Chrome, Edge, Firefox or Safari. Nothing to install or build. The tools' models are in `public/toolpack.js`, beside the page, and arrive a moment after it.

## The files

The page is `public/index.html`, its looks are `public/style.css`, and the game is fourteen scripts in `public/js/`, loaded in order. They are plain scripts that share their names, not modules, so the page opens straight from the folder.

| File | What is in it |
|---|---|
| `01-stage.js` | The room, the light, the wood grain, where the lesson's tools rest, sound, the camera |
| `01b-models.js` | The tools' models: unpacking `toolpack.js`, their materials, what their metal reflects, the tools on the pegboard |
| `02-lesson.js` | The stool lesson |
| `03-shop-tools.js` | The timber on the rack, every tool in the chest and what it does |
| `04-solid.js` | Solid wood: a cut part as a set of convex cells, the cuts, the mesh they make, collisions between real shapes |
| `05-parts.js` | Paint and carving, making and moving parts, what stops one part against another, snapping, pointing at them |
| `05b-rest.js` | What holds a part up: where its weight is, what it lies on, and what becomes of it when that is not enough |
| `06-work.js` | What the mouse and the keys do in the workshop: hand, marks, saws, drills, planes |
| `07-joinery.js` | Chisels, fret saws, rasps, nails, joints that are driven home |
| `07b-glue.js` | Glue that can be seen: which parts are glued to which, and the bead along every seam, wet and dry |
| `08-bench.js` | What happens every frame, the plans |
| `09-examples.js` | The two examples in the gallery |
| `10-interface.js` | Toolbar, tool chest, timber rack, gallery |
| `11-keep.js` | Saving: on the device, online, in a file, behind a link |
| `11b-undo.js` | Undo and redo: the bench as it stood before each thing done to it |
| `12-export.js` | GLB, OBJ and FBX |
| `13-start.js` | The start screen, the first frame, and `window.__shop`, a handle for testing from the console |
| `14-webmcp.js` | The bench offered to an AI agent in the browser through WebMCP: reading the bench, timber, tools, marking, sawing, the check, undo. It does nothing where the browser has no WebMCP |
| `14b-webmcp-build.js` | WebMCP: looking at the bench, moving and turning parts, drilling, glue, nails, the mallet |
| `14c-webmcp-work.js` | WebMCP: chisel, fret saws, finishes, paint and carving, words cut in, sanding, planes, rasps |
| `14d-webmcp-place.js` | WebMCP: a part set exactly in place at any angle; a part or a piece made again, or as its mirror image |

`npm run build` (`node build.mjs`, no dependencies) writes all of it into one page, `dist/index.html`, with the scripts inside a function of their own, and copies the tools' models to `dist/assets/toolpack.js`. The page and that one file are what go online.

## Online

https://kerf.bekr.uz is the address to give out. The game also answers at https://carpenter.bekr.uz and https://measure-twice.filo.im (and https://measure-twice.bekhruzbek-rakh.workers.dev). They are the same Worker and the same shared links. A browser keeps a player's own bench under the address it was made at, so a bench autosaved at one address does not appear at the other; that is why the older address stays.

One Worker, `src/worker.js`, and one static file. The file is `dist/assets/toolpack.js`, the tools' models, which Cloudflare serves by itself (`assets` in `wrangler.jsonc`); the page asks for it under a name that carries its fingerprint, so browsers keep it. The Worker returns `dist/index.html`, which is built into it as text, with a card written into its head for wherever the link is posted, keeps shared benches in a KV namespace behind `/api/share`, and backs up each browser's own bench in an R2 bucket behind `/api/bench`.

```sh
cd measure-twice
npm install
npm run deploy     # builds dist/index.html, then the same Worker, from this folder, at measure-twice.filo.im
```

Earlier versions were put online through the Cloudflare API, with a minified copy of the page, because the sessions that built them had no wrangler login. Since 13 November 2026 it goes online with `npx wrangler deploy` from this folder, which sends `dist/index.html` as it is built, not minified.

## The tools' models

Every tool in the chest, the lesson's saw, drill, sanding block, pencil and rule, and what hangs on the pegboard, is a model made in Blender: 52 of them, 213,978 triangles together, 1.57 MB to load with all their maps. The ones used most (saw, plane, chisels, hammer, mallet, square) are modelled as old tools: patina and rust, dents, worn edges, end grain, a maker's mark. Each is a short Python function that builds the tool from real measurements: `models/tools_*.py`, on the helpers in `models/lib.py` (turned shapes, shapes carved round from a board, swept ovals, blades with a ground bevel, slotted screws, knurling). They are written in the game's own coordinates and centimetres, with the origin where the game holds the tool: on the cutting edge of a saw, at the tip of a bit, under the sole of a plane.

| In `models/` | |
|---|---|
| `lib.py`, `marks.py` | The helpers (shapes, and wear: dents, worn edges, end grain, maker's marks, cast lettering), the list of materials, UVs at true scale (the maps repeat, so nothing is unwrapped); where each maker's mark sits in its picture |
| `tools_core.py`, `tools_measure.py`, `tools_saws.py`, `tools_shape.py`, `tools_carve.py`, `tools_small.py` | The tools, by family |
| `textures.py`, `tex/` | The shared maps, drawn with numpy: brushed steel, blued steel, old patinated steel, chipped japanning, brass, three woods with their end grain, bamboo, rattan, cord, cork, bristle, rasp and file teeth, the engraved scales of the rules, the calipers, the tape and the Lu Ban ruler, and the makers' marks |
| `build.py` | Run by Blender: builds the tools, renders them with Cycles for review, bakes shade into the hollows and each tool's rust, tarnish and grime over it (kept in the vertices as colour), writes `tools.glb` |
| `tools.glb`, `tools.json` | What Blender wrote: one GLB of all the tools, each a node named as in the game, in metres, with PBR materials and the maps inside; and each tool's size and triangle count |
| `pack.mjs` | Turns `tools.glb` into `public/toolpack.js`: the same meshes in 16 and 8 bits, written as differences so that they gzip small, with the same pictures. A bruise, which is modelled as faces of a darker wood, is turned back into the wood round it here, with the darkening spread softly into the vertices: as faces it showed in the game as hard-edged patches |
| `run.sh`, `final.sh`, `sheet.py` | Run Blender on a rented GPU machine over SSH: a few tools for review, or the whole pass |
| `refs/` | A photograph of each real tool from Wikimedia Commons, with `credits.json`. These keep their own licences, not MIT: see `refs/README.md` |
| `review/` | Where `run.sh review` puts each tool's photograph beside its renders, and `final.sh` Blender's four renders of every tool. Made on demand, not kept in the repository |
| `smoke.js`, `lesson.js` | Checks to run with Playwright after any change: every tool is picked up and used on a board, a board is sawn in two, a hole is drilled; and the whole stool lesson is played through, from the first pencil line to the report |

To change a tool: edit its function, rent a machine (Blender 5.1 with a GPU; the scripts expect the SSH alias `vast-kerf`), `models/run.sh review tools_saws ryoba` to look at it beside its photograph, then `models/final.sh`, which rebuilds everything and the pack. The game needs nothing else changed: a tool's model is found by its name.

In the game, `01b-models.js` asks for the pack as the page starts, unpacks it, and hangs each tool's meshes in the group the game already moves about. Until the pack is there the tools are invisible and everything else works; the pictures in the chest are taken when it arrives. Steel and brass reflect a small workshop made of a few lit panels, which is drawn once into an environment map; only the tools use it.

The game holds each tool as it is used (`05-parts.js`). A mallet or a hammer has a face of its head turned to the wood, square to whichever face is pointed at, and is raised and brought down about the hand; a fret saw stands in its cut, leaning toward the hand; a rasp or a file lies along the corner it is taking off. The pegs modelled beside the bamboo-nail mallet are for its picture in the chest, and are left out when it is in the hand. Every pose is made against the face that is pointed at, whichever way it looks (`toolOn`), so a tool brought to the side of a post lies against it and not through it; a tool with nothing to do there is laid by against that face. Tools do not otherwise collide with the wood: a long one can still pass through a part beside the one it is on. On top of the pose comes the player's own hold (`applyHold`): a turn about the face and a tip, about the point the tool works at.

## Keeping, sharing, exporting

**Keep, share, export**, at the top right of the workshop, takes the whole bench: parts, cuts, joints, holes, nails, rounded corners, finishes, glue, paint and carving.

| | |
|---|---|
| On this device | The bench saves itself in the browser (IndexedDB) a few seconds after each change; a line under the buttons says when. Coming back to the page opens that bench straight away (`#lesson` in the address goes to the stool lesson instead). Named copies can be kept beside it. A bench that is cleared, or left from an earlier visit when a new one is started, is set aside rather than lost; the five most recent of those are kept |
| Online, by itself | While a bench is being worked on, the page also sends it to `PUT /api/bench`, at most once every 45 seconds and only when something changed (every 10 seconds if the device is refusing to store it). The line under the buttons then reads `Autosaved 16:45 · online 16:45`. If the browser has lost its own copy when the page is opened again, or could not write the last one, the online copy is opened instead. Clearing the bench, or deleting “The bench as you left it”, deletes the online copy too. There is no account: the browser makes a random key once, keeps it in local storage and sends it with each request; the Worker files the backup under the key's hash. A browser whose site data is wiped completely loses the key, and with it the way back to that backup |
| A link | `POST /api/share` stores the bench and returns an eight-letter id; the link is `kerf.bekr.uz/s/<id>`, or the same path at whichever address it was made from. Whoever opens it gets their own copy. The stored bench never changes. Links of the older form, `/#s=<id>`, still open |
| The card a link shows where it is posted | With the bench the game sends a picture of it, 1200 by 630, taken from the view at the moment the link is made, with the name typed in the box above it and the number of parts. The Worker writes these into the head of the page at `/s/<id>` as Open Graph and Twitter card tags, and serves the picture at `/api/share/<id>/image.jpg`. A link to the game itself carries `public/preview.jpg`. The tags were read back from a local copy of the Worker as a crawler reads them; how a card looks on any one site has not been seen |
| A project file | `<name>.bench`, the same data as a link, gzipped JSON. No size limit, works offline |
| GLB | One file, metres. Each part is a node with its own position and rotation. Mortises, tenons, pierced openings and drilled holes are real shapes in the mesh, and nails go out with the part they were driven into. A bench of plain boards passed the Khronos glTF validator with no errors or warnings; a bench with joints has not been put through it |
| OBJ | A zip of `bench.obj`, `bench.mtl` and the pictures, metres, parts already in place |
| FBX | Binary FBX 7.4, centimetres, pictures inside the file. Each part sits at its own centre with its rotation already applied to its points |

All three formats were imported into Blender 5.3 and gave the same parts, triangles and bounding box, before the joinery tools were added. A bench with joints exports in all three without error but has not been opened in Blender. FBX has not been opened in an Autodesk program, Unity or Unreal.

Limits on backups, set at the top of `src/worker.js` and in `wrangler.jsonc`: 6 MB a bench, 6 uploads a minute from one address (Workers rate limiting), 20,000 uploads a day for everybody together, one object per browser written over each time. The bucket, `measure-twice-saves`, should carry a lifecycle rule that deletes objects 180 days after they were last written. R2's free allowance is 10 GB and a million writes a month across the whole account; the daily count costs one KV write for every twenty uploads.

Limits on links, set at the top of `src/worker.js`: 2 MB a bench and 400 KB its picture, 100 new links a day and 40 MB a day for everybody together, and a link works for a year. On Cloudflare's free plan KV allows 1,000 writes a day and 1 GB across the whole account; each new link is three writes.

## For an AI agent in the browser (WebMCP)

Where the browser has WebMCP (`document.modelContext`, or `navigator.modelContext` as it was first called), the page registers 25 tools an agent in the browser can call to build anything a player can, in `14-webmcp.js`, `14b-webmcp-build.js`, `14c-webmcp-work.js` and `14d-webmcp-place.js`. Anywhere else those files do nothing, and the game is as it was.

| Tool | What it does |
| --- | --- |
| `kerf_read_bench` | The screen that is open; the plan, its cut list with how many of each part are made, and where each part of its see-through model stands; the tool in hand; the joined pieces; every part with its id, stock, length, how it lies, its box on the bench, its pose (where its middle is and which way its length, width and thickness run, as vectors), its lines, holes, nails, finish |
| `kerf_open_workshop` | One of the 13 plans, or free build |
| `kerf_take_timber` | A 120 cm length of any stock, in pine, oak or walnut |
| `kerf_pick_tool` | Any tool from the chest; the action tools also take a `tool` argument and pick it themselves |
| `kerf_mark_line` | Pencil or knife: a line across at a distance from the left end (square or at an angle), or along at a distance from the front edge |
| `kerf_saw` | A straight saw: across, square or at up to 45°, or along the grain (a rip); on the line there, the kerf on the waste side |
| `kerf_drill` | Any drill and bit, into a face at a spot, to a depth or right through; `repeat` for a row or a grid |
| `kerf_move_part` | The Hand's drag across the bench: solid parts, snapping, climbing, a dowel finding its hole, let go at the end |
| `kerf_nudge_part` | The arrow keys and Page Up and Down: millimetre steps in x, y and z, lifted and held in the air until let go |
| `kerf_turn_part` | R, T and F: about the vertical, x or z axis, by 15° steps |
| `kerf_place_part` | A part or a piece set at an exact place and any angle in one call: an anchor in the part's own frame (or a hole's mouth) put at a point on the bench, its length, width or thickness turned to given directions; lifted clear, turned in the air, and brought in from above or a side until it stops against what is in the way; held there until let go |
| `kerf_copy_part` | N: another of the same, or Shift+N: its mirror image (left for right, or front for back), with its cuts, holes, nails, paint and carving |
| `kerf_glue`, `kerf_nail`, `kerf_mallet` | Glue where flat faces meet or a peg sits in its hole; nails set and struck home; a blow that drives a joint home or knocks a part loose |
| `kerf_chisel` | A rectangle on a face chopped to a depth or through: mortise, housing, notch, dovetail; `repeat` for a row or a grid |
| `kerf_fret_cut` | The coping saw, mawashibiki or wire saw round a ready shape or a line drawn by hand: openings, curves, the slopes of a gable, a sawtooth edge. A ready shape points the way asked (`points`: an arch's top or an ogive's point toward the back, front, left or right); `keep_at` keeps the piece with wood at a place and scraps the rest; `repeat` for a row or a grid (a lattice) |
| `kerf_finish`, `kerf_draw`, `kerf_inscribe` | Oils, stains and lacquers; paint, carving and burning along a path (`repeat` for a band of them); words cut in |
| `kerf_rub` | Sanding, planes, spokeshaves, rasps: strokes over a spot |
| `kerf_view` | The view turned to the bench or a piece from any side, and a picture of it (a JPEG data URL) |
| `kerf_scrap`, `kerf_check_plan`, `kerf_undo` | Delete, the plan's report, Cmd+Z |

The agent plays the same game a player does. Marks, cuts, holes, recesses, outlines, glue, nails, paint and strokes are made by the pointer and the keys: the view turns to look at the face, the pointer comes over the spot and has to land there on that part, the arrow keys set a line or a cut to the half millimetre, and the pencil is dragged, the saw clicked in and stroked at a steady 600 pixels a second, the drill held or cranked, the chisel struck. Moving and turning go through the same steps as the Hand's drag and the R, T, F, arrow, Page and X keys, since a drag in three dimensions cannot be made with a mouse's two; `kerf_place_part` goes further than the keys in one way, turning a part to any angle, not only by 15° steps, but it moves as a hand does and stops against whatever is in the way. What the game says to a player, the hint before the tool goes down and anything it says after, is what the agent is told, in the same words, and where the game says no, the tool answers "Not done:" and why.

Places are in cm on the bench: x from its left to its right, y up from its top, z from its back to its front (the player stands at the front). A spot on a part is a face named by the way it looks (top, front, back, left, right) and cm from the part's box (`from_left_cm`, `from_front_cm`, `from_bottom_cm`). Along a part lying down, lengths are from its left end, the end on the left as the bench is seen from the front (for a part lying front to back, its front end); across it, from its front edge. One action runs at a time, and only while the tab is in front, since the game only moves while it is drawn. Moving the mouse over the bench while the agent works gets in its way.

To try it: at kerf.bekr.uz the tools are there in Chrome 149 and later with nothing to turn on, because the address is registered for Chrome's WebMCP origin trial (the Worker sends the token for the address asked for in an `Origin-Trial` header, from the secret `ORIGIN_TRIALS`, `{"kerf.bekr.uz": "<token>"}`). Anywhere else, such as a copy served from your own machine, WebMCP has to be turned on: `chrome://flags/#enable-webmcp-testing`, or Playwright's Chromium with `--enable-features=WebMCP`. Tests, each through the tools alone, with `PW_ARGS=--enable-features=WebMCP node models/run-pw.mjs <script> <out.json> [address]`:

- `models/webmcp-birdhouse.js`: the Birdhouse plan from rack timber to a glued-up house, 100 of 100, one piece of seven parts each on the plan model's box, pictures from the front, the side and three-quarters
- `models/webmcp-dragon.js`: a Dragon-house front: a 60° gable with a round-arched window pointing up and a lattice of sixteen diamonds behind it, a 60° roof, a sawtooth shingle strip copied into nine rows a side, and a mirrored pair of dragon-headed bargeboards crossing above the ridge set in three calls (eye holes mirrored to 0 mm); a placement into wood stops, and one straight into it is refused; pictures from the front, the side and three-quarters
- `models/webmcp-work.js`: every other tool asked to change the bench, 36 steps, with the game's refusals
- `models/webmcp-play.js`: a cutting board, and the refusals; without `PW_ARGS` it checks that the page has no WebMCP and still starts
- `models/webmcp-more.js`: oak turned front to back with the ryoba, a dowel with the dozuki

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

The toolbar has ten slots (keys 1 to 9, and the minus key for the chisels). Each slot holds one tool at a time; press its key again for the next tool in that slot, or press Tab to open the chest: pick a kind of tool on the left (or press its key), then the tool from its pictures.

| Slot | Tools | What differs |
| --- | --- | --- |
| Measure | Tape measure, sashigane 指矩, Lu Ban ruler 鲁班尺, steel rule, calipers, sliding bevel | The tape's hook catches an edge as a real one does: the edge nearest where the pointer comes onto the part, and the blade runs out the way the pointer then moves. Moved along the part it measures the length from an end; moved across it, the width from a long edge (or the thickness, on a narrow face), and a click across a board's wide face draws a pencil line along it at that width, which the rip saw takes to. It changes direction only when the other way is clearly the greater, and it only hooks an edge it could hang on: not an end butted against another part, not the edge a part stands on. C, or the button under the toolbar, takes the hook to the next edge, where it stays. Like a tape in the hand it does not spring back when the pointer slips off the wood: the hook stays put and the blade reads where the pointer is nearest its line, up to the far end of the part. It goes back in only when the pointer is well away, or on another part. The blade runs along the face by its edge to the pointer. The pointer sets the reading in steps that are a few pixels wide at the size the part is seen, 1 cm from across the bench down to 1 mm close in, and is drawn to a pencil line already on the part and to the lengths on the plan's cut list. For an exact length press Enter, or click the box under the toolbar, type it in centimetres and press Enter: the tape shows where it comes to while you type. ← → move the line a millimetre the way the arrow points (Shift: a centimetre), and the reading they set holds while the hand settles on the button. A click leaves the tape's mark as a carpenter leaves it: a crow's foot, a small V at the edge of the blade with its point on the length, which remembers which end it was measured from. (Round a dowel the pencil goes right round instead.) The line across comes from the pencil and a square, in the Mark slot. While a tool that works to it is in hand, a mark with no line yet carries a small dot so that it can be found from across the bench. On a part with an end sawn at an angle the tape lies down the middle of the wide face, where the plan and the saw reckon lengths; laid along an edge of such a part it also says what its reading comes to along the middle. The label over the tape gives the reading in centimetres, the distance to the other end, and inches. Lengths of timber are shown in centimetres everywhere: the tape, the pencil and the saw across a part, the cut list, the check against the plan and the lesson. The sizes of sections, holes, bits and blades stay in millimetres. The blade is printed in millimetres and sixteenths of an inch (drawn by a shader from the length, so the figure at the case is the reading). The sashigane lies as it is used, its long arm along the edge of the part and its short arm across it, and being a square it draws the line across itself, with the cross on the waste side. The Lu Ban ruler reads the same way and draws a line. The sashigane adds shaku, sun and bu, and the Lu Ban ruler names which of its eight sections the length ends in. The steel rule works as the tape does: pointed along a part it lies on the face with its zero at the end, the label reads at the pointer, and a click leaves a mark against it; it is a metre long. The calipers are brought to a part and their jaws close on it: across a narrow part at its end, lying flat with the scale to the viewer; over a part from the side the pointer is on; in a hole, the small jaws opened across it, with its depth; and on a board that is too wide for the jaws or lies flat, the depth rod stood beside it for its thickness. The label over them gives the reading and the whole part's size. A click holds them on the part while the view is turned; a click again or Esc lets go. They open 15 cm. A measuring tool held over no part says at the pointer how it is used. The bevel gives lean and the angle between two parts |
| Mark | Carpenter's pencil, shirabiki 白引, ink line 墨斗, kebiki 罫引 | Pencil and knife mark across a part along a try square that comes to hand with them: its stock against the edge of the board, its blade across the face. Brought near a mark left by the tape, the square goes to the mark, the click draws the line through it, and the waste side gets a cross. Shift-clicking a line rubs it out, and its mark with it. Their line runs the way you look, as the saw's does: across the part, along it when you look along it, or across an end; C draws the other way. [ and ] set an angle for a line across a board's face (15°, 22.5°, 30° or 45° either way, as a sliding bevel is set): the square is put away, the line is drawn along the bevel through the pointer (or through the tape's mark), and its distance is given along the middle of the board. A saw brought to that line sets itself to its angle. On a sawn or a rounded surface, where no square can be held, the line is drawn along a rule, and it shows there. The ink line and the marking gauge mark along a part, on the face pointed at: a face, an edge, a sawn rim; the gauge across an end too. The ink line is snapped along a dowel, as along a log. The gauge needs a straight face for its fence, so not on a dowel |
| Saw | Hand saw, ryoba 両刃鋸, dozuki 胴付鋸, frame saw 框锯 | Push or pull stroke, kerf of 2, 1, 0.5 or 1.5 mm, speed, and whether its teeth are filed to rip along the grain (ryoba and frame saw; the others rip at half the speed). On a part lying down it takes the pencil line you point at, whichever way it runs, across the grain or along it; away from any line, the line that runs away from you: look along the part to saw along the grain (a board on its edge is resawn thinner, a dowel split), across it to saw across. C holds the other line, whatever is near. A saw takes to a line, not to the tape's bare mark: over a mark with no line it says to square one across first. A saw brought within 14 pixels of a pencil line catches it and sets itself beside the line, and the hint says so and names the piece the line stays on: the wood the blade takes comes off the far side from the end the line was measured from, so the measured piece comes out at its length, along its centre line when the saw is set at an angle (a line drawn freehand loses the wood on the side the pointer is on). Ripping catches a line along the board the same way. A line too near an end to saw to, or one sawn to already (left on the end of a piece, or on the end of the next piece lying against it), is said to be so: the saw no longer slips to the pointer and offers a sliver beside it. A dowel or a board stood on its end is sawn down into its top, as it would be held upright in a vise: the line runs across the end away from you (a board's squared to its sides, and turned with the saw in your hand), the saw comes in near level as on film, and the cut goes down to the first pencil line round the part, or right through: a dowel splits into two half-rounds, a tenon gets its cheek, and Esc leaves the kerf where it has got to, a slot for a wedge. Sawing again in a kerf carries on from its bottom The dozuki's spine stops it 5 cm down: deeper than that it leaves a kerf for a saw with no back. The coping saw, the mawashibiki and the wire saw cut wood up to 5, 8 and 3 cm thick. Held over the wood, the saw draws the cut it will make on every face you can see, across the top and down to its depth, over the saw itself; as it goes down, the part sawn turns pale. |
| Saw, round a shape | Coping saw, mawashibiki 廻し引き, wire saw 钢丝锯 | Mark an outline on a face, then saw round it, right through: a rectangle, a circle, a round or pointed arch, a diamond, or a line drawn by hand that closes on itself or runs from edge to edge. A dowel is marked on the flat laid to its side where you point, and sawn through. What falls out is a part of its own. They differ in speed and in how much the blade takes: 1, 1.5 and 0.5 mm |
| Drill | Cordless drill, brace and bit, kiri 錐, pump drill 舞钻 | The cordless drill runs while the button is held; the others only cut while the mouse moves. Each has its own bit sizes, from 3 to 38 mm. Into a dowel's end, or across its side (through its middle) for a pin A bit wider than the face it goes into, or as wide as a dowel's end, is refused: it would leave no wall. The T-slot cutter's head goes down only a hole as wide as itself. |
| Shape | Sanding block, bench plane, kanna 鉋, Chinese plane 刨子, spokeshave, nankin kanna 南京鉋 | Planes take 0.5 or 1 mm off a face or an edge per pass, and leave different surfaces. On end grain (the end of a board, or the top of a part stood up) a pass takes that much off the length; along a lying dowel it takes a flat off its top. Spokeshaves round over a long corner, 1 or 0.5 mm of radius per pass, up to a full quarter round; along a dowel they take a shaving, and on an end they chamfer its edges. A stroke stays on the face it was set to On the rim of a piece sawn round, the spokeshave and the nankin kanna chamfer its edge. |
| Carve | V-gouge, maru-tō 丸刀, kèdāo 刻刀, wood burner, inscription | Draw on any face to cut a V line, a wide scooped channel or a hairline, or to burn a brown line. Inscription cuts a typed line of words into a face They, and paint and lettering, work the faces the wood came with and a dowel's round, not a surface a saw made. Words that do not fit on the wood are refused. |
| Carve, in the round | Rasp, kiridashi 切出し, wood file 木锉, drawknife | Rub a corner of the wood to take a flat off it. The two corners that leaves can be taken off in turn, and so on until a square block is round. The rasp works 30 mm of an edge at a time, the knife 12 mm, the file 80 mm, and the drawknife the whole length of the edge. On a dowel's side each stroke takes a flat that runs out at its ends, deeper where it is worked again; at a dowel's end, a chamfer The kiridashi pares one facet a stroke. The drawknife is drawn toward you, one shaving a stroke, on a part lying down and longer than 20 cm, along the grain. |
| Join | Wood glue, mallet 木槌, claw hammer and wire nails, gennō 玄能 and wakugi 和釘, bamboo nails 竹钉 | Glue joins a part to what it touches, where faces lie flat against each other or a peg sits in its hole: not where they touch along a line. The mallet drives home a part that sits in a mortise, a notch or a hole of another, so the two hold with no glue, and knocks a joined part loose again. A nail goes through one part into whatever lies behind it: round steel heads, square forged heads, or bamboo pegs driven flush |
| Chisel (the minus key) | Bench chisel, nomi 鑿, záo 凿 | Drag out a rectangle on a face and chop it down to a depth stop, one mallet blow at a time: 2, 4 or 3 mm a blow. Square, leaning at the saw's angles, or flared 1 in 6 as a dovetail. Run it out over an edge for a notch, a lap or the cheek of a tenon. On a dowel, into its end, or into its side on the flat laid to it where you point |
| Finish | Finishing brush, flat brush, round brush, liner, máobǐ 毛笔, hake 刷毛 | The finishing brush does a whole part or one face. The others paint freehand in any colour: broad, pointed, hair-thin, an ink brush whose line swells as you slow down, and a wide wash brush that builds up in layers |

## Controls in the workshop

| Action | Input |
| --- | --- |
| Pull timber | Press 0 or click Timber on the toolbar to open the rack: pick pine, oak or walnut, then click a size (1200 mm lengths), from a 6 × 20 lath to a 100 × 100 carving block. Shift-click pulls several without closing it |
| Slide a part | Hand: drag. Parts are solid and stop against each other, and climb onto anything up to 40 mm high |
| Pick up a joined piece | Hand: double-click it, then drag. The second press of the double-click can carry it off at once. One click on a joined piece selects only the part under the pointer, and a drag from it turns the view about that spot. A piece stays picked up until something else is clicked |
| Lift a part and leave it in the air | Hand: Shift-drag, or Page Up and Page Down |
| Take one part out of a joined piece | With the Hand, click the part once and press U, or the button "Knock this part loose" above the toolbar; a click on it with the mallet does the same. A dowel then comes out when it is dragged along its hole |
| Take back the last thing done | Cmd+Z (Ctrl+Z), or the Undo button at the top right; as many as sixty steps. Shift+Cmd+Z, Ctrl+Y or Redo does it again. One drag, one cut, one drilled hole, one recess, one stroke of paint is one step, and clearing the bench is one too |
| Turn a part, or lay it down | With the Hand and a part picked out, the buttons above the toolbar lay it over to the left or the right, toward you or away, as you are looking at it: a quarter turn, 15° with Shift. R, T, F do the same about each axis of the bench. A joined piece has to be picked up whole first (double-click, or the button that is offered) |
| Hold a tool your own way | , and . turn the tool in your hand about the face it is on, 15° at a time; Shift with them (< and >) tips it toward you or away. The same as buttons under Hold. Each tool keeps its own hold; As it comes puts it back. It changes how the tool is held, not what it cuts |
| Drop, glue, drive a joint home, knock loose, scrap | X, G, J, U, Delete |
| Make another of the selected part, or of the whole joined piece | N |
| Nudge the selected part | Arrows 1 mm, 10 mm with Shift |
| What the tool in hand will do, or why it cannot | Said in plain words in the bar just above the tool's options, never at the pointer: it wraps rather than run off the window, and keeps clear of the part and its cut line |
| Saw angle, drill bit, gauge distance, nail length | [ and ] |
| Depth stop of the chisel | [ and ], 1 mm at a time, 5 mm with Shift. The buttons ⅓, ½ and Through set it from the thickness of the selected part |
| Square recess or dovetail; next ready shape of the fret saw | C |
| Leave a recess at the depth it has reached, give up an outline, pull a nail that is only started | Esc |
| Saw the other line: across the grain or along it | C, with a saw |
| Mark the other way: across the part, along it, or the other way across its end | C, with the pencil or the knife; Shift-C puts the square on the other side of the line |
| Mark a line across at an angle | [ and ] with the pencil or the knife, on a board's face |
| Finish a whole part or one face | C, with the finishing brush |
| Brush, gouge or letter size | [ and ] |
| Move a line or the blade by 0.5 mm | Left and Right arrows |
| Turn the view | Drag empty space with the left button, right-drag or middle-drag, Alt-drag anywhere (over parts too), the view ball at the top right, or Q and E. It turns about whatever is under the pointer; from empty space, about the selected piece or else everything on the bench |
| Look from the front, right, top, back or left | Click F, R, T, B or L on the view ball |
| Slide the view | Any of the drags above with Shift held, or W A S D |
| Zoom | Scroll, with a wheel or two fingers on a trackpad, toward the pointer, down to 8 cm from the wood. A pinch and Ctrl-middle-drag zoom too |
| Turn the view with two fingers on a trackpad | Click the button under the view ball so that it reads “Scroll: turns the view”. Pinch then zooms, and Shift with two fingers slides the view. Click it again to have scrolling zoom |
| Turn what is in hand with two fingers | Hold Option (Alt) and move two fingers on a trackpad. With a tool in hand, side to side turns it in the hand and up and down tips it, smoothly, as , . < > do in steps. With the Hand and a piece picked out, side to side spins it and up and down lays it toward or away from you, 15° at a time. One gesture moves one way only, decided by its first few pixels; it is one step for undo |
| Look closely at a part, or see the whole bench | Z, H |
| Show or hide the plan model | V |

Parts snap face to face when they come within 7 mm, and a dowel dragged over a hole of its own diameter seats itself at the bottom of the hole and stays there until it is pulled out along the hole: lifted out of a hole in a top face, dragged out of one in a side. Anything not held up falls. Glue joins a part to everything it touches, and glued parts then move and turn as one piece. The glue shows: a white bead is squeezed out along every seam it holds and round a dowel where it enters its hole, and over eighteen seconds it dries to a thin pale line that stays, so what is glued can be told from what is only driven home. A joint that was driven home can be glued afterwards. Knocking a part loose breaks its glue lines. The saw will not start a cut if another part lies across the line. "Check against plan" measures the parts on the bench against the cut list; it does not judge how they are assembled.

### Solid wood

A part's solid shape is the shape that is seen (`04-solid.js`, `05-parts.js`). Every cut, every drilled hole and every corner a rasp or a plane has rounded is in it, and a dowel is round: a 16- or 24-sided bar lying just inside the true circle. So a Ø10 dowel drops into a Ø38 hole and stands on its floor, a peg lies in the middle of a hole of its own size with no play to speak of, a stick goes through any hole wide enough for it, and nothing goes deeper than a hole is drilled.

- **Come apart.** When cuts and holes between them sever a part, it becomes as many parts as it is in pieces, at the last blow of the chisel or as the bit comes out. A bench kept before holes were solid is looked over once as it is opened.
- **Pegs find their holes.** A fit with no play cannot be made by eye, so the hand is helped: a dowel brought to a hole of its own size is set on its line, a part with holes brought over pegs standing ready for them is set on theirs, and a peg that is in one part and comes to the next draws that part onto its own line if it is within 1.5 mm and free to move, as a drawbored peg does.
- **Weight** (`05b-rest.js`). A piece that is let go comes to rest on faces: its own that look down, on others' that look up. If the middle of its weight is not over them it does not stay: it goes the way its weight hangs until it is off, and drops. A face lying on top of it further back holds that end down, so a tenon in a mortise carries a rail that sticks out. A piece lying on nothing flat (an edge on the flank of a dowel, a mitre on a mitre) goes downhill if a little way to the side lets it lower; a peg in its hole can go nowhere and stays. The piece keeps the way it was turned: a board that would tip over an edge and end up leaning comes down flat beside it.
- **Held in the hand.** A part lifted with Shift stays where it is left, whatever is or is not under it, until it is dropped with X.

## Joints

A part that has been chiselled, pierced, drilled or rasped is real wood with real hollows, and parts collide by their true shapes. A tenon goes into a mortise that is big enough for it and stops against one that is half a millimetre too small.

| To make | Do this |
|---|---|
| A mortise | Chisel: drag a rectangle on a face, set the depth stop, strike until it is reached |
| A tenon | Chisel: at the end of the part, drag from the end to the shoulder line and out over both edges, stop at the depth of the cheek. Turn the part over and do the other cheek |
| A half lap, a cross lap, a housing | Chisel: a recess that runs out over the edges, half the thickness deep. Lean it for timbers that cross at an angle |
| A dovetail lap | Chisel with C pressed: the recess is narrow where it meets the edge and wider inside. On the tail, cut the two waste pieces the same way, starting at the end of the beam |
| A window, a door, a lattice, a profile | Fret saw: a ready shape, or a line drawn by hand |
| A pinned joint | Drill through the assembled joint (the bit goes on from one part into the next), push a dowel through, then drive it home with the mallet. While the dowel is through, the parts cannot be lifted apart or turned out of the joint, only slid along the dowel: knock the dowel loose and slide it out first |
| A peg trimmed flush | Point any hand saw at a dowel that stands proud of the face its hole is in, and saw: it is cut off level with that face, whether or not it is joined, and the offcut falls away |
| A figure in the round | Saw its outline from the side and again from above with a fret saw, then take the corners off with rasp and knife |

To put a joint together, hold the part over its place: its cheeks snap to the walls of the mortise when they come within 7 mm, and when it is let go it drops in as far as its shoulders. Then J, or a click with the mallet, drives it home.

## What is modelled

- The saw removes a 2 mm kerf, so the blade has to sit on the waste side of the line.
- Sawing too fast makes the blade bind and wander, and the cut ends up out of square. Oak and walnut cut more slowly than pine.
- The grain runs continuously through a board and its offcut.
- A cut part is kept as its timber and the list of cuts made in it. From these the game works out a set of convex cells, which give both the mesh and the collisions. Drilled holes in boards are real holes; a bit that comes out of one part goes on into the part behind it.
- A part cut right through becomes two parts, and a part that has lost wood all round is measured again at its real size.
- Each leg sits as deep as its socket, so the stool's leg lengths are the cut lengths minus the socket depths. The seat is 32 mm thick, and a bit held too long breaks through its face.
- A pencil scribble shows where the seat has been sanded. Pencil left on the seat stays under the finish.
- The stool rests on three feet. The fourth foot's gap is the wobble, and the test rocks the stool across the diagonal of its two longest legs.

## Not done yet

- The tools' wear is generic: aged maps shared by all, rust and grime placed by noise and baked into the vertices, dents and marks on a dozen of them. No tool has a texture or a history of its own, and forty of the 52 are still close to new. The teeth of the rasp and the file, the windings of rattan and all bristles are maps on smooth shapes.
- The models have been looked at only in pictures taken by scripts (Blender's renders, and the game in a headless Chrome), not on a screen during play.
- The straight saws cut across a part at up to 45°, or along it. A bevel through the thickness of a board cannot be sawn.
- The fret saws cut straight through, square to the face. There is no curved cut that stops part-way, and a recess is always a four-sided shape with a flat floor.
- The chisel cuts square, leaning or dovetailed recesses. A sloping floor, such as the seat of a rafter, cannot be cut. On a dowel's side a recess has a flat floor laid square to where it was pointed at; a dowel with a flat along it deeper than 1.5 mm is made a shaped piece (a "board" with round sides) and no longer seats in a hole.
- A rasp takes a flat off a corner, so a carved shape is made of small flats. There is no gouge that hollows a surface, and no smoothing of the flats into one curve.
- A carved line from the gouges is still shaded to look cut, in the colour of the timber, on a surface that stays flat. It is kept apart from paint, so sanding takes paint and scorch marks off quickly and wears a groove down only slowly. Under an oil or a stain it stays the colour of bare wood.
- Paint and carving sit on the flat outside faces of the timber. The floor of a recess, the wall of an opening, a rounded corner and a rasped flat cannot be painted. Mitred ends cannot be painted.
- Pencil lines lie on the faces the part had when it was stock, and on a corner eased since: wood cut away takes its line with it, and a face laid bare by a cut carries none. They are left out of an exported model.
- A hole in the end of a dowel is solid wood's hole to anything put into it, but is still drawn as a dark disc on the surface, in the game and in an exported model.
- A part that is already inside another (a bench saved by an earlier version may hold one) does not move further through the wood: it goes only to a place where it is clear, so drag it well out or lift it with Shift. Parts that merely touch are set 0.2 mm apart at most when a bench is opened, because the numbers written down are rounded.
- Nothing ever leans or lies tilted of itself. A board with its weight off its support comes down flat beside it, where a real one would tip and end up propped against the edge; and a piece standing on the bench itself never topples, however top-heavy.
- What lies on a part does not ride along when that part is dragged: it stays in the air until the mouse is let go, and then drops.
- There is no friction: a roof board that is not joined slides down its rafters, and a piece on a slope goes to the bottom of it.
- The weight of a piece takes every timber to be as heavy as every other.
- Glue holds where the wood of two parts comes within half a millimetre, measured on their real shapes, not the boxes round them, so two halves of a board with a slot between are not glued however their outlines interlock. A bead is drawn only where two flat faces lie against each other or a dowel sits in a hole of its own size: a curved face glued to another shows none, and a copy made with N has no glue lines.
- Undo keeps the bench, not the view, the tool in hand or how a tool is held; and it starts afresh when the page is loaded again.
- Tools are not solid. A tool follows the pointer and is laid against the face pointed at, but a long one can pass through a part beside it.
- Turning the view, a tool or a piece with two fingers on a trackpad was tested with made-up scroll events, not on a trackpad: how fast it turns, and whether the coasting after the fingers lift adds a 15° click to a piece, is still to be felt. A two-finger twist cannot be used: Chrome gives a page no such gesture.
- Faces of joints snap to each other only when they lie square to the bench. A rafter at 60° has to be placed by eye and by the arrow keys.
- Knocking one part out of a joined piece leaves the rest joined, even when that part was all that held two of them together.
- A nail holds whatever its shank passes through, with no regard for how close it is to an edge. Wood never splits.
- Stroke direction is the only difference between pushing and pulling a plane; the planes differ in how much they take per pass.
- The plan check covers the cut list only, not hole positions, joints or the assembly. No plan in the gallery asks for a joint.
- The two examples are made by a script, from the same cuts the tools make. Nobody has built the house by hand with the mouse.
- The sound mix and the pacing of sawing, drilling, chopping and sanding have not been tuned on real hardware, and the game has not been played by anyone but its test scripts.
