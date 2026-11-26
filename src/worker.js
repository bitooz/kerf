// Kerf (first called Measure Twice, which is still the name of the Worker and of its storage): the page itself, a small shelf where shared benches are kept so that a link can be short,
// and a second shelf where each browser's own bench is backed up as it is worked on.
import html from "../dist/index.html";   // made by build.mjs from the files in public/
import picture from "../public/preview.jpg";   // the picture that goes with a link to the game itself

const MAX = 2 * 1024 * 1024;           // bytes in one shared bench
const LINKS_A_DAY = 100;               // new links a day, everybody together
const BYTES_A_DAY = 40 * 1024 * 1024;  // and their weight together
const KEPT_FOR = 365 * 24 * 60 * 60;   // a link works for a year
const ABC = "abcdefghjkmnpqrstuvwxyz23456789";
const PIC_MAX = 400 * 1024;             // bytes in the picture that shows where a link is posted
const SAVE_MAX = 6 * 1024 * 1024;      // bytes in one backup: a bench heavy with carving passes what a link carries
const SAVES_A_DAY = 20000;             // backups a day, everybody together
const TALLY_EVERY = 20;                // the day's count of them is written once in this many, to spare KV writes
const hex = async text => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, "0")).join("");
// What a link looks like where it is posted: a title, a line of words and a picture, written into the head of the page.
// The places that show such cards read the page as it is sent and run none of its script, which is why the Worker has to do this.
const [HEAD, REST] = html.includes("<!--share-->") ? html.split("<!--share-->") : [html, ""];
const esc = text => String(text).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const card = (at, title, words, image) => [
  ["name", "description", words], ["property", "og:type", "website"], ["property", "og:site_name", "Kerf"], ["property", "og:url", at], ["property", "og:title", title], ["property", "og:description", words],
  ["property", "og:image", image], ["property", "og:image:type", "image/jpeg"], ["property", "og:image:width", "1200"], ["property", "og:image:height", "630"],
  ["name", "twitter:card", "summary_large_image"], ["name", "twitter:title", title], ["name", "twitter:description", words], ["name", "twitter:image", image]]
  .map(([kind, key, value]) => `<meta ${kind}="${key}" content="${esc(value)}">`).join("\n");
// The page's WebMCP tools (public/js/14-webmcp.js) are there in every Chrome only on an address that has joined Chrome's WebMCP origin trial. A trial token is made for one
// origin, so the Worker sends the one for the address asked for, if it has one: ORIGIN_TRIALS, a secret holding {"kerf.bekr.uz": "<token>", ...}. Without it no header goes,
// and the tools are there only in a browser that has WebMCP turned on by itself.
const trialFor = (env, host) => { try { return env.ORIGIN_TRIALS ? JSON.parse(env.ORIGIN_TRIALS)[host] || "" : ""; } catch (e) { return ""; } };
const page = (meta, trial) => new Response(HEAD + meta + REST, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300", ...(trial ? { "origin-trial": trial } : {}) } });
const jpeg = (bytes, age) => new Response(bytes, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=" + age } });
const ABOUT = "A workbench in your browser. Saw, chisel, carve and join full-size timber with Western, Japanese and Chinese hand tools.";
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/share" && request.method === "POST") {
      const from = request.headers.get("origin"), size = Number(request.headers.get("content-length"));
      if (from && from !== url.origin) return json({ error: "links are made from the game itself" }, 403);
      if (!(size > 0)) return json({ error: "nothing was sent" }, 411);
      // The bench comes alone, as it always did, or as a form: the bench, a picture of it, a name for it and the number of its parts.
      const form = (request.headers.get("content-type") || "").startsWith("multipart/form-data");
      if (size > MAX + (form ? PIC_MAX + 8192 : 0)) return json({ error: "that bench is too large for a link" }, 413);
      let bytes, pic = null, about = {};
      if (form) {
        let sent; try { sent = await request.formData(); } catch (e) { return json({ error: "that is not a bench" }, 400); }
        const bench = sent.get("bench"), image = sent.get("image"), name = sent.get("name"), n = Number(sent.get("n"));
        if (!bench || typeof bench === "string") return json({ error: "that is not a bench" }, 400);
        bytes = new Uint8Array(await bench.arrayBuffer());
        if (image && typeof image !== "string" && image.size <= PIC_MAX) { const p = new Uint8Array(await image.arrayBuffer()); if (p.length > 1000 && p[0] === 0xff && p[1] === 0xd8 && p[2] === 0xff) pic = p; }
        if (typeof name === "string" && name.trim()) about.name = name.trim().slice(0, 60);
        if (n > 0 && n < 100000) about.n = Math.round(n);
      } else bytes = new Uint8Array(await request.arrayBuffer());
      if (bytes.length > MAX) return json({ error: "that bench is too large for a link" }, 413);
      if (bytes.length < 20 || !((bytes[0] === 0x1f && bytes[1] === 0x8b) || bytes[0] === 0x7b)) return json({ error: "that is not a bench" }, 400);

      // The day's tally is written before the bench. KV takes one write a second to a key, so this is also what stops a flood.
      const day = "day:" + new Date().toISOString().slice(0, 10);
      const [links, weight] = ((await env.BENCHES.get(day)) || "0,0").split(",").map(Number);
      const heavy = bytes.length + (pic ? pic.length : 0);
      if (links >= LINKS_A_DAY || weight + heavy > BYTES_A_DAY) return json({ error: "the shop has made all of today's links. Try again tomorrow, or save a project file" }, 429);
      try { await env.BENCHES.put(day, (links + 1) + "," + (weight + heavy), { expirationTtl: 2 * 24 * 60 * 60 }); }
      catch (e) { return json({ error: "the shop is busy. Try again in a moment" }, 429); }

      let id = ""; for (const x of crypto.getRandomValues(new Uint8Array(8))) id += ABC[x % ABC.length];
      if (pic) { try { await env.BENCHES.put("i:" + id, pic, { expirationTtl: KEPT_FOR }); about.pic = 1; } catch (e) {} }   // a link without its picture is still a link
      await env.BENCHES.put("b:" + id, bytes, { expirationTtl: KEPT_FOR, metadata: about });
      return json({ id });
    }

    const one = /^\/api\/share\/([a-z0-9]{6,16})$/.exec(url.pathname);
    if (one && request.method === "GET") {
      const bench = await env.BENCHES.get("b:" + one[1], "arrayBuffer");
      return bench ? new Response(bench, { headers: { "content-type": "application/octet-stream", "cache-control": "public, max-age=86400" } }) : json({ error: "no such bench" }, 404);
    }
    // The picture of a shared bench. A link that has none, or is gone, gets the picture of the game.
    const shot = /^\/api\/share\/([a-z0-9]{6,16})\/image(\.jpg)?$/.exec(url.pathname);
    if (shot && request.method === "GET") { const kept = await env.BENCHES.get("i:" + shot[1], "arrayBuffer"); return kept ? jpeg(kept, 7 * 86400) : jpeg(picture, 3600); }
    if (url.pathname === "/preview.jpg" && request.method === "GET") return jpeg(picture, 86400);
    // A browser's own bench, backed up under a key that only that browser holds. The key is never stored: the copy is filed under its hash.
    if (url.pathname === "/api/bench" && ["GET", "PUT", "DELETE"].includes(request.method)) {
      if (!env.SAVES) return json({ error: "this copy of the game keeps no backups" }, 503);
      const from = request.headers.get("origin"), key = request.headers.get("x-bench-key") || "";
      if (from && from !== url.origin) return json({ error: "backups are made from the game itself" }, 403);
      if (!/^[a-z0-9]{32,64}$/.test(key)) return json({ error: "no key" }, 400);
      const name = "d/" + await hex(key);

      if (request.method === "GET") {
        const kept = await env.SAVES.get(name);
        return kept ? new Response(kept.body, { headers: { "content-type": "application/octet-stream", "cache-control": "no-store", "x-bench-time": String(kept.uploaded.getTime()) } }) : json({ error: "nothing kept" }, 404);
      }
      if (request.method === "DELETE") { await env.SAVES.delete(name); return json({ gone: true }); }

      const size = Number(request.headers.get("content-length"));
      if (!(size > 0)) return json({ error: "nothing was sent" }, 411);
      if (size > SAVE_MAX) return json({ error: "that bench is too large to back up" }, 413);
      if (env.SAVE_RATE) { const who = request.headers.get("cf-connecting-ip") || "nobody"; if (!(await env.SAVE_RATE.limit({ key: who })).success) return json({ error: "too many backups at once" }, 429); }
      const bytes = new Uint8Array(await request.arrayBuffer());
      if (bytes.length > SAVE_MAX) return json({ error: "that bench is too large to back up" }, 413);
      if (bytes.length < 20 || !((bytes[0] === 0x1f && bytes[1] === 0x8b) || bytes[0] === 0x7b)) return json({ error: "that is not a bench" }, 400);

      // The day's count is read every time and written one time in TALLY_EVERY, so that it costs little and still stops a flood.
      const day = "saves:" + new Date().toISOString().slice(0, 10), done = Number(await env.BENCHES.get(day)) || 0;
      if (done >= SAVES_A_DAY) return json({ error: "the shop has taken all of today's backups" }, 429);
      if (Math.random() * TALLY_EVERY < 1) { try { await env.BENCHES.put(day, String(done + TALLY_EVERY), { expirationTtl: 2 * 24 * 60 * 60 }); } catch (e) {} }

      const kept = await env.SAVES.put(name, bytes);
      return json({ time: kept.uploaded.getTime() });
    }
    if (url.pathname.startsWith("/api/")) return json({ error: "not found" }, 404);

    // A link to a shared bench: the same page, with a card of its own. The page reads the address and opens the bench.
    const link = /^\/s\/([a-z0-9]{6,16})$/.exec(url.pathname);
    if (link) {
      let about = null; try { const kept = await env.BENCHES.getWithMetadata("b:" + link[1], "stream"); if (kept.value) { about = kept.metadata || {}; kept.value.cancel(); } } catch (e) {}
      if (about) {
        const parts = about.n ? about.n + (about.n === 1 ? " part" : " parts") + " on the bench. " : "";
        return page(card(url.origin + url.pathname, about.name ? about.name + " · Kerf" : "A piece from the bench · Kerf", parts + "Open it to get a copy of your own, and change what you like.", url.origin + "/api/share/" + link[1] + "/image.jpg"), trialFor(env, url.hostname));
      }
    }
    return page(card(url.origin + "/", "Kerf: a woodworking bench in your browser", ABOUT, url.origin + "/preview.jpg"), trialFor(env, url.hostname));
  }
};
