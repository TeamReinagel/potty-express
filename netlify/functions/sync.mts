import { createHash } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { follow } from "../lib/follow.mts";
import { remind } from "../lib/remind.mts";

// Family sharing. Each phone writes only its own blob (its full copy), and phones
// merge each other's copies themselves, so two phones saving at once can't clobber
// each other. The family code is the only key, and only its hash is stored.
const MAX_STATE = 450_000;
const MAX_DEVICES = 12;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const no = (status: number, error: string) => Response.json({ error }, { status });

export default async (req: Request) => {
  // These live here so they share one rate limit rule (projects only get a few).
  const { pathname } = new URL(req.url);
  if (pathname === "/api/follow") return follow(req);
  if (pathname === "/api/remind") return remind(req);
  const text = await req.text();
  if (text.length > MAX_STATE + 1000) return no(413, "too_big");
  let body: any;
  try { body = JSON.parse(text); } catch { return no(400, "bad_json"); }
  const { code, device, state, seen, join, close } = body ?? {};
  if (typeof code !== "string" || !/^[a-z2-9]{20}$/.test(code)) return no(400, "bad_code");
  if (typeof device !== "string" || !/^[a-z0-9]{8,24}$/.test(device)) return no(400, "bad_device");

  const store = getStore({ name: "families", consistency: "strong" });
  const room = sha(code);
  if (await store.get(`closed/${room}`)) return no(410, "closed");

  const prefix = `rooms/${room}/`;
  const mine = prefix + device;
  let { blobs } = await store.list({ prefix });

  if (close) {
    await store.set(`closed/${room}`, "1");
    await Promise.all(blobs.map((b) => store.delete(b.key)));
    return Response.json({ ok: true });
  }
  if (join && blobs.length === 0) return no(404, "not_found");

  if (state && typeof state === "object") {
    if (blobs.length >= MAX_DEVICES && !blobs.some((b) => b.key === mine)) return no(409, "full");
    await store.setJSON(mine, state);
  }
  const others = blobs.filter((b) => b.key !== mine);
  const tag = sha(others.map((b) => b.key + b.etag).sort().join());
  if (tag === seen) return Response.json({ tag, same: true });
  const states = (await Promise.all(others.map((b) => store.get(b.key, { type: "json" })))).filter(Boolean);
  return Response.json({ tag, states });
};

export const config = {
  path: ["/api/sync", "/api/follow", "/api/remind"],
  method: "POST",
  rateLimit: { windowLimit: 120, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
