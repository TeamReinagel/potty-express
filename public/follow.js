// The page family and friends see. It only knows the view code, so it can only look and cheer.
import { cleanSnapshot, isCode, CHEERS } from './core.js';
import { engine, train, cheerArt } from './art.js';
import { scene, placeName, prize } from './play.js';

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const plural = (n, one) => `${n} ${n === 1 ? one : one + 's'}`;
const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const view = location.hash.slice(1);
let snap = null, at = 0, late = null;
const remember = (v) => { try { if (v === undefined) return localStorage.getItem('potty-express-from') || ''; localStorage.setItem('potty-express-from', v); } catch { /* fine without it */ } return ''; };

async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ view, ...body }) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'server'), { status: r.status });
  return data;
}
function stopped(title, text) {
  snap = null;
  $('#view').innerHTML = `<div class="wrap top stopped">${engine('blue')}<h1>${title}</h1><p>${text}</p></div>`;
}
const DID = { pee: 'a pee', poop: 'a poop', both: 'a pee and a poop', try: 'a good try', dry: 'staying dry' };

function status() {
  const today = Date.now() < snap.dayEnd, trips = snap.week[snap.week.length - 1]?.potty || 0;
  const when = today ? 'today' : `on ${new Date(snap.day).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}`;
  return `<p class="big-line">${trips ? `${plural(trips, 'potty trip')} ${when}` : `No potty trips ${today ? 'yet today' : when}`}</p>
    ${snap.last ? `<p class="lede">Latest car: ${DID[snap.last.car]} at ${clock(snap.last.t)}.</p>` : ''}${snap.place ? `<p class="lede">The train ${today ? 'is visiting' : 'visited'} ${placeName(snap.place)}${snap.items.some(Boolean) ? ` with ${[...new Set(snap.items.filter(Boolean))].slice(-3).map((i) => prize(i).label).join(', ')} on board` : ''}.</p>` : ''}${today ? '' : '<p class="lede">Nothing newer has been logged yet.</p>'}`;
}
function week() {
  const max = Math.max(4, ...snap.week.map((d) => d.potty)), acc = snap.week.reduce((n, d) => n + d.acc, 0);
  return `<h2>Potty trips this week</h2><ol class="week">${snap.week.map((d) => `<li><b>${d.potty}</b><i style="height:${Math.round((84 * d.potty) / max)}px"></i><span>${new Date(d.d).toLocaleDateString([], { weekday: 'short' })}</span></li>`).join('')}</ol>${snap.accidents ? `<p class="lede">${acc ? plural(acc, 'accident') : 'No accidents'} in these 7 days.</p>` : ''}`;
}
function info() {
  const left = snap.next ? snap.next.at - snap.tickets : 0;
  return `${week()}
    ${snap.next ? `<h2>Next reward</h2><div class="ticket"><b>${plural(left, 'ticket')} to ${esc(snap.next.name)}</b><span>${esc(snap.next.reward)}</span><progress max="${snap.next.at}" value="${snap.tickets}" aria-label="Tickets earned"></progress></div>` : ''}
    <h2>So far</h2><p>${plural(snap.potty, 'potty trip')} in all${snap.badges.length ? `, and ${plural(snap.badges.length, 'badge')} earned:` : '.'}</p>
    ${snap.badges.length ? `<ul class="badges small">${snap.badges.map((b) => `<li class="got"><b>${esc(b)}</b></li>`).join('')}</ul>` : ''}`;
}
const form = () => `<h2>Send some encouragement</h2><form id="cheer"><fieldset><legend class="sr">Pick a cheer</legend><div class="pickcheer">${Object.entries(CHEERS).map(([k, l], i) => `<label><input type="radio" name="kind" value="${k}" ${i ? '' : 'checked'}><span>${cheerArt[k]}<em>${l}</em></span></label>`).join('')}</div></fieldset>
  <label>Your name<input name="from" required maxlength="40" autocomplete="name" placeholder="Like Grandma" value="${esc(remember())}"></label>
  <label>Message (optional)<input name="msg" maxlength="200" autocomplete="off"></label>
  <p class="err" role="alert"></p><button class="btn main">Send cheer</button></form>`;

function draw() {
  // The form is kept between updates so nobody loses a half-typed message.
  if (!$('#live')) $('#view').innerHTML = '<div id="live"></div><div class="wrap"><div id="status"></div><div id="send"></div><div id="info"></div><p class="fine" id="note"></p></div>';
  document.title = `${snap.name}'s Potty Express`;
  const here = scene(snap.place), ride = snap.cars.map((c, i) => (snap.items[i] ? { item: snap.items[i] } : c));
  $('#live').innerHTML = `<section class="scene" style="${here.style}">${here.art}<header class="sign"><div class="plate"><h1>${esc(snap.name)}</h1></div></header><div class="rail"><div id="train">${train(snap.engine, ride, `${esc(snap.name)}'s train with ${plural(snap.cars.length, 'car')}`)}</div></div></section>`;
  $('#status').innerHTML = status(); $('#info').innerHTML = info();
  if (!snap.cheers) $('#send').innerHTML = ''; else if (!$('#send').innerHTML) $('#send').innerHTML = form();
  note();
}
const note = () => { const n = $('#note'); if (n) n.textContent = `${late ? "Can't reach the station right now, so this may be out of date. " : ''}You can view and cheer, but not change anything. This page updates by itself.`; };

async function look() {
  if (!isCode(view)) return stopped('Wrong track', 'This link looks incomplete. Ask the family to send it again.');
  try {
    const r = await post('/api/follow', { op: 'look', seen: at });
    late = null;
    if (r.same) return snap && ($('#status').innerHTML = status(), note());
    const grew = snap && cleanSnapshot(r.data).cars.length > snap.cars.length;
    at = r.at; snap = cleanSnapshot(r.data); draw();
    if (grew && !matchMedia('(prefers-reduced-motion: reduce)').matches) $('#train').classList.add('go');
  } catch (e) {
    if (e.status === 410 || e.status === 404) return stopped('End of the line', 'This follow link has been turned off. Ask the family for a new one.');
    late = true;
    if (snap) note(); else stopped('Signal trouble', 'The page could not load. It will keep trying while it is open.');
  }
}
document.addEventListener('submit', async (ev) => {
  if (ev.target.id !== 'cheer') return;
  ev.preventDefault();
  const f = ev.target, d = new FormData(f), b = f.querySelector('button'), from = d.get('from').trim();
  if (!from) { f.querySelector('.err').textContent = 'Add your name so they know who it is from.'; return; }
  b.disabled = true; f.querySelector('.err').textContent = '';
  try {
    await post('/api/cheer', { kind: d.get('kind'), from, msg: d.get('msg') });
    remember(from);
    $('#send').innerHTML = `<div class="sent" role="status">${cheerArt[d.get('kind')]}<p><b>Your cheer is on its way.</b><br>${esc(snap?.name || 'The family')} can open it next time the family uses the app.</p><button class="btn" type="button" id="again">Send another</button></div>`;
  } catch (e) {
    b.disabled = false;
    f.querySelector('.err').textContent = { cheers_off: 'The family has turned off encouragement for now.', closed: 'This follow link has been turned off.', mailbag_full: 'The mailbag is full. Try again after the family opens the app.' }[e.message] || (e.status === 429 ? 'That is a lot of cheering! Wait a minute, then try again.' : 'Not sent. Check your connection and try again.');
  }
});
document.addEventListener('click', (ev) => { if (ev.target.id === 'again') $('#send').innerHTML = form(); });
addEventListener('hashchange', () => location.reload());
document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
setInterval(() => { if (!document.hidden) look(); }, 60e3);
look();
