// Measure Twice: the page itself, and a small shelf where shared benches are kept so that a link can be short.
import html from "../public/index.html";

const MAX = 2 * 1024 * 1024;           // bytes in one shared bench
const LINKS_A_DAY = 100;               // new links a day, everybody together
const BYTES_A_DAY = 40 * 1024 * 1024;  // and their weight together
const KEPT_FOR = 365 * 24 * 60 * 60;   // a link works for a year
const ABC = "abcdefghjkmnpqrstuvwxyz23456789";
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
    if (url.pathname.startsWith("/api/")) return json({ error: "not found" }, 404);

    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
  }
};
