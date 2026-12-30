import { getStore } from "@netlify/blobs";
import * as webpush from "web-push";
import { no, readBody } from "./follow.mts";

// Potty time notifications. A "group" is one family's secret id (or one phone's, if the
// family isn't sharing). Any phone in the group can move the next potty time; every phone
// that asked for notifications gets them. The timed job in functions/remind.mts sends.
const MIN = 60_000;
const LATE = 5 * MIN; // after this a missed reminder is stale, so it is dropped
const MAX_PHONES = 12;
const store = () => getStore({ name: "remind", consistency: "strong" });
const GROUP = /^[a-f0-9]{64}$/, DEVICE = /^[a-z0-9]{8,24}$/, KID = /^[a-z0-9-]{1,40}$/i;
// Only real push services, so this can't be used to send requests anywhere else.
const HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.apple\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
type Sender = (sub: any, payload: string, options: any) => Promise<unknown>;

/** The signing keys are made once, on first use, and never leave the server. */
async function keys() {
  const s = store();
  let k: any = await s.get("keys", { type: "json" });
  if (!k) {
    await s.setJSON("keys", webpush.generateVAPIDKeys(), { onlyIfNew: true });
    k = await s.get("keys", { type: "json" });
  }
  return k as { publicKey: string; privateKey: string };
}

function goodSub(sub: any) {
  try {
    const u = new URL(sub.endpoint);
    return u.protocol === "https:" && !u.port && sub.endpoint.length < 1000 && HOSTS.some((h) => h.test(u.hostname))
      && /^[\w-]{80,100}$/.test(sub.keys.p256dh) && /^[\w-]{16,40}$/.test(sub.keys.auth);
  } catch { return false; }
}

async function saveDues(group: string, dues: unknown) {
  if (!dues || typeof dues !== "object") return;
  const s = store();
  await Promise.all(Object.entries(dues).slice(0, 20).map(([kid, d]: [string, any]) => {
    if (!KID.test(kid)) return;
    const key = `due/${group}/${kid}`;
    if (!Number.isFinite(d?.due) || d.due <= Date.now() - LATE) return s.delete(key);
    return s.setJSON(key, { due: d.due, name: String(d.name || "your little one").slice(0, 30) });
  }));
}

async function push(key: string, message: object, send: Sender) {
  const s = store(), sub: any = await s.get(key, { type: "json" });
  if (!sub) return "gone";
  const k = await keys();
  try {
    await send(sub, JSON.stringify(message), {
      TTL: LATE / 1000, urgency: "high", timeout: 8000,
      vapidDetails: { subject: "https://potty-express.netlify.app", publicKey: k.publicKey, privateKey: k.privateKey },
    });
    return "sent";
  } catch (e: any) {
    if (e?.statusCode === 404 || e?.statusCode === 410) { await s.delete(key); return "gone"; }
    console.error("push failed", e?.statusCode || e?.message);
    return "failed";
  }
}
const real: Sender = (sub, payload, options) => webpush.sendNotification(sub, payload, options);

export async function remind(req: Request, send: Sender = real) {
  const b = await readBody(req, 10_000);
  if (b instanceof Response) return b;
  if (b.op === "key") return Response.json({ key: (await keys()).publicKey });
  if (typeof b.group !== "string" || !GROUP.test(b.group)) return no(400, "bad_group");
  const s = store(), prefix = `sub/${b.group}/`;
  if (b.op === "due") {
    const { blobs } = await s.list({ prefix });
    if (blobs.length) await saveDues(b.group, b.dues);
    return Response.json({ phones: blobs.length });
  }
  if (typeof b.device !== "string" || !DEVICE.test(b.device)) return no(400, "bad_device");
  const mine = prefix + b.device;
  if (b.op === "on") {
    if (!goodSub(b.sub)) return no(400, "bad_subscription");
    const { blobs } = await s.list({ prefix });
    if (blobs.length >= MAX_PHONES && !blobs.some((x) => x.key === mine)) return no(409, "full");
    await s.setJSON(mine, { endpoint: b.sub.endpoint, keys: { p256dh: b.sub.keys.p256dh, auth: b.sub.keys.auth } });
    await saveDues(b.group, b.dues);
    return Response.json({ ok: true });
  }
  if (b.op === "off") {
    await s.delete(mine);
    if (!(await s.list({ prefix })).blobs.length) {
      const old = [...(await s.list({ prefix: `due/${b.group}/` })).blobs, ...(await s.list({ prefix: `sent/${b.group}/` })).blobs];
      await Promise.all(old.map((x) => s.delete(x.key)));
    }
    return Response.json({ ok: true });
  }
  if (b.op === "test") {
    const result = await push(mine, { title: "Toot toot! It works", body: "This is what potty time will look like.", tag: "test" }, send);
    return result === "sent" ? Response.json({ ok: true }) : no(502, result);
  }
  return no(400, "bad_op");
}

/** Send everything that has come due. Each reminder is claimed first, so it goes out once even if two runs overlap. */
export async function runDue(now = Date.now(), send: Sender = real) {
  const s = store(), { blobs } = await s.list({ prefix: "due/" });
  let sent = 0;
  await Promise.all(blobs.map(async ({ key }) => {
    const d: any = await s.get(key, { type: "json" });
    if (!d || d.due > now + 15_000 || now - d.due > LATE) return;
    const [, group, kid] = key.split("/"), mark = `sent/${group}/${kid}`;
    const last = await s.getWithMetadata(mark);
    if (last?.data === String(d.due)) return;
    const claim = await s.set(mark, String(d.due), last ? { onlyIfMatch: last.etag! } : { onlyIfNew: true });
    if (!claim.modified) return;
    const phones = (await s.list({ prefix: `sub/${group}/` })).blobs;
    const message = { title: `Potty time for ${d.name}!`, body: "All aboard! Tap to log how it goes.", tag: `potty-${kid}` };
    const results = await Promise.all(phones.map((p) => push(p.key, message, send)));
    sent += results.filter((r) => r === "sent").length;
  }));
  return { waiting: blobs.length, sent };
}
