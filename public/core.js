// Pure data logic: no DOM, no storage. Tested in tests/core.test.mjs.
import { prize, placeFor, PLACES, DEFAULT_TREATS } from './play.js';
export const HOUR = 3600e3, DAY = 86400e3;
export const KINDS = ['potty', 'try', 'accident', 'dry', 'wash'];
export const ENGINES = ['red', 'blue', 'green', 'purple'];
const pick = (v, list, d) => (list.includes(v) ? v : d);
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const okId = (id) => typeof id === 'string' && /^[a-z0-9-]{1,40}$/i.test(id);

export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(36).padStart(2, '0')).join('');
export const empty = () => ({ v: 1, kids: {}, events: {}, stops: {}, follows: {}, cheers: {} });
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
export function newCode() {
  let s = '';
  while (s.length < 20) for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < 248 && s.length < 20) s += ABC[b % 31];
  return s;
}
export const isCode = (s) => typeof s === 'string' && /^[a-z2-9]{20}$/.test(s);
export const CHEERS = { toot: 'Toot toot!', star: 'Superstar!', five: 'High five!', heart: 'So proud of you!' };
export const carOf = (e) => (e.kind === 'potty' ? (e.pee && e.poop ? 'both' : e.poop ? 'poop' : 'pee') : e.kind);

const cleaners = {
  kids: (k) => ({
    name: str(k.name, 30) || 'Kiddo', engine: pick(k.engine, ENGINES, 'red'),
    interval: num(k.interval, 10, 240, 60), dueAt: num(k.dueAt, 0, 1e14, 0), dueSet: num(k.dueSet, 0, 1e14, 0),
    ready: Array.isArray(k.ready) ? k.ready.filter((n) => Number.isInteger(n) && n >= 0 && n < 20).slice(0, 20) : [],
    made: num(k.made, 0, 1e14, 0), wake: Math.round(num(k.wake, 0, 23, 7)), bed: Math.round(num(k.bed, 1, 24, 20)),
    treats: Array.isArray(k.treats) ? k.treats.map((t) => str(t, 80).trim()).filter(Boolean).slice(0, 30) : DEFAULT_TREATS,
    odds: pick(k.odds, ['off', 'some', 'often'], 'some'),
  }),
  events: (e) => ({
    kid: okId(e.kid) ? e.kid : '', t: num(e.t, 0, 1e14, 0), kind: pick(e.kind, KINDS, 'try'),
    pee: !!e.pee, poop: !!e.poop, ctx: pick(e.ctx, ['awake', 'nap', 'night'], 'awake'),
    where: pick(e.where, ['potty', 'toilet', 'out'], ''), self: !!e.self,
    stool: pick(e.stool, ['hard', 'soft', 'loose'], ''), note: str(e.note, 300),
    // A surprise crate: box means it earned one, prize is set once it has been opened.
    box: !!e.box, prize: prize(e.prize) ? e.prize : '', treat: str(e.treat, 80),
  }),
  stops: (s) => ({
    kid: okId(s.kid) ? s.kid : '', at: Math.round(num(s.at, 1, 9999, 10)),
    name: str(s.name, 40) || 'New stop', reward: str(s.reward, 80), claimed: num(s.claimed, 0, 1e14, 0),
  }),
  // One follow link per child, stored under the child's id.
  follows: (f) => ({ view: isCode(f.view) ? f.view : '', key: isCode(f.key) ? f.key : '', accidents: !!f.accidents, cheers: f.cheers !== false }),
  cheers: (c) => ({
    kid: okId(c.kid) ? c.kid : '', t: num(c.t, 0, 1e14, 0), from: str(c.from, 40) || 'Someone', msg: str(c.msg, 200),
    kind: pick(c.kind, Object.keys(CHEERS), 'star'), seen: !!c.seen,
  }),
};

/** Keep only known fields with safe values. Used on everything that comes from storage, a backup file or another phone. */
export function clean(raw) {
  const out = empty();
  if (!raw || typeof raw !== 'object') return out;
  for (const table of Object.keys(cleaners)) {
    for (const [id, row] of Object.entries(raw[table] || {})) {
      if (!okId(id) || !row || typeof row !== 'object') continue;
      const u = num(row.u, 0, 1e14, 0);
      out[table][id] = row.del ? { id, u, del: true } : { id, u, ...cleaners[table](row) };
    }
  }
  return out;
}

/** Newest edit of each record wins; deletions are records too, so they carry across phones. */
export function merge(a, b) {
  const out = empty();
  for (const table of Object.keys(cleaners)) {
    Object.assign(out[table], a[table]);
    for (const [id, row] of Object.entries(b[table])) {
      const mine = out[table][id];
      if (!mine || row.u > mine.u || (row.u === mine.u && JSON.stringify(row) > JSON.stringify(mine))) out[table][id] = row;
    }
  }
  return out;
}

export const live = (table) => Object.values(table).filter((r) => !r.del);
export const eventsFor = (s, kid) => live(s.events).filter((e) => e.kid === kid).sort((a, b) => a.t - b.t);
export const stopsFor = (s, kid) => live(s.stops).filter((x) => x.kid === kid).sort((a, b) => a.at - b.at);

export function tickets(e) {
  if (e.kind === 'potty') return (e.pee && e.poop ? 3 : e.poop ? 2 : 1) + (e.self ? 1 : 0);
  return e.kind === 'accident' ? 0 : 1;
}
export const totalTickets = (evs) => evs.reduce((n, e) => n + tickets(e), 0);

export const dayStart = (t) => new Date(t).setHours(0, 0, 0, 0);
export const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };

/** When the next potty stop is due, or 0 if nothing is scheduled. */
export function dueAt(kid, evs, now) {
  const sits = evs.filter((e) => e.kind !== 'dry' && e.kind !== 'wash' && e.t <= now);
  const last = sits[sits.length - 1];
  const due = last && last.t > kid.dueSet ? last.t + kid.interval * 60e3 : kid.dueAt;
  return due && now - due < 3 * HOUR ? due : 0; // long overdue means bedtime or a break
}

/** When to notify: the due time, unless it falls outside the child's daytime hours. 0 means don't. */
export function notifyAt(kid, evs, now) {
  const due = dueAt(kid, evs, now);
  if (!due || due <= now) return 0;
  const h = new Date(due).getHours();
  return h >= kid.wake && h < kid.bed ? due : 0;
}

export function days(evs, count, now) {
  const today = dayStart(now), out = [];
  for (let i = count - 1; i >= 0; i--) {
    const start = addDays(today, -i), end = addDays(start, 1);
    const list = evs.filter((e) => e.t >= start && e.t < end);
    const potty = list.filter((e) => e.kind === 'potty');
    out.push({
      start, list, potty: potty.length,
      pee: potty.filter((e) => e.pee).length, poop: potty.filter((e) => e.poop).length,
      accidents: list.filter((e) => e.kind === 'accident').length,
      tries: list.filter((e) => e.kind === 'try').length, dry: list.filter((e) => e.kind === 'dry').length,
    });
  }
  return out;
}
/** A clean run: at least 3 potty trips and no accidents. */
export const isGreenDay = (d) => d.potty >= 3 && d.accidents === 0;

export function median(xs) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function summary(evs, count, now) {
  const ds = days(evs, count, now), list = ds.flatMap((d) => d.list);
  const potty = list.filter((e) => e.kind === 'potty'), acc = list.filter((e) => e.kind === 'accident');
  const pees = list.filter((e) => e.pee && e.ctx === 'awake');
  const gaps = [];
  for (let i = 1; i < pees.length; i++) {
    const g = pees[i].t - pees[i - 1].t;
    if (g > 5 * 60e3 && dayStart(pees[i].t) === dayStart(pees[i - 1].t)) gaps.push(g);
  }
  const lastPoop = [...evs].reverse().find((e) => e.poop && e.t <= now);
  return {
    ds, potty: potty.length, accidents: acc.length, tries: list.filter((e) => e.kind === 'try').length,
    rate: potty.length + acc.length ? Math.round((100 * potty.length) / (potty.length + acc.length)) : null,
    self: potty.length ? Math.round((100 * potty.filter((e) => e.self).length) / potty.length) : null,
    greenDays: ds.filter(isGreenDay).length, gap: gaps.length >= 3 ? median(gaps) : 0,
    dryNaps: list.filter((e) => e.kind === 'dry' && e.ctx === 'nap').length,
    dryNights: list.filter((e) => e.kind === 'dry' && e.ctx === 'night').length,
    lastPoop: lastPoop ? lastPoop.t : 0,
    poopLate: evs.length > 0 && now - (lastPoop ? lastPoop.t : evs[0].t) >= 3 * DAY,
  };
}

export const BLOCKS = [[0, 6, 'Overnight'], [6, 9, 'Early morning'], [9, 12, 'Late morning'], [12, 15, 'Early afternoon'], [15, 18, 'Late afternoon'], [18, 24, 'Evening']];
export const byBlock = (evs) => BLOCKS.map(([a, b, label]) => {
  const l = evs.filter((e) => { const h = new Date(e.t).getHours(); return h >= a && h < b; });
  return { label, pee: l.filter((e) => e.kind === 'potty' && e.pee).length, poop: l.filter((e) => e.kind === 'potty' && e.poop).length, accidents: l.filter((e) => e.kind === 'accident').length };
});

export function badges(evs, now) {
  const potty = evs.filter((e) => e.kind === 'potty');
  const span = evs.length ? Math.round((dayStart(now) - dayStart(evs[0].t)) / DAY) + 1 : 1;
  const done = days(evs, Math.min(span, 400), now).slice(0, -1); // today isn't finished yet
  let run = 0, best = 0;
  for (const d of done) { run = isGreenDay(d) ? run + 1 : 0; best = Math.max(best, run); }
  return [
    ['First pee', 'Pee in the potty', potty.some((e) => e.pee)],
    ['First poop', 'Poop in the potty', potty.some((e) => e.poop)],
    ['Own conductor', 'Asked to go without a reminder', potty.some((e) => e.self)],
    ['Dry nap', 'Woke up dry from a nap', evs.some((e) => e.kind === 'dry' && e.ctx === 'nap')],
    ['Dry night', 'Woke up dry in the morning', evs.some((e) => e.kind === 'dry' && e.ctx === 'night')],
    ['Away trip', 'Used a potty away from home', potty.some((e) => e.where === 'out')],
    ['All clear', 'A day with 3 potty trips and no accidents', best >= 1],
    ['Three clear', '3 clear days in a row', best >= 3],
    ['Week clear', '7 clear days in a row', best >= 7],
    ['Brave wash', 'Finished a train wash', evs.some((e) => e.kind === 'wash')],
    ['Collector', 'Found 10 different cargo surprises', new Set(evs.map((e) => e.prize).filter(Boolean)).size >= 10],
    ['25 trips', '25 potty trips', potty.length >= 25],
    ['100 trips', '100 potty trips', potty.length >= 100],
    ['250 trips', '250 potty trips', potty.length >= 250],
  ].map(([name, how, got]) => ({ name, how, got }));
}

export const DEFAULT_STOPS = [
  [5, 'Sticker Station', 'Pick a sticker'], [15, 'Storybook Stop', 'One extra bedtime story'],
  [30, 'Bubble Bridge', 'Bubble time outside or in the bath'], [50, 'Playground Junction', 'Pick the playground'],
  [75, 'Movie Tunnel', 'Family movie night'], [100, 'Grand Central', 'Pick a new train'],
];

export function csv(evs) {
  // A leading quote stops spreadsheets from running a note as a formula.
  const q = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const p = (n) => String(n).padStart(2, '0');
  const rows = evs.map((e) => { const d = new Date(e.t); return [`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, `${p(d.getHours())}:${p(d.getMinutes())}`, e.kind, e.pee ? 'yes' : '', e.poop ? 'yes' : '', e.ctx, e.where, e.self ? 'yes' : '', e.stool, e.note].map(q).join(','); });
  return ['Date,Time,Type,Pee,Poop,When,Where,Asked to go,Poop type,Note', ...rows].join('\r\n');
}

export const cheersFor = (s, kid) => live(s.cheers).filter((c) => c.kid === kid).sort((a, b) => b.t - a.t);

/**
 * What followers get to see. Built field by field so that notes, poop details, times of accidents
 * and anything added to the log later stay private unless someone chooses to add them here.
 */
export function snapshot(kid, evs, stops, opts, now) {
  const week = days(evs, 7, now), day = week[6], total = totalTickets(evs), next = stops.find((s) => s.at > total);
  const good = day.list.filter((e) => e.kind !== 'accident' && e.kind !== 'wash'), last = good[good.length - 1];
  return {
    name: kid.name, engine: kid.engine, day: day.start + 12 * HOUR, dayEnd: addDays(day.start, 1),
    cars: good.slice(-40).map(carOf), items: good.slice(-40).map((e) => e.prize), place: good.length ? placeFor(day.start) : '', last: last ? { t: last.t, car: carOf(last) } : null,
    week: week.map((d) => ({ d: d.start + 12 * HOUR, potty: d.potty, ...(opts.accidents && { acc: d.accidents }) })),
    potty: evs.filter((e) => e.kind === 'potty').length, tickets: total,
    next: next ? { name: next.name, reward: next.reward, at: next.at } : null,
    badges: badges(evs, now).filter((b) => b.got).map((b) => b.name),
    accidents: !!opts.accidents, cheers: opts.cheers !== false,
  };
}
const CARS = ['pee', 'poop', 'both', 'try', 'dry'];
/** The follow page checks what it is given, like everything else that comes from outside. */
export function cleanSnapshot(r) {
  const o = r && typeof r === 'object' ? r : {}, list = (v) => (Array.isArray(v) ? v : []);
  const n = (v) => Math.round(num(v, 0, 1e6, 0)), t = (v) => num(v, 0, 1e14, 0);
  return {
    name: str(o.name, 30) || 'Kiddo', engine: pick(o.engine, ENGINES, 'red'), day: t(o.day), dayEnd: t(o.dayEnd),
    cars: list(o.cars).filter((c) => CARS.includes(c)).slice(-40), items: list(o.items).slice(-40).map((i) => (prize(i) ? i : '')),
    place: PLACES.includes(o.place) ? o.place : '',
    last: o.last && CARS.includes(o.last.car) ? { t: t(o.last.t), car: o.last.car } : null,
    week: list(o.week).slice(-7).map((d) => ({ d: t(d?.d), potty: n(d?.potty), acc: n(d?.acc) })),
    potty: n(o.potty), tickets: n(o.tickets),
    next: o.next && typeof o.next === 'object' ? { name: str(o.next.name, 40), reward: str(o.next.reward, 80), at: n(o.next.at) } : null,
    badges: list(o.badges).slice(0, 30).map((b) => str(b, 30)).filter(Boolean), accidents: !!o.accidents, cheers: o.cheers !== false,
  };
}
