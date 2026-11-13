// Measure Twice: the page itself, a small shelf where shared benches are kept so that a link can be short,
// and a second shelf where each browser's own bench is backed up as it is worked on.
import html from "../dist/index.html";   // made by build.mjs from the files in public/

const MAX = 2 * 1024 * 1024;           // bytes in one shared bench
const LINKS_A_DAY = 100;               // new links a day, everybody together
const BYTES_A_DAY = 40 * 1024 * 1024;  // and their weight together
const KEPT_FOR = 365 * 24 * 60 * 60;   // a link works for a year
const ABC = "abcdefghjkmnpqrstuvwxyz23456789";
const SAVE_MAX = 6 * 1024 * 1024;      // bytes in one backup: a bench heavy with carving passes what a link carries
const SAVES_A_DAY = 20000;             // backups a day, everybody together
const TALLY_EVERY = 20;                // the day's count of them is written once in this many, to spare KV writes
const hex = async text => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, "0")).join("");
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/share" && request.method === "POST") {
      const from = request.headers.get("origin"), size = Number(request.headers.get("content-length"));
      if (from && from !== url.origin) return json({ error: "links are made from the game itself" }, 403);
      if (!(size > 0)) return json({ error: "nothing was sent" }, 411);
      if (size > MAX) return json({ error: "that bench is too large for a link" }, 413);
      const bytes = new Uint8Array(await request.arrayBuffer());
      if (bytes.length > MAX) return json({ error: "that bench is too large for a link" }, 413);
      if (bytes.length < 20 || !((bytes[0] === 0x1f && bytes[1] === 0x8b) || bytes[0] === 0x7b)) return json({ error: "that is not a bench" }, 400);

      // The day's tally is written before the bench. KV takes one write a second to a key, so this is also what stops a flood.
      const day = "day:" + new Date().toISOString().slice(0, 10);
      const [links, weight] = ((await env.BENCHES.get(day)) || "0,0").split(",").map(Number);
      if (links >= LINKS_A_DAY || weight + bytes.length > BYTES_A_DAY) return json({ error: "the shop has made all of today's links. Try again tomorrow, or save a project file" }, 429);
      try { await env.BENCHES.put(day, (links + 1) + "," + (weight + bytes.length), { expirationTtl: 2 * 24 * 60 * 60 }); }
      catch (e) { return json({ error: "the shop is busy. Try again in a moment" }, 429); }

      let id = ""; for (const x of crypto.getRandomValues(new Uint8Array(8))) id += ABC[x % ABC.length];
      await env.BENCHES.put("b:" + id, bytes, { expirationTtl: KEPT_FOR });
      return json({ id });
    }

    const one = /^\/api\/share\/([a-z0-9]{6,16})$/.exec(url.pathname);
    if (one && request.method === "GET") {
      const bench = await env.BENCHES.get("b:" + one[1], "arrayBuffer");
      return bench ? new Response(bench, { headers: { "content-type": "application/octet-stream", "cache-control": "public, max-age=86400" } }) : json({ error: "no such bench" }, 404);
    }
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

    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
  }
};
