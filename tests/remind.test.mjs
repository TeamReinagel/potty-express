import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'node:crypto';
import * as webpush from "web-push";
import { BlobsServer } from '@netlify/blobs/server';

const srv = new BlobsServer({ directory: mkdtempSync(join(tmpdir(), 'b')), token: 't', port: 8301 });
await srv.start();
process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ edgeURL: 'http://localhost:8301', uncachedEdgeURL: 'http://localhost:8301', siteID: 'x', token: 't' })).toString('base64');
const { remind, runDue } = await import('../netlify/lib/remind.mts');
test.after(() => srv.stop());

const out = []; let fail = 0;
const send = async (sub, body, opt) => {
  if (fail) throw Object.assign(new Error('x'), { statusCode: fail });
  webpush.generateRequestDetails(sub, body, opt); // really encrypts and signs
  out.push([sub.endpoint, JSON.parse(body).title]);
};
const call = async (b) => { const r = await remind(new Request('http://x', { method: 'POST', body: JSON.stringify(b) }), send); return [r.status, await r.json()]; };
const sub = (n, host = 'web.push.apple.com') => { const e = crypto.createECDH('prime256v1'); e.generateKeys(); return { endpoint: `https://${host}/${n}`, keys: { p256dh: e.getPublicKey('base64url'), auth: crypto.randomBytes(16).toString('base64url') } }; };
const g = 'a'.repeat(64), now = Date.now(), due = now + 60e3;

test('push reminders', async () => {
  const [, a] = await call({ op: 'key' }), [, b] = await call({ op: 'key' });
  assert.equal(a.key, b.key); assert.ok(!JSON.stringify(a).includes('private'));
  for (const h of ['evil.example', 'localhost', 'x.push.apple.com.evil.example']) assert.equal((await call({ op: 'on', group: g, device: 'phoneaaa1', sub: sub(1, h) }))[0], 400);
  assert.equal((await call({ op: 'on', group: g, device: 'phoneaaa1', sub: sub('mom'), dues: { k: { due, name: 'Casey' } } }))[0], 200);
  assert.equal((await call({ op: 'on', group: g, device: 'phonebbb1', sub: sub('dad', 'fcm.googleapis.com') }))[0], 200);
  await runDue(now, send); assert.equal(out.length, 0);
  // Overlapping runs rely on atomic writes, which the local emulator doesn't have, so runs here are one after another.
  await runDue(due, send); await runDue(due, send); await runDue(due + 60e3, send);
  assert.deepEqual(out.map((x) => x[0].split('/').pop()).sort(), ['dad', 'mom']); assert.equal(out[0][1], 'Potty time for Casey!');
  // Someone logs a trip: the time moves and the old one never fires.
  await call({ op: 'due', group: g, dues: { k: { due: due + 600e3, name: 'Casey' } } }); await runDue(due + 120e3, send); assert.equal(out.length, 2);
  await runDue(due + 600e3, send); assert.equal(out.length, 4);
  await call({ op: 'due', group: g, dues: { k: { due: due + 900e3, name: 'Casey' } } }); await call({ op: 'due', group: g, dues: { k: { due: 0 } } });
  await runDue(due + 900e3, send); assert.equal(out.length, 4);
  assert.equal((await call({ op: 'test', group: g, device: 'phoneaaa1' }))[0], 200);
  fail = 410; assert.deepEqual(await call({ op: 'test', group: g, device: 'phoneaaa1' }), [502, { error: 'gone' }]); fail = 0;
  assert.equal((await call({ op: 'due', group: g, dues: {} }))[1].phones, 1);
  await call({ op: 'off', group: g, device: 'phonebbb1' });
  assert.equal((await call({ op: 'due', group: g, dues: { k: { due: due + 9e5 } } }))[1].phones, 0);
});
