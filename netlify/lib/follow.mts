import { createHash, randomUUID } from "node:crypto";
import { getStore } from "@netlify/blobs";

// The follow link. A family phone publishes a small summary (never the log itself)
// under a view code. The view code can read that summary and send a cheer, nothing
// else. Publishing, collecting cheers and closing need the separate host key, which
// is never part of the link.
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const no = (status: number, error: string) => Response.json({ error }, { status });
const CODE = /^[a-z2-9]{20}$/;
const store = () => getStore({ name: "follow", consistency: "strong" });
const MAX_MAIL = 100;
export const CHEERS = ["toot", "star", "five", "heart"];

export async function readBody(req: Request, max: number) {
  const text = await req.text();
  if (text.length > max) return no(413, "too_big");
  try {
    const body = JSON.parse(text);
    if (body && typeof body === "object") return body;
  } catch { /* falls through */ }
  return no(400, "bad_json");
}

/** Read the summary: needs only the view code. */
async function look(view: string, seen: unknown) {
  const s = store(), id = sha(view);
  const snap: any = await s.get(`snap/${id}`, { type: "json" });
  if (!snap) return (await s.get(`closed/${id}`)) ? no(410, "closed") : no(404, "not_found");
  if (snap.at === seen) return Response.json({ same: true });
  return Response.json({ at: snap.at, data: snap.data });
}

async function host(b: any) {
  if (typeof b.key !== "string" || !CODE.test(b.key) || b.key === b.view) return no(400, "bad_key");
  const s = store(), id = sha(b.view), key = sha(b.key);
  if (await s.get(`closed/${id}`)) return no(410, "closed");
  let owner = await s.get(`owner/${id}`);
  if (owner === null) {
    if (!b.data) return no(404, "not_found");
    await s.set(`owner/${id}`, key, { onlyIfNew: true });
    owner = await s.get(`owner/${id}`);
  }
  if (owner !== key) return no(403, "not_yours");

  const prefix = `mail/${id}/`;
  if (b.op === "close") {
    await s.set(`closed/${id}`, "1");
    const { blobs } = await s.list({ prefix });
    await Promise.all([`snap/${id}`, `owner/${id}`, ...blobs.map((x) => x.key)].map((k) => s.delete(k)));
    return Response.json({ ok: true });
  }
  if (b.data && typeof b.data === "object") await s.setJSON(`snap/${id}`, { at: Date.now(), data: b.data });
  if (Array.isArray(b.got)) {
    const ids = b.got.slice(0, MAX_MAIL).filter((x: unknown) => typeof x === "string" && /^[a-z0-9-]{1,40}$/.test(x));
    await Promise.all(ids.map((x: string) => s.delete(prefix + x)));
  }
  const { blobs } = await s.list({ prefix });
  const mail = (await Promise.all(blobs.slice(0, MAX_MAIL).map((x) => s.get(x.key, { type: "json" })))).filter(Boolean);
  return Response.json({ mail });
}

export async function follow(req: Request) {
  const b = await readBody(req, 20_000);
  if (b instanceof Response) return b;
  if (typeof b.view !== "string" || !CODE.test(b.view)) return no(400, "bad_code");
  if (b.op === "look") return look(b.view, b.seen);
  if (b.op === "host" || b.op === "close") return host(b);
  return no(400, "bad_op");
}

export async function cheer(req: Request) {
  const b = await readBody(req, 3_000);
  if (b instanceof Response) return b;
  if (typeof b.view !== "string" || !CODE.test(b.view)) return no(400, "bad_code");
  const text = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
  const from = text(b.from, 40), msg = text(b.msg, 200);
  if (!from || !CHEERS.includes(b.kind)) return no(400, "bad_cheer");
  const s = store(), id = sha(b.view);
  const snap: any = await s.get(`snap/${id}`, { type: "json" });
  if (!snap) return no(410, "closed");
  if (snap.data?.cheers === false) return no(403, "cheers_off");
  const { blobs } = await s.list({ prefix: `mail/${id}/` });
  if (blobs.length >= MAX_MAIL) return no(409, "mailbag_full");
  const mid = randomUUID();
  await s.setJSON(`mail/${id}/${mid}`, { id: mid, t: Date.now(), from, msg, kind: b.kind });
  return Response.json({ ok: true });
}
