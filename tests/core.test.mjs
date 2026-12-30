import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../public/core.js';
const at = (d, h, m = 0) => new Date(2026, 5, d, h, m).getTime();
const ev = (id, t, kind = 'potty', x = {}) => ({ id, u: t, kid: 'k', t, kind, pee: kind === 'potty', poop: false, ctx: 'awake', where: '', self: false, stool: '', note: '', ...x });
const kid = (x) => ({ id: 'k', interval: 60, dueAt: 0, dueSet: 0, ...x });

test('merge: newest wins in either order, deletes carry over', () => {
  const a = C.empty(), b = C.empty();
  a.events.x = ev('x', 100); b.events.x = { id: 'x', u: 200, del: true }; b.events.y = ev('y', 5);
  for (const m of [C.merge(a, b), C.merge(b, a)]) { assert.ok(m.events.x.del); assert.ok(m.events.y); }
});
test('clean drops junk and unsafe ids', () => {
  const s = C.clean(JSON.parse('{"kids":{"__proto__":{"name":"x"},"<b>":{},"k":{"name":5,"interval":"9","engine":"zz"}},"events":{"e":{"kind":"boom","t":1,"extra":1}}}'));
  assert.deepEqual(Object.keys(s.kids), ['k']); assert.equal(s.kids.k.name, 'Kiddo'); assert.equal(s.kids.k.interval, 60);
  assert.equal(s.events.e.kind, 'try'); assert.ok(!('extra' in s.events.e));
  assert.deepEqual(C.clean(s), s);
});
test('tickets', () => {
  assert.equal(C.tickets(ev('a', 1)), 1); assert.equal(C.tickets(ev('a', 1, 'potty', { poop: true, self: true })), 4);
  assert.equal(C.tickets(ev('a', 1, 'potty', { pee: false, poop: true })), 2); assert.equal(C.tickets(ev('a', 1, 'accident')), 0);
});
test('timer: follows last trip, manual override, dry checks ignored, expires', () => {
  const e = [ev('a', at(2, 9)), ev('b', at(2, 9, 30), 'dry')], now = at(2, 9, 40);
  assert.equal(C.dueAt(kid(), e, now), at(2, 10));
  assert.equal(C.dueAt(kid({ dueAt: at(2, 11), dueSet: at(2, 9, 35) }), e, now), at(2, 11));
  assert.equal(C.dueAt(kid({ dueAt: 0, dueSet: at(2, 9, 35) }), e, now), 0);
  assert.equal(C.dueAt(kid(), e, at(2, 20)), 0); assert.equal(C.dueAt(kid(), [], now), 0);
});
test('days, summary and badges', () => {
  const e = [1, 2, 3].flatMap((d) => [ev(`${d}a`, at(d, 8)), ev(`${d}b`, at(d, 10)), ev(`${d}c`, at(d, 12))]);
  e.push(ev('z', at(4, 9), 'accident', { pee: true }));
  const s = C.summary(e, 7, at(4, 12));
  assert.equal(s.potty, 9); assert.equal(s.accidents, 1); assert.equal(s.rate, 90); assert.equal(s.greenDays, 3);
  assert.equal(s.gap, 2 * C.HOUR); assert.equal(s.poopLate, true);
  const b = Object.fromEntries(C.badges(e, at(4, 12)).map((x) => [x.name, x.got]));
  assert.ok(b['Three clear']); assert.ok(!b['Week clear']); assert.ok(!b['First poop']);
});
test('day buckets survive clock changes', () => {
  const ds = C.days([], 30, new Date(2026, 10, 10, 12).getTime());
  assert.ok(ds.every((d) => new Date(d.start).getHours() === 0)); assert.equal(new Set(ds.map((d) => d.start)).size, 30);
});
test('csv neutralises formulas and quotes', () => {
  const out = C.csv([ev('a', at(1, 8), 'potty', { note: '=SUM("x")' })]);
  assert.match(out, /"'=SUM\(""x""\)"/);
});
test('follow summary leaves out private details', () => {
  const now = at(4, 12), e = [ev('a', at(4, 8), 'potty', { note: 'SECRET', stool: 'hard', poop: true }), ev('b', at(4, 9), 'accident', { pee: true, note: 'SECRET' })];
  const k = { id: 'k', name: 'Casey', engine: 'red' }, stops = [{ at: 5, name: 'S', reward: 'R' }];
  const hid = C.snapshot(k, e, stops, { accidents: false, cheers: true }, now), json = JSON.stringify(hid);
  assert.ok(!/SECRET|hard|"acc"/.test(json)); assert.deepEqual(hid.cars, ['both']); assert.equal(hid.accidents, false);
  assert.equal(C.snapshot(k, e, stops, { accidents: true }, now).week[6].acc, 1);
  assert.equal(C.cleanSnapshot(JSON.parse(json)).next.at, 5);
  assert.doesNotThrow(() => C.cleanSnapshot({ week: [null], cars: 'x', badges: [{}], last: 3 }));
});
test('codes and older saved logs', () => {
  assert.ok(C.isCode(C.newCode())); assert.notEqual(C.newCode(), C.newCode());
  const old = C.clean({ kids: { k: { name: 'Casey', u: 1 } }, events: {}, stops: {} });
  assert.deepEqual(old.follows, {}); assert.equal(C.merge(old, C.empty()).kids.k.name, 'Casey');
});
test('notifications only in daytime hours', () => {
  const k = (x) => kid({ wake: 7, bed: 20, ...x });
  assert.equal(C.notifyAt(k(), [ev('a', at(2, 9))], at(2, 9, 1)), at(2, 10));
  assert.equal(C.notifyAt(k(), [ev('a', at(2, 19, 30))], at(2, 19, 31)), 0);
  assert.equal(C.notifyAt(k(), [ev('a', at(2, 9))], at(2, 10, 1)), 0);
  assert.equal(C.clean({ kids: { k: { name: 'A' } } }).kids.k.bed, 20);
});
