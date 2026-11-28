# Draft: three.js forum, Showcase

Not posted. Before posting:

- Make `github.com/bitooz/kerf` public first. Until then the code link below leads to a 404.
- Upload `docs/media/kerf-demo.mp4` into the post where it says so: Discourse plays an uploaded MP4 inline. Or use `docs/media/kerf-demo.gif`, about 30 s long.
- Add `docs/media/agent-dragon-birdhouse.jpg` where it says so.
- Category **Showcase**. Possible tags: `webgl`, `game`, `ai`.
- Check the numbers against the game as it stands on the day: 50 tools in the chest, 52 models, 25 WebMCP tools, 13 plans, three.js r128.

---

**Title:** Kerf: a hand-tool woodworking bench in three.js that AI agents can play too (WebMCP)

---

[upload docs/media/kerf-demo.mp4 here]

Hi all! Kerf is a woodworking bench in the browser. You pull a board from the timber rack, mark it with a pencil against a steel rule, saw to the line, plane, chisel, drill, fret-cut, glue and nail, and every cut stays in the wood: the saw takes a 2 mm kerf, a hole goes as deep as you drilled it, and a part cut right through becomes two parts.

There is a short lesson that builds a four-legged stool and grades it against the plan, wobble included. After that comes an open workshop with 50 Western, Japanese and Chinese hand tools, 13 plans (from a cutting board to a chair and a table) and free build. You can share a bench as a link, or export it as GLB, OBJ or FBX.

**Play:** https://kerf.bekr.uz (desktop browser)
**Code (MIT):** https://github.com/bitooz/kerf

### Agents can play it too

Where the browser exposes WebMCP (`document.modelContext`), the page registers 25 tools. kerf.bekr.uz is registered for Chrome's WebMCP origin trial, so in Chrome 149 and later they are there with no flag to turn on. The tools are: take timber, mark a line, saw, drill, fret-cut a shape, place, copy or mirror a part, glue, nail, look at the bench, undo. They go through the same pointer, the same solid wood and the same rules as a player. A saw the game could not put on the part says so (`Not done: The pointer does not land on part 1 there.`), and the agent has to read the reply and try again.

The video opens on what comes out of `models/webmcp-dragon.js`, a build an AI agent wrote, and then shows it being run call by call through those tools: a gable with a 60° point and an arched window, a lattice of sixteen diamonds, a sawtooth shingle strip copied into rows, and two mirrored bargeboards with dragon heads, all cut with the coping saw. The lesson by hand comes after. In a longer session an AI agent built this whole birdhouse with those tools alone, 36 parts, sawn, fret-cut, drilled, placed and glued:

[upload docs/media/agent-dragon-birdhouse.jpg here]

### The three.js side

- **Solid wood as convex cells.** A part is its stock plus the list of cuts made in it. From those the game works out a set of convex cells, which give both the mesh and the collisions. So mortises, tenons, fret-cut openings and drilled holes are real geometry, a dowel drops into a hole wide enough for it, and parts rest on each other's real shapes, not on their boxes.
- **Wood grain** is drawn on a canvas and runs continuously through a board and its offcut.
- **Tools.** The 52 tool models are made in Blender from Python: one short function per tool, built from real measurements, with wear, dents and makers' marks. Together they are about 214,000 triangles, quantized and delta-encoded into a 1.57 MB pack. Steel and brass reflect a small workshop environment map drawn once from a few lit panels.
- **Sound** is synthesised with Web Audio; there are no sound files.
- **Plain and old-fashioned:** three.js r128 from cdnjs, plain scripts and no bundler, so `public/index.html` opens straight from the folder. Online, a build script folds everything into one page served by a Cloudflare Worker.

It has been tested mostly by scripts in headless Chrome, so I'd love to hear how it runs on your machine. I'd also like to know what feels wrong at the bench, and what you'd want an agent to build.
