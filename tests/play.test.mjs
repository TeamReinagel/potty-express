import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../public/play.js';
import * as C from '../public/core.js';
const seq = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

test('crates favour new things and the whole set can be found', () => {
  const rnd = seq(7), got = []; let n = 0;
  while (new Set(got).size < P.PRIZE_COUNT && n++ < 500) got.push(P.pickPrize(got, rnd));
  assert.equal(new Set(got).size, P.PRIZE_COUNT); assert.ok(n < 120, `took ${n}`);
  assert.ok(new Set(got.slice(0, 10)).size >= 7); assert.ok(got.every(P.prize)); assert.equal(P.prize('nope'), null);
});
test('special deliveries: never back to back, never too long a wait, off means off', () => {
  for (const [odds, limit] of [['some', 7], ['often', 3]]) {
    const rnd = seq(11), h = []; for (let i = 0; i < 400; i++) h.push(P.pickTreat(['a', 'b', 'c'], odds, h, rnd));
    let gap = 0; h.forEach((t, i) => { if (t) { assert.ok(!h[i - 1]); gap = 0; } else assert.ok(++gap <= limit); });
  }
  assert.equal(P.pickTreat(['a'], 'off', []), ''); assert.equal(P.pickTreat([], 'often', ['', '', '', '']), '');
});
test('a different place every day', () => {
  const d = (n) => new Date(2026, 9, 25 + n).setHours(0, 0, 0, 0);
  for (let i = 0; i < 60; i++) assert.notEqual(P.placeFor(d(i)), P.placeFor(d(i + 1)));
});
test('a wash does not move the timer, and older logs load without crates', () => {
  const t = Date.now() - 60e4, base = { kid: 'k', pee: false, poop: false };
  const s = C.clean({ kids: { k: { name: 'A' } }, events: { a: { ...base, t, kind: 'potty', poop: true }, b: { ...base, t: t + 3e5, kind: 'wash', box: true, prize: '<x>' } } });
  assert.equal(s.events.a.box, false); assert.equal(s.events.b.prize, ''); assert.ok(s.kids.k.treats.length);
  assert.equal(C.dueAt(s.kids.k, C.eventsFor(s, 'k'), Date.now()), t + 36e5); assert.deepEqual(C.clean(s), s);
  assert.deepEqual(C.snapshot(s.kids.k, C.eventsFor(s, 'k'), [], {}, Date.now()).cars, ['poop']);
});
