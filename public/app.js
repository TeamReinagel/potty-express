import * as C from './core.js';
import { engine, icon, navIcon, steps, crate, train, cheerArt } from './art.js';
import * as P from './play.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- storage ---------- */
const KEY = 'potty-express', PREF = 'potty-express-phone';
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
let saveFailed = false;
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); saveFailed = false; } catch { saveFailed = true; } };
let state = C.clean(read(KEY));
let phone = { sound: true, active: '', share: '', device: C.uid(), pushed: false, published: {}, closing: [], push: false, alone: '', group: '', duesSent: '', nopush: false, ...read(PREF) };
const savePhone = () => write(PREF, phone);
savePhone();

let tab = 'today', range = 7, syncNote = '', chimed = 0;
const kids = () => C.live(state.kids).sort((a, b) => a.made - b.made);
const kid = () => { const ks = kids(); return ks.find((k) => k.id === phone.active) || ks[0]; };
const evs = () => (kid() ? C.eventsFor(state, kid().id) : []);

function put(table, id, patch) {
  const prev = state[table][id];
  const u = Math.max(Date.now(), (prev?.u || 0) + 1);
  state = C.clean({ ...state, [table]: { ...state[table], [id]: { ...prev, ...patch, u } } });
  changed();
}
const remove = (table, id) => put(table, id, { del: true });
function changed() {
  // Another tab may have saved since we loaded, so fold its copy in first.
  state = C.merge(state, C.clean(read(KEY)));
  write(KEY, state);
  if (saveFailed) toast('This phone is not letting the app save. Private browsing or full storage can cause that.');
  phone.pushed = false; savePhone(); syncSoon(); hostSoon(); sendDues();
}
addEventListener('storage', (e) => { if (e.key === KEY) { state = C.merge(state, C.clean(read(KEY))); render(true); } });

/* ---------- words and times ---------- */
const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayName = (t) => { const d = Math.round((C.dayStart(Date.now()) - C.dayStart(t)) / C.DAY); return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : new Date(t).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }); };
const span = (ms) => { const m = Math.max(0, Math.round(ms / 60e3)), h = Math.floor(m / 60); return h >= 48 ? `${Math.floor(h / 24)} days` : h ? `${h} hr${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`; };
const localInput = (t) => { const d = new Date(t); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const what = (e) => (e.pee && e.poop ? 'Pee and poop' : e.poop ? 'Poop' : e.pee ? 'Pee' : '');
const carOf = C.carOf;
const title = (e) => ({ potty: `${what(e) || 'Went'} in the potty`, try: 'Sat and tried', accident: `Accident${what(e) ? `: ${what(e).toLowerCase()}` : ''}`, wash: 'Train wash', dry: e.ctx === 'nap' ? 'Dry after nap' : e.ctx === 'night' ? 'Dry all night' : 'Dry pants check' })[e.kind];
const detail = (e) => [e.prize && `Found ${P.prize(e.prize).label}`, e.treat && `Special delivery: ${e.treat}`, e.self && 'Asked to go', e.kind === 'accident' && e.ctx !== 'awake' && (e.ctx === 'nap' ? 'During nap' : 'Overnight'), { potty: 'Little potty', toilet: 'Big toilet', out: 'Away from home' }[e.where], { hard: 'Hard poop', soft: 'Soft poop', loose: 'Loose poop' }[e.stool], e.note].filter(Boolean).join(', ');

/* ---------- sound ---------- */
let audio;
function tone(notes) {
  if (!phone.sound) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    for (const [start, len, freqs] of notes) for (const f of freqs) {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + start;
      o.type = 'triangle'; o.frequency.setValueAtTime(f * 0.97, t); o.frequency.linearRampToValueAtTime(f, t + 0.08);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.05); g.gain.setValueAtTime(0.09, t + len - 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
    }
  } catch { /* sound is optional */ }
}
const whistle = () => tone([[0, 0.3, [622, 740, 932]], [0.4, 0.8, [622, 740, 932]]]);
const bell = () => tone([0, 0.45, 0.9].map((s) => [s, 0.4, [880, 1318]]));

/* ---------- toast ---------- */
let toastTimer;
function toast(text, actions = []) {
  $('#toast').innerHTML = `<div class="toast"><span>${esc(text)}</span>${actions.map(([label, act, id]) => `<button data-act="${act}" data-id="${esc(id)}">${label}</button>`).join('')}</div>`;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('#toast').innerHTML = ''; }, actions.length ? 8000 : 5000);
}

/* ---------- today ---------- */
function nextStop() {
  const k = kid(), total = C.totalTickets(evs()), stops = C.stopsFor(state, k.id);
  return { total, stops, next: stops.find((s) => s.at > total), ready: stops.filter((s) => s.at <= total && !s.claimed) };
}

function today() {
  const k = kid(), now = Date.now(), all = evs(), day = C.days(all, 1, now)[0], g = nextStop();
  const lastAcc = [...all].reverse().find((e) => e.kind === 'accident');
  const good = day.list.filter((e) => e.kind !== 'accident'), place = good.length ? P.placeFor(day.start) : '', here = P.scene(place), last = all[all.length - 1];
  const needsWash = last && last.poop && now - last.t < 20 * 60e3 && now >= last.t;
  return `<section class="scene" style="${here.style}">${here.art}
      <header class="sign"><button data-act="kids" aria-label="${esc(k.name)}, switch or edit child"><h1>${esc(k.name)}</h1></button></header>
      <div class="rail"><div id="train">${train(k.engine, good.map((e) => (e.prize ? { item: e.prize } : e.box ? 'crate' : carOf(e))), `${esc(k.name)}'s train with ${plural(day.list.length - day.accidents, 'car')}`)}</div></div></section>
    <div class="wrap">
      <p class="lede">${day.potty ? `${plural(day.potty, 'potty trip')} today` : 'No potty trips yet today'}${day.accidents ? `, ${plural(day.accidents, 'accident')}` : ''}.${lastAcc && !day.accidents ? ` ${span(now - lastAcc.t)} since the last accident.` : ''}</p>
      <p class="where">${place ? `Today's stop: <b>${P.placeName(place)}</b>` : '<b>Where is the train going today?</b> Sit on the potty to find out.'}</p>
      ${needsWash ? `<button class="mail washcard" data-act="washopen"><span class="cart">${icon.wash}</span><span class="txt"><b>Time for a train wash</b><small>${esc(k.name)} washes the train while you clean up</small></span></button>` : ''}
      ${crateCard()}
      ${mailCard()}
      <section class="board" aria-label="Potty timer" id="board">${board()}</section>
      ${!phone.push && !phone.nopush ? '<div class="ask"><button data-act="gopush">Get a notification at potty time</button><button data-act="nopush">Not now</button></div>' : ''}
      <h2>What happened?</h2>
      <div class="log">
        <button class="big pee" data-act="log" data-k="pee">${icon.pee}Pee</button>
        <button class="big poop" data-act="log" data-k="poop">${icon.poop}Poop</button>
        <button data-act="log" data-k="both">${icon.both}Both</button>
        <button data-act="log" data-k="try">${icon.try}Sat and tried</button>
        <button data-act="log" data-k="accident">${icon.accident}Accident</button>
        <button data-act="log" data-k="dry">${icon.dry}Stayed dry</button>
      </div>
      ${g.ready.length ? `<button class="ticket" data-act="tab" data-tab="rewards"><b>${esc(g.ready[0].reward || g.ready[0].name)}</b><span>Reward ready at ${esc(g.ready[0].name)}</span></button>`
      : g.next ? `<button class="ticket" data-act="tab" data-tab="rewards"><b>${plural(g.next.at - g.total, 'ticket')} to ${esc(g.next.name)}</b><span>${esc(g.next.reward)}</span><progress max="${g.next.at}" value="${g.total}" aria-label="Tickets earned"></progress></button>` : ''}
      <h2>Today's log</h2>${timeline([...day.list].reverse(), 'Nothing logged yet. Tap a button above after the next potty stop.')}
    </div>`;
}
function board() {
  const k = kid(), now = Date.now(), due = C.dueAt(k, evs(), now), left = due - now;
  const light = !due ? 'off' : left <= 0 ? 'red' : left < 10 * 60e3 ? 'amber' : 'green';
  const face = !due ? ['--:--', 'Timer is off'] : left <= 0 ? [clock(due), left > -60e3 ? 'Potty time now' : `Potty time, ${span(-left)} ago`] : [clock(due), left < 60e3 ? 'Less than a minute' : `In ${span(Math.ceil(left / 60e3) * 60e3)}`];
  return `<div class="lamp ${light}" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="when"><span>Next potty stop</span><strong>${esc(face[0])}</strong><span>${esc(face[1])}</span></div>
    <div class="bbtn">${due ? '<button data-act="snooze">Add 10 min</button><button data-act="stop">Turn off</button>' : `<button data-act="start">Start ${span(k.interval * 60e3)}</button>`}</div>`;
}
function timeline(list, none) {
  if (!list.length) return `<p class="none">${none}</p>`;
  return `<ol class="line">${list.map((e) => `<li><button data-act="edit" data-id="${esc(e.id)}"><span class="stud">${icon[carOf(e)]}</span><span class="txt"><b>${esc(title(e))}</b>${detail(e) ? `<small>${esc(detail(e))}</small>` : ''}</span><time>${clock(e.t)}</time></button></li>`).join('')}</ol>`;
}

/* ---------- rewards ---------- */
function rewards() {
  const g = nextStop(), here = g.stops.filter((s) => s.at <= g.total).length;
  const b = C.badges(evs(), Date.now());
  const pos = `<li class="here"><span class="mini">${engine(kid().engine)}</span><b>${plural(g.total, 'ticket')}</b></li>`;
  return `<div class="wrap top"><h1>Reward route</h1>
    <p class="lede">Pee, trying, staying dry and a train wash earn 1 ticket. Poop earns 2. Asking to go adds 1 more. Accidents never take tickets away.</p>
    <ol class="route">${g.stops.map((s, i) => `${i === here ? pos : ''}<li class="${s.at <= g.total ? 'done' : ''}"><i class="dot"></i><button class="stopname" data-act="stopedit" data-id="${esc(s.id)}"><b>${esc(s.name)}</b><small>${esc(s.reward)}</small></button>${s.at <= g.total ? (s.claimed ? '<span class="tag">Given</span>' : `<button class="give" data-act="give" data-id="${esc(s.id)}">Give reward</button>`) : `<span class="need">${s.at}</span>`}</li>`).join('')}${here === g.stops.length ? pos : ''}</ol>
    <button class="btn" data-act="stopedit">Add a stop</button>
    ${cargoHtml()}
    ${cheers().length ? `<h2>Encouragement</h2><ul class="cheers">${cheers().map((c) => `<li><button data-act="cheer" data-id="${esc(c.id)}"><span class="cart">${cheerArt[c.kind]}</span><span class="txt"><b>${esc(c.from)}${c.seen ? '' : ' (new)'}</b><small>${esc(c.msg || C.CHEERS[c.kind])}</small></span><time>${new Date(c.t).toLocaleDateString([], { month: 'short', day: 'numeric' })}</time></button></li>`).join('')}</ul>` : ''}
    <h2>Conductor badges</h2><p class="lede">${b.filter((x) => x.got).length} of ${b.length} earned.</p>
    <ul class="badges">${b.map((x) => `<li class="${x.got ? 'got' : ''}"><b>${x.name}</b><small>${x.how}</small><span class="sr">${x.got ? 'Earned' : 'Not yet'}</span></li>`).join('')}</ul></div>`;
}

/* ---------- progress ---------- */
const SER = [['pee', 'Pee'], ['poop', 'Poop'], ['accidents', 'Accidents']];
const legend = `<div class="legend">${SER.map(([k, l]) => `<span><i class="s-${k}"></i>${l}</span>`).join('')}</div>`;
function columns(ds) {
  const W = 340, H = 150, base = 126, top = 10, left = 22;
  const max = Math.max(4, ...ds.map((d) => d.pee + d.poop + d.accidents)), step = Math.ceil(max / 4), hi = step * 4;
  const slot = (W - left) / ds.length, bw = Math.min(24, slot * 0.66), y = (v) => ((base - top) * v) / hi;
  const grid = [0, 1, 2, 3, 4].map((i) => `<path class="grid" d="M${left} ${base - y(i * step)}H${W}"/><text x="${left - 5}" y="${base - y(i * step) + 4}" text-anchor="end">${i * step}</text>`).join('');
  const every = ds.length > 14 ? 5 : ds.length > 7 ? 2 : 1;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="group" aria-label="Potty trips and accidents per day">${grid}${ds.map((d, i) => {
    const x = left + slot * i + (slot - bw) / 2; let at = base;
    const segs = SER.filter(([k]) => d[k]), body = segs.map(([k], j) => {
      const h = y(d[k]) - (j ? 2 : 0), end = j === segs.length - 1, y0 = at - y(d[k]); at = y0;
      const r = end ? Math.min(4, bw / 2, h) : 0;
      return `<path class="s-${k}" d="M${x} ${y0 + h}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>`;
    }).join('');
    const lab = new Date(d.start).toLocaleDateString([], ds.length > 7 ? { day: 'numeric' } : { weekday: 'short' });
    const tip = `${dayName(d.start)}: ${d.pee} pee, ${d.poop} poop, ${plural(d.accidents, 'accident')}`;
    return `<g class="col" data-act="tip" data-tip="${esc(tip)}" tabindex="0" role="button" aria-label="${esc(tip)}"><rect x="${left + slot * i}" y="0" width="${slot}" height="${H}" fill="transparent"/>${body}${(ds.length - 1 - i) % every ? '' : `<text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${lab}</text>`}</g>`;
  }).join('')}</svg>`;
}
function progress() {
  const now = Date.now(), k = kid(), all = evs(), s = C.summary(all, range, now), list = s.ds.flatMap((d) => d.list);
  const blocks = C.byBlock(list), bmax = Math.max(1, ...blocks.map((b) => b.pee + b.poop + b.accidents));
  const facts = [
    s.rate !== null && ['Made it to the potty', `${s.rate}%`], ['Potty trips', s.potty], ['Accidents', s.accidents],
    ['Clear days', s.greenDays], s.self !== null && ['Asked to go', `${s.self}%`],
    s.gap && ['Usual time between pees', span(s.gap)], s.dryNaps && ['Dry naps', s.dryNaps], s.dryNights && ['Dry nights', s.dryNights],
    s.lastPoop && ['Last poop', now - s.lastPoop < C.HOUR ? 'Just now' : `${span(now - s.lastPoop)} ago`],
  ].filter(Boolean);
  const past = [...s.ds].reverse().filter((d) => d.list.length);
  return `<div class="wrap top"><h1>Progress</h1>
    <div class="seg" role="group" aria-label="Date range">${[7, 14, 30].map((n) => `<button data-act="range" data-n="${n}" aria-pressed="${n === range}">${n} days</button>`).join('')}</div>
    ${s.poopLate ? `<p class="note"><b>No poop logged in 3 days or more.</b> Holding it is common during potty training. If ${esc(k.name)} seems uncomfortable, has hard or painful poops, or it keeps happening, call your pediatrician.</p>` : ''}
    ${!list.length ? '<p class="none">Nothing logged in this stretch yet. Charts fill in as you log trips.</p>' : `
    <h2>Day by day</h2>${legend}${columns(s.ds)}<p id="tip" class="tip" aria-live="polite">Tap a day for its numbers.</p>
    <dl class="facts">${facts.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
    <p class="fine">A clear day has 3 or more potty trips and no accidents.</p>
    <h2>Time of day</h2><p class="lede">When accidents bunch up in one row, try a potty stop just before it.</p>
    <table class="blocks"><thead><tr><th>Time</th><th aria-label="Chart"></th>${SER.map(([, l]) => `<th>${l}</th>`).join('')}</tr></thead><tbody>${blocks.filter((b, i) => i || b.pee + b.poop + b.accidents).map((b) => `<tr><th>${b.label}</th><td class="bar"><span>${SER.map(([q]) => (b[q] ? `<i class="s-${q}" style="width:${(100 * b[q]) / bmax}%"></i>` : '')).join('')}</span></td>${SER.map(([q]) => `<td>${b[q]}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <h2>Logbook</h2>${past.map((d, i) => `<details ${i ? '' : 'open'}><summary><b>${dayName(d.start)}</b><span>${d.potty} potty, ${plural(d.accidents, 'accident')}</span></summary>${timeline([...d.list].reverse())}</details>`).join('')}`}
    <button class="btn" data-act="add">Add an earlier trip</button></div>`;
}

/* ---------- follow link and encouragement ---------- */
const cheers = () => C.cheersFor(state, kid().id);
const followOf = (id = kid().id) => { const f = state.follows[id]; return f && !f.del && f.view && f.key ? f : null; };
const followUrl = (f) => `${location.origin}/follow#${f.view}`;
function mailCard() {
  const n = cheers().filter((c) => !c.seen);
  if (!n.length) return '';
  const from = [...new Set(n.map((c) => c.from))];
  return `<button class="mail" data-act="cheer" data-id="${esc(n[n.length - 1].id)}"><span class="cart">${cheerArt[n[n.length - 1].kind]}</span><span class="txt"><b>${n.length === 1 ? 'A cheer has arrived' : `${n.length} cheers have arrived`}</b><small>From ${esc(from.slice(0, 2).join(' and '))}${from.length > 2 ? ` and ${from.length - 2} more` : ''}</small></span></button>`;
}
function followHtml() {
  const k = kid(), f = followOf(), name = esc(k.name);
  return `<h2>Family and friends</h2>${f ? `<p>${name}'s follow link is on. Anyone who has it can watch the train and send a cheer. They can't change anything.</p>
    <div class="btns"><button class="btn main" data-act="followlink">Send the link</button><button class="btn" data-act="followsee">See what they see</button></div>
    <label class="row">Show accident counts<input type="checkbox" data-change="fopt" data-k="accidents" ${f.accidents ? 'checked' : ''}></label>
    <label class="row">Allow encouragement<input type="checkbox" data-change="fopt" data-k="cheers" ${f.cheers ? 'checked' : ''}></label>
    <p class="fine" id="follownote">${esc(followNote || 'Updates by itself after you log a trip.')}</p>
    <button class="btn danger" data-act="followoff">Turn off this link</button>`
  : `<p>Give grandparents and friends a view-only page for ${name}. It updates by itself when you log a trip, and they can send encouragement back.</p>
    <p class="fine">They see ${name}'s first name, today's trips (pee, poop, tries and dry checks) and surprises, the latest trip's time, this week's totals, tickets, badges and the next reward. Notes and poop type are never shared, and accident counts stay hidden unless you turn them on.</p>
    <button class="btn main" data-act="followon">Create a follow link</button>`}`;
}
function cheerSheet(id) {
  const c = state.cheers[id]; if (!c || c.del) return;
  const line = c.msg || C.CHEERS[c.kind];
  openSheet(`<div class="cheer">${cheerArt[c.kind]}<h2>${C.CHEERS[c.kind]}</h2>${c.msg ? `<p class="says">${esc(c.msg)}</p>` : ''}<p>From ${esc(c.from)}</p>
    <div class="btns">${'speechSynthesis' in window ? `<button class="btn main" data-act="speak" data-say="${esc(`${c.from} says: ${c.msg ? `${C.CHEERS[c.kind]} ${line}` : line}`)}">Read it aloud</button>` : ''}<button class="btn" data-act="cheernext">${cheers().some((x) => !x.seen && x.id !== id) ? 'Next cheer' : 'Done'}</button><button class="btn danger" data-act="cheerdel" data-id="${esc(id)}">Delete</button></div></div>`);
  if (!c.seen) { put('cheers', id, { seen: true }); render(true); whistle(); }
}

/* ---------- notifications ---------- */
const hourName = (h) => new Date(2026, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' });
const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isApple = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
function notifyHtml() {
  const k = kid(), hours = (name, now, from, to) => `<select data-change="${name}" aria-label="${name === 'wake' ? 'Start' : 'End'}">${Array.from({ length: to - from + 1 }, (_, i) => from + i).map((h) => `<option value="${h}" ${h === now ? 'selected' : ''}>${hourName(h)}</option>`).join('')}</select>`;
  if (!canPush) return isApple ? `<p>On an iPhone or iPad, notifications only work when the app is on your Home Screen (iOS 16.4 or later).</p>
      <ol class="how"><li>${phone.share ? 'Copy your family code below.' : 'Get a family code, so your log comes with you.'}</li><li>In Safari, tap the Share button, then Add to Home Screen.</li><li>Open Potty Express from the Home Screen and join with the code.</li><li>Come back to this spot there and turn on notifications.</li></ol>
      ${phone.share ? `<p class="code">${esc(phone.share)}</p><button class="btn main" data-act="copycode">Copy code</button>` : '<button class="btn main" data-act="shareon">Get a family code</button><p class="fine">This turns on caregiver sharing. Your log is kept online so the Home Screen app can load it, and only someone with the code can open it.</p>'}`
    : '<p>This browser can\'t show notifications. Try opening the app in Chrome or Safari.</p>';
  if (!phone.push) return `<p>Get a notification on this phone when it's time for ${esc(k.name)} to go, even with the app closed.</p><button class="btn main" data-act="pushon">Turn on notifications</button>`;
  return `<p>Notifications are on for this phone. They can arrive up to a minute after the timer runs out, and stop if you turn the timer off.</p>
    <div class="row">Notify between<span class="hours">${hours('wake', k.wake, 0, 23)} and ${hours('bed', k.bed, 1, 24)}</span></div>
    ${k.wake >= k.bed ? '<p class="err">The end time needs to be later than the start time.</p>' : ''}
    <div class="btns"><button class="btn main" data-act="pushtest">Send a test</button><button class="btn" data-act="pushoff">Turn off</button></div>`;
}
const hex = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
/** Phones sharing a log share reminders too, so a trip logged on one resets the timer for all. */
function groupId() { if (!phone.share && !phone.alone) { phone.alone = C.newCode() + C.newCode(); savePhone(); } return hex(`remind:${phone.share || phone.alone}`); }
function dues() {
  const now = Date.now(), out = {};
  for (const k of Object.values(state.kids)) out[k.id] = k.del ? { due: 0 } : { due: C.notifyAt(k, C.eventsFor(state, k.id), now), name: k.name };
  return out;
}
async function subscription() {
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready;
  return (await reg.pushManager.getSubscription()) || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: (await post('/api/remind', { op: 'key' })).key });
}
async function enroll() {
  const group = await groupId(), d = dues(), sub = (await subscription()).toJSON();
  await post('/api/remind', { op: 'on', group, device: phone.device, sub, dues: d });
  if (phone.group && phone.group !== group) await post('/api/remind', { op: 'off', group: phone.group, device: phone.device }).catch(() => {});
  phone.group = group; phone.push = true; phone.duesSent = JSON.stringify(d); savePhone();
}
let duesRun = Promise.resolve();
/** Send the next potty time straight away: the phone may be back in a pocket a second later. */
function sendDues() { duesRun = duesRun.then(async () => {
  if (!phone.push && !phone.share) return;
  try {
    if (phone.push && phone.group !== await groupId()) return void await enroll();
    const d = dues(), sig = JSON.stringify(d);
    if (sig === phone.duesSent) return;
    await post('/api/remind', { op: 'due', group: await groupId(), dues: d }, true);
    phone.duesSent = sig; savePhone();
  } catch { /* tried again on the next refresh */ }
}); return duesRun; }

/* ---------- mystery cargo ---------- */
const boxes = () => evs().filter((e) => e.box && !e.prize);
const foundIds = () => evs().map((e) => e.prize).filter(Boolean);
function say(text) { if (!phone.sound || !('speechSynthesis' in window)) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 0.9; speechSynthesis.speak(u); }
function crateCard() {
  const n = boxes().length;
  return n ? `<button class="mail cratecard" data-act="crate"><span class="cart wiggle">${crate}</span><span class="txt"><b>Open the mystery crate!</b><small>${n === 1 ? "What's inside?" : `${n} crates are waiting`}</small></span></button>` : '';
}
let taps = 0, opening = '';
function drawCrate() {
  const e = state.events[opening], d = $('#ride'), p = e && P.prize(e.prize);
  if (!e || e.del) return d.close();
  d.innerHTML = `<div class="ride cratebox"><button class="x" data-act="rideclose">Close</button>${p ? `<h2>${p.rare ? 'Super rare!' : 'Look what you found!'}</h2><div class="prize ${p.rare ? 'rare' : ''}">${p.e}</div><p><b>It's ${p.label}!</b></p>
      ${e.treat ? `<div class="treat"><b>Special delivery</b><span>${esc(e.treat)}</span></div>` : ''}<button class="btn main" data-act="cratenext">${boxes().length ? 'Open the next crate' : 'Put it on the train'}</button>`
    : `<h2>${['Tap the crate!', 'Again!', 'One more!'][taps]}</h2><button class="bigcrate t${taps}" data-act="cratetap" aria-label="Tap the crate">${crate}</button><p>What could be inside?</p>`}</div>`;
  if (!d.open) d.showModal();
}
function openCrate() { const b = boxes(); if (!b.length) return false; opening = b[0].id; taps = 0; drawCrate(); return true; }
function cargoHtml() {
  const f = foundIds(), has = new Set(f), k = kid();
  const seen = new Set(evs().filter((e) => e.kind !== 'accident').map((e) => P.placeFor(C.dayStart(e.t))));
  return `<h2 id="cargo">Cargo collection</h2><p class="lede">${has.size} of ${P.PRIZE_COUNT} found. Every trip, try, dry check and train wash earns a mystery crate.</p>
    ${boxes().length ? crateCard() : ''}${P.PRIZE_SETS.map((s) => `<h3>${s.name}</h3><ul class="cargo">${s.items.map((p) => `<li class="${has.has(p.id) ? 'got' : ''}" role="img" aria-label="${has.has(p.id) ? p.label : 'Not found yet'}">${has.has(p.id) ? p.e : '?'}</li>`).join('')}</ul>`).join('')}
    <h2>Places visited</h2><p class="lede">A new place every day. ${seen.size} of ${P.PLACES.length} so far.</p><ul class="places">${P.PLACES.map((id) => `<li class="${seen.has(id) ? 'got' : ''}"><span>${seen.has(id) ? P.stamp(id) : '?'}</span><small>${seen.has(id) ? P.placeName(id) : 'Not yet'}</small></li>`).join('')}</ul>
    <h2>Special deliveries</h2><p class="lede">${k.odds === 'off' || !k.treats.length ? 'Off. Crates only hold cargo.' : `${k.odds === 'often' ? 'About one crate in three' : 'About one crate in six'} also brings a real-life surprise from your list: ${esc(k.treats.slice(0, 3).join(', ').toLowerCase())}${k.treats.length > 3 ? ' and more' : ''}.`}</p><button class="btn" data-act="treatedit">Edit deliveries</button>`;
}
function treatSheet() {
  const k = kid();
  openSheet(`<form data-form="treats"><h2>Special deliveries</h2><p>Small, quick things you can do right away. One per line.</p><label>Surprises<textarea name="treats" rows="9" maxlength="2000">${esc(k.treats.join('\n'))}</textarea></label>
    <fieldset><legend>How often</legend>${radios('odds', k.odds, [['off', 'Off'], ['some', 'Sometimes'], ['often', 'Often']])}</fieldset><div class="btns"><button class="btn main">Save</button><button type="button" class="btn" data-act="close">Cancel</button></div></form>`);
}

/* ---------- train wash: something to do, and be in charge of, while being wiped ---------- */
const WAYS = [['water', 'Warm water'], ['wipe', 'Soft wipe'], ['me', 'I go first']];
const MUD = [[22, 30], [14, 52], [33, 58], [44, 38], [55, 60], [63, 36], [74, 54], [84, 40]];
let washWay = '', mud = [], fromRide = false;
function drawWash() {
  const d = $('#ride'), left = mud.filter(Boolean).length;
  d.innerHTML = `<div class="ride washbox"><button class="x" data-act="rideclose">Close</button>${!washWay ? `<h2>Train wash!</h2><p>You're the boss. How should we wash?</p><div class="ways">${WAYS.map(([id, l]) => `<button data-act="washway" data-k="${id}">${{ water: dropBig, wipe: steps[3][1], me: handBig }[id]}<b>${l}</b></button>`).join('')}</div>`
    : `<h2>${left ? 'Tap the mud!' : 'Sparkly clean!'}</h2><p>${{ water: 'Warm water wash', wipe: 'Soft wipe wash', me: 'You go first, then a grown-up helps' }[washWay]}</p>
      <div class="muddy ${left ? '' : 'clean'}">${engine(kid().engine)}${mud.map((m, i) => (m ? `<button data-act="scrub" data-i="${i}" style="left:${MUD[i][0]}%;top:${MUD[i][1]}%" aria-label="Mud"></button>` : `<i style="left:${MUD[i][0]}%;top:${MUD[i][1]}%"></i>`)).join('')}</div>
      ${left ? '' : '<button class="toot" data-act="remud">Muddy it again!</button>'}<button class="btn main" data-act="washdone">All clean</button>`}</div>`;
  if (!d.open) d.showModal();
}
const dropBig = '<svg viewBox="0 0 80 80" aria-hidden="true"><path d="M40 8c8 16 22 26 22 42a22 22 0 0 1-44 0c0-16 14-26 22-42z" fill="#4f8fc6" stroke="#22304f" stroke-width="4"/><path d="M30 52q2 10 12 11" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/></svg>', handBig = cheerArt.five;

/* ---------- ride (picture steps for the child) ---------- */
let step = -1, washTimer;
const rideIntro = () => `<div class="wrap top ridehome"><h1>Potty ride</h1><p class="lede">Hand over the phone. Six big pictures walk ${esc(kid().name)} through a potty trip, with a whistle to pull, a train wash and a hand washing countdown.</p>
  <div class="poster">${steps[1][1]}</div><button class="btn main" data-act="ride">Start the ride</button>
  <h2>Train wash</h2><p class="lede">For wiping, and for diaper changes too. ${esc(kid().name)} picks how to wash, then taps the mud off the train while you clean up. Finishing earns a crate.</p><button class="btn main" data-act="washopen">Start a train wash</button>
  <h2>The six stops</h2><ol class="six">${steps.map(([n, art]) => `<li>${art}<span>${n}</span></li>`).join('')}</ol></div>`;
function drawRide() {
  clearInterval(washTimer);
  const d = $('#ride'), last = step === steps.length;
  d.innerHTML = `<div class="ride"><button class="x" data-act="rideclose" aria-label="Close">Close</button>
    ${last ? `<h2>All done!</h2><p>What happened?</p><div class="log ridepick">${['pee', 'poop', 'both', 'try'].map((q) => `<button class="${q === 'pee' || q === 'poop' ? `big ${q}` : ''}" data-act="ridelog" data-k="${q}">${icon[q]}${{ pee: 'Pee', poop: 'Poop', both: 'Both', try: 'I tried' }[q]}</button>`).join('')}</div>`
    : `<h2>${steps[step][0]}</h2><div class="pic">${steps[step][1]}</div>
      ${step === 2 ? '<button class="toot" data-act="toot">Toot toot!</button>' : ''}${step === 3 ? '<button class="toot" data-act="ridewash">Wash the train</button>' : ''}${step === 5 ? '<button class="toot" data-act="wash" id="wash">Start 20 seconds</button>' : ''}
      <button class="btn main" data-act="ridenext">${step === 5 ? 'All done' : 'Next stop'}</button>`}
    <div class="track" aria-hidden="true"><span style="left:calc((100% - 100px) * ${step / steps.length})">${engine(kid().engine)}</span></div></div>`;
  if (!d.open) d.showModal();
}
function wash() {
  let n = 20; clearInterval(washTimer);
  const show = () => { const b = $('#wash'); if (!b) return clearInterval(washTimer); b.textContent = n ? `Scrub, scrub! ${n}` : 'Squeaky clean!'; };
  show(); washTimer = setInterval(() => { n--; show(); if (n <= 0) { clearInterval(washTimer); whistle(); } }, 1000);
}

/* ---------- more ---------- */
const READY = ['Stays dry for 2 hours or wakes dry from naps', 'Notices or tells you about a wet or dirty diaper', 'Can walk to the potty and sit down', 'Can pull pants down with a little help', 'Follows simple two-step directions', 'Shows interest in the potty or in underwear', 'Poops at fairly predictable times'];
const GUIDE = [
  ['Getting started', ['Let them sit on the potty in clothes first, then without.', 'Offer a sit after waking, after meals, before leaving the house and before bed.', 'Keep sits short, about 3 to 5 minutes, and let them get up when they want.', 'Dress them in pants they can pull down alone.']],
  ['When accidents happen', ['Stay matter-of-fact: "Pee goes in the potty. Let\'s get dry clothes."', 'Skip punishment and shaming. They tend to slow things down.', 'Check the Time of day chart and move a potty stop earlier.', 'Pack two full outfits and a wet bag for outings.']],
  ['Poop trouble', ['Many kids master pee first. Poop often takes longer.', 'Give feet something solid to push on, like a step stool.', 'If they will only poop in a diaper, let them do it in the bathroom, then work toward sitting.', 'Painful, hard or skipped poops are worth a call to the pediatrician.']],
  ['Hates being wiped', ['When skin is sore, skip wiping. Rinse with warm water in the tub or from a squirt bottle, pat dry, then add a thick layer of zinc oxide or petroleum jelly.', 'Sore or scared? Take a break from potty training until it has healed. Turn the timer off on the Today screen.', 'On other days, try warm water first, then pat dry. If you use wipes, pick ones with no fragrance or alcohol.', 'Warm the wipe in your hand and say what you are about to do before you touch.', 'Let them choose how, and let them do the first wipe. You finish.', 'Agree on a number, like three wipes, and count them out loud.', 'Practice on a doll or a muddy toy train when nobody needs wiping.', 'If wiping is the scary part, a poop in a diaper is fine for now. Pooping comfortably matters more than where.', 'Look for a rash, redness or a small tear. If wiping or pooping hurts, poops are hard, or you see blood, call the pediatrician.']],
  ['Naps and nights', ['Night dryness usually comes well after daytime dryness, and that is normal.', 'Keep using a diaper or training pants for sleep until mornings are regularly dry.', 'Protect the mattress and make a potty stop the last thing before bed.']],
  ['Slipping back', ['Travel, illness, a new sibling or a new routine can bring accidents back for a while.', 'Shorten the timer for a few days and go back to basics.', 'Call the pediatrician about pain, sudden constant wetting, blood, fever, or a big change after months of being dry.']],
];
function more() {
  const k = kid();
  return `<div class="wrap top"><h1>More</h1>
    <h2>Potty timer</h2><label class="row">Time between potty stops<select data-change="interval">${[15, 20, 30, 45, 60, 75, 90, 120, 150, 180].map((m) => `<option value="${m}" ${m === k.interval ? 'selected' : ''}>${span(m * 60e3)}</option>`).join('')}</select></label>
    <label class="row">Whistle and timer bell<input type="checkbox" data-change="sound" ${phone.sound ? 'checked' : ''}></label>
    <p class="fine">The timer restarts by itself each time you log a trip.</p>
    <h2 id="notify">Potty time notifications</h2>${notifyHtml()}
    <h2>Children</h2>${kids().map((x) => `<button class="row" data-act="kidedit" data-id="${esc(x.id)}"><span class="mini">${engine(x.engine)}</span>${esc(x.name)}<span class="go">Edit</span></button>`).join('')}<button class="btn" data-act="kidedit">Add a child</button>
    ${followHtml()}
    <h2>Share with other caregivers</h2>${phone.share ? `<p>Sharing is on. Anyone with the link can see and change this log, so send it only to people you trust.</p>
      <div class="btns"><button class="btn main" data-act="sharelink">Send the link</button><button class="btn" data-act="sync">Sync now</button></div>
      <p class="fine" id="syncnote">${esc(syncNote || 'Syncs whenever the app is open.')}</p>
      <p class="fine">Family code, for an app added to the Home Screen:</p><p class="code">${esc(phone.share)}</p>
      <div class="btns"><button class="btn" data-act="shareleave">Stop on this phone</button><button class="btn danger" data-act="shareclose">Delete the shared copy</button></div>`
    : `<p>For people who help with potty trips. Turn on sharing so a partner, grandparent or sitter can log trips too. They can see and change everything.</p><button class="btn main" data-act="shareon">Turn on sharing</button>
      <form data-form="join" class="join"><label>Have a family code?<input name="code" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="20 letters and numbers"></label><button class="btn">Join</button></form>`}
    <h2>Ready to roll?</h2><p class="lede">Signs a child may be ready. There is no passing score, and no set age. Most of these most days is a good sign.</p>
    ${READY.map((r, i) => `<label class="check"><input type="checkbox" data-change="ready" data-i="${i}" ${k.ready.includes(i) ? 'checked' : ''}><span>${r}</span></label>`).join('')}
    <h2>Parent guide</h2>${GUIDE.map(([t, l]) => `<details><summary><b>${t}</b></summary><ul>${l.map((x) => `<li>${x}</li>`).join('')}</ul></details>`).join('')}
    <p class="fine">General tips, not medical advice.</p>
    <h2>Your data</h2><div class="btns"><button class="btn" data-act="csv">Export for spreadsheet</button><button class="btn" data-act="backup">Save a backup</button><label class="btn file">Restore a backup<input type="file" accept="application/json,.json" data-change="restore"></label></div>
    <p class="fine">Phones can clear website data after long gaps. Add the app to your Home Screen, turn on sharing, or save a backup now and then.</p></div>`;
}

/* ---------- render ---------- */
const views = { today, rewards, progress, ride: rideIntro, more };
const NAV = [['today', 'Today'], ['rewards', 'Rewards'], ['ride', 'Ride'], ['progress', 'Progress'], ['more', 'More']];
function render(quiet) {
  if (!kid()) { $('#view').innerHTML = ''; $('#nav').innerHTML = ''; return welcome(); }
  const a = document.activeElement;
  if (quiet && a && a !== document.body && $('#view').contains(a) && /INPUT|SELECT/.test(a.tagName)) return;
  $('#view').innerHTML = views[tab]();
  $('#nav').innerHTML = NAV.map(([id, label]) => `<button data-act="tab" data-tab="${id}" ${id === tab ? 'aria-current="page"' : ''}>${navIcon[id]}<span>${label}</span></button>`).join('');
}
function openSheet(html) { const d = $('#sheet'); d.innerHTML = html; if (!d.open) d.showModal(); d.scrollTop = 0; }
const closeSheet = () => $('#sheet').close();

const enginePick = (now) => `<fieldset><legend>Engine color</legend><div class="engines">${C.ENGINES.map((c) => `<label><input type="radio" name="engine" value="${c}" ${c === now ? 'checked' : ''}><span>${engine(c)}<em>${c[0].toUpperCase() + c.slice(1)}</em></span></label>`).join('')}</div></fieldset>`;
function welcome() {
  openSheet(`<form data-form="kid" class="welcome"><div class="hello">${engine('red')}</div><h2>All aboard the Potty Express</h2><p>Log potty trips, keep a timer going and grow a train one car at a time.</p>
    <label>Who's riding?<input name="name" required maxlength="30" autocomplete="off" placeholder="Child's first name"></label>${enginePick('red')}
    <button class="btn main">Start the train</button></form>
    <form data-form="join" class="join"><label>Already tracking on another phone?<input name="code" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Family code"></label><button class="btn">Join</button></form>`);
}
function kidSheet(id) {
  const k = state.kids[id];
  openSheet(`<form data-form="kid" data-id="${esc(id || '')}"><h2>${k ? `Edit ${esc(k.name)}` : 'Add a child'}</h2><label>First name<input name="name" required maxlength="30" autocomplete="off" value="${esc(k?.name)}"></label>${enginePick(k?.engine || 'blue')}
    <div class="btns"><button class="btn main">Save</button><button type="button" class="btn" data-act="close">Cancel</button></div>${k && kids().length > 1 ? `<button type="button" class="btn danger" data-act="kiddel" data-id="${esc(id)}">Delete ${esc(k.name)} and their log</button>` : ''}</form>`);
}
const radios = (name, now, opts) => `<div class="seg">${opts.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${v === now ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
function eventSheet(id) {
  const e = state.events[id] || { kind: 'potty', pee: true, poop: false, ctx: 'awake', where: '', self: false, stool: '', note: '', t: Date.now() };
  openSheet(`<form data-form="event" data-id="${esc(id || '')}" data-kind="${e.kind}"><h2>${id ? 'Trip details' : 'Add an earlier trip'}</h2>
    <fieldset><legend>What happened</legend>${radios('kind', e.kind, e.kind === 'wash' ? [['wash', 'Train wash']] : [['potty', 'Potty'], ['try', 'Tried'], ['accident', 'Accident'], ['dry', 'Dry']])}</fieldset>
    <label>Time<input type="datetime-local" name="t" required value="${localInput(e.t)}" max="${localInput(Date.now() + 60e3)}"></label>
    <div class="f-went"><label class="check"><input type="checkbox" name="pee" ${e.pee ? 'checked' : ''}><span>Pee</span></label><label class="check"><input type="checkbox" name="poop" ${e.poop ? 'checked' : ''}><span>Poop</span></label></div>
    <label class="check f-self"><input type="checkbox" name="self" ${e.self ? 'checked' : ''}><span>Asked to go (1 extra ticket)</span></label>
    <fieldset class="f-where"><legend>Where</legend>${radios('where', e.where, [['', 'Skip'], ['potty', 'Little potty'], ['toilet', 'Toilet'], ['out', 'Away']])}</fieldset>
    <fieldset class="f-ctx"><legend>When</legend>${radios('ctx', e.ctx, [['awake', 'Awake'], ['nap', 'Nap'], ['night', 'Night']])}</fieldset>
    <fieldset class="f-stool"><legend>Poop type</legend>${radios('stool', e.stool, [['', 'Skip'], ['hard', 'Hard'], ['soft', 'Soft'], ['loose', 'Loose']])}</fieldset>
    <label>Note<input name="note" maxlength="300" value="${esc(e.note)}" autocomplete="off"></label><p class="err" role="alert"></p>
    <div class="btns"><button class="btn main">Save</button><button type="button" class="btn" data-act="close">Cancel</button>${id ? `<button type="button" class="btn danger" data-act="del" data-id="${esc(id)}">Delete</button>` : ''}</div></form>`);
}
function stopSheet(id) {
  const s = state.stops[id];
  openSheet(`<form data-form="stop" data-id="${esc(id || '')}"><h2>${s ? 'Edit stop' : 'Add a stop'}</h2><label>Stop name<input name="name" required maxlength="40" value="${esc(s?.name)}" autocomplete="off"></label><label>Reward<input name="reward" required maxlength="80" value="${esc(s?.reward)}" autocomplete="off"></label><label>Tickets needed<input name="at" type="number" inputmode="numeric" required min="1" max="9999" value="${s?.at || Math.max(0, ...C.stopsFor(state, kid().id).map((x) => x.at)) + 25}"></label>
    <div class="btns"><button class="btn main">Save</button><button type="button" class="btn" data-act="close">Cancel</button>${s ? `<button type="button" class="btn danger" data-act="stopdel" data-id="${esc(id)}">Delete</button>` : ''}</div></form>`);
}

/* ---------- actions ---------- */
/** Save something that happened now. Everything except an accident earns a crate. */
function record(k, extra = {}) {
  const id = C.uid(), kind = { pee: 'potty', poop: 'potty', both: 'potty' }[k] || k;
  put('events', id, { kid: kid().id, t: Date.now(), kind, pee: k === 'pee' || k === 'both', poop: k === 'poop' || k === 'both', ctx: 'awake', box: kind !== 'accident', ...extra });
  return id;
}
function log(k, extra = {}) {
  const before = nextStop().ready.length, first = !C.days(evs(), 1, Date.now())[0].list.some((e) => e.kind !== 'accident'), id = record(k, extra), kind = state.events[id].kind;
  const e = state.events[id], got = C.tickets(e), arrived = nextStop().ready.length > before;
  tab = 'today'; render(); scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
  toast(kind === 'accident' ? 'Accident logged. Dry clothes, then back on track.' : `${arrived ? 'You reached a reward stop!' : first ? `The train is off to ${P.placeName(P.placeFor(C.dayStart(Date.now())))}!` : title(e) + '.'} ${plural(got, 'ticket')}.`, [['Undo', 'undo', id], ['Details', 'edit', id]]);
  if (kind === 'accident') return;
  whistle(); chug();
}
function chug() {
  const t = $('#train');
  if (t && !calm.matches) { t.classList.add('go'); t.addEventListener('animationend', (ev) => { if (ev.target === t) t.classList.remove('go'); }); }
}
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const dueIn = (min) => put('kids', kid().id, { dueAt: min ? Date.now() + min * 60e3 : 0, dueSet: Date.now() });

async function sendLink(text, url) {
  try { if (navigator.share) return await navigator.share({ title: 'Potty Express', text, url }); await navigator.clipboard.writeText(url); toast('Link copied.'); } catch (e) { if (e.name !== 'AbortError') openSheet(`<h2>Share this link</h2><p class="code">${esc(url)}</p><button class="btn" data-act="close">Close</button>`); }
}
/** Drop the link here and remember to close it on the server, even if that has to wait for a connection. */
function closeFollow(id) {
  const f = followOf(id); if (!f) return;
  phone.closing = [...phone.closing, { view: f.view, key: f.key }]; delete phone.published[f.view]; savePhone();
  remove('follows', id);
}

const pop = () => tone([[0, 0.2, [500 + Math.random() * 500]]]);
const acts = {
  crate: () => openCrate(),
  cratetap: () => {
    taps++; pop();
    if (taps < 3) return drawCrate();
    const k = kid(), id = opening, past = evs().filter((e) => e.prize);
    if (!state.events[id] || state.events[id].del) return $('#ride').close();
    if (!state.events[id].prize) put('events', id, { prize: P.pickPrize(foundIds()), treat: P.pickTreat(k.treats, k.odds, past.map((e) => e.treat)) });
    const e = state.events[id], p = P.prize(e.prize);
    drawCrate(); render(); whistle(); setTimeout(() => say(`It's ${p.label}!${e.treat ? ` And a special delivery: ${e.treat}!` : ''}`), 900);
  },
  cratenext: () => { if (!openCrate()) { $('#ride').close(); tab = 'today'; render(); chug(); } },
  treatedit: () => treatSheet(),
  washopen: () => { fromRide = false; washWay = ''; mud = MUD.map(() => 1); drawWash(); },
  ridewash: () => { fromRide = true; washWay = ''; mud = MUD.map(() => 1); drawWash(); },
  washway: (d) => { washWay = d.k; pop(); drawWash(); },
  scrub: (d) => { mud[+d.i] = 0; pop(); if (!mud.some(Boolean)) whistle(); drawWash(); },
  remud: () => { mud = MUD.map(() => 1); drawWash(); },
  washdone: () => {
    // One crate per wash, not one per tap of the button.
    const again = evs().some((e) => e.kind === 'wash' && Date.now() - e.t < 20 * 60e3);
    if (!again) record('wash');
    if (fromRide) { step = 4; return drawRide(); }
    render(); if (!openCrate()) $('#ride').close();
  },
  gopush: () => { acts.tab({ tab: 'more' }); $('#notify').scrollIntoView(); },
  nopush: () => { phone.nopush = true; savePhone(); render(); toast('You can turn this on later under More.'); },
  copycode: async () => { try { await navigator.clipboard.writeText(phone.share); toast('Code copied.'); } catch { toast('Press and hold the code to copy it.'); } },
  pushon: async () => {
    // Phones only show the permission question in direct answer to a tap, so ask before anything else.
    const ok = await Notification.requestPermission();
    if (ok !== 'granted') return toast(ok === 'denied' ? "Notifications are blocked for this app. Allow them in your phone's settings, then try again." : 'Notifications were not turned on.');
    try { await enroll(); render(); toast('Notifications are on. Try sending a test.'); } catch (e) { toast(e.message === 'full' ? 'This family already has 12 phones getting notifications.' : "Couldn't turn on notifications. Check your connection and try again."); }
  },
  pushoff: async () => {
    try {
      await post('/api/remind', { op: 'off', group: phone.group, device: phone.device });
      phone.push = false; phone.group = ''; phone.nopush = true; savePhone(); render(); toast('Notifications are off for this phone.');
      (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe();
    } catch { if (phone.push) toast("Couldn't reach the server, so notifications are still on. Try again when you're online."); }
  },
  pushtest: async () => {
    const go = async () => post('/api/remind', { op: 'test', group: phone.group, device: phone.device });
    try { try { await go(); } catch (e) { if (e.message !== 'gone') throw e; (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe(); await enroll(); await go(); } toast('Test sent. It should show up in a few seconds.'); } catch { toast("The test didn't go through. Check your connection and try again."); }
  },
  followon: async () => {
    const k = kid(); put('follows', k.id, { view: C.newCode(), key: C.newCode(), accidents: false, cheers: true, del: false });
    followNote = 'Setting up the link…'; render(); await hosting(); render(true);
  },
  followlink: async () => {
    const f = followOf(); if (!f) return;
    if (!phone.published[f.view]) { await hosting(); if (!phone.published[f.view]) return toast('The follow page is not ready yet. Check your connection and try again.'); }
    sendLink(`Follow ${kid().name}'s potty training train`, followUrl(f));
  },
  followsee: () => { const f = followOf(); if (f) open(followUrl(f), '_blank', 'noopener'); },
  followoff: async () => {
    if (!confirm('Turn off this link for everyone who has it? You can create a new one any time.')) return;
    closeFollow(kid().id); render(); await hosting();
    toast(phone.closing.length ? "You're offline, so the page is still up. It will close the next time this phone connects." : 'Follow link turned off.');
  },
  cheer: (d) => cheerSheet(d.id),
  cheernext: () => { speechSynthesis?.cancel?.(); const n = cheers().filter((c) => !c.seen).pop(); if (n) cheerSheet(n.id); else { closeSheet(); render(); } },
  cheerdel: (d) => { remove('cheers', d.id); closeSheet(); render(); toast('Cheer deleted.'); },
  speak: (d) => { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(d.say); u.rate = 0.9; speechSynthesis.speak(u); },
  tab: (d) => { tab = d.tab; render(); scrollTo(0, 0); $('#view').focus({ preventScroll: true }); },
  log: (d) => (d.k === 'dry' ? openSheet(`<h2>Stayed dry</h2><p>When was the dry stretch?</p><div class="btns col"><button class="btn main" data-act="dry" data-k="awake">While awake</button><button class="btn main" data-act="dry" data-k="nap">Through a nap</button><button class="btn main" data-act="dry" data-k="night">All night</button><button class="btn" data-act="close">Cancel</button></div>`) : log(d.k)),
  dry: (d) => { closeSheet(); log('dry', { ctx: d.k }); },
  undo: (d) => { remove('events', d.id); render(); toast('Removed.'); },
  edit: (d) => eventSheet(d.id), add: () => eventSheet(),
  del: (d) => { remove('events', d.id); closeSheet(); render(); toast('Trip deleted.', [['Undo', 'restore', d.id]]); },
  close: closeSheet,
  start: () => { dueIn(kid().interval); render(); }, snooze: () => { const left = C.dueAt(kid(), evs(), Date.now()) - Date.now(); dueIn(Math.max(0, left / 60e3) + 10); render(); }, stop: () => { dueIn(0); render(); },
  range: (d) => { range = +d.n; render(); },
  tip: (d) => { $('#tip').textContent = d.tip; },
  kids: () => (kids().length > 1 ? openSheet(`<h2>Who's riding?</h2>${kids().map((k) => `<button class="row" data-act="kidpick" data-id="${esc(k.id)}"><span class="mini">${engine(k.engine)}</span>${esc(k.name)}</button>`).join('')}<div class="btns"><button class="btn" data-act="kidedit">Add a child</button><button class="btn" data-act="close">Cancel</button></div>`) : kidSheet(kid().id)),
  kidpick: (d) => { phone.active = d.id; savePhone(); closeSheet(); render(); },
  kidedit: (d) => kidSheet(d.id),
  kiddel: (d) => { if (!confirm(`Delete ${state.kids[d.id].name} and every trip in their log? This can't be undone.`)) return; closeFollow(d.id); hosting(); for (const t of ['events', 'stops', 'cheers']) for (const r of C.live(state[t])) if (r.kid === d.id) state[t][r.id] = { id: r.id, u: Math.max(Date.now(), r.u + 1), del: true }; remove('kids', d.id); closeSheet(); render(); },
  stopedit: (d) => stopSheet(d.id), stopdel: (d) => { remove('stops', d.id); closeSheet(); render(); },
  give: (d) => { put('stops', d.id, { claimed: Date.now() }); render(); whistle(); toast(`${state.stops[d.id].reward} marked as given.`, [['Undo', 'ungive', d.id]]); },
  ungive: (d) => { put('stops', d.id, { claimed: 0 }); render(); },
  ride: () => { step = 0; drawRide(); }, ridenext: () => { step++; if (step === steps.length) whistle(); drawRide(); }, rideclose: () => $('#ride').close(),
  toot: whistle, wash, ridelog: (d) => { $('#ride').close(); log(d.k); openCrate(); },
  csv: () => download(`${kid().name.replace(/[^\p{L}\p{N}]+/gu, '-')}-potty-log.csv`, '\ufeff' + C.csv(evs()), 'text/csv'),
  backup: () => download('potty-express-backup.json', JSON.stringify(state), 'application/json'),
  shareon: () => { phone.share = C.newCode(); phone.pushed = false; phone.seen = ''; savePhone(); render(); sync(); sendDues(); },
  sharelink: () => sendLink(`Join ${kid().name}'s potty log`, `${location.origin}/#join=${phone.share}`),
  sync: () => sync(true),
  shareleave: () => { if (confirm('Stop syncing on this phone? The log stays here, and other phones keep sharing.')) unshare(); render(); },
  shareclose: async () => { if (!confirm('Delete the shared copy for everyone? Each phone keeps its own log, but they stop syncing. This link will not work again.')) return; try { await api({ close: true }); unshare(); render(); toast('Shared copy deleted.'); } catch { toast('Could not reach the server, so the shared copy is still there. Try again when online.'); } },
};
acts.restore = (d) => { const e = state.events[d.id]; const old = lastDeleted?.id === d.id ? lastDeleted : null; if (e && old) { put('events', d.id, { ...old, del: false }); render(); } };
let lastDeleted;
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  if (b.dataset.act === 'del') lastDeleted = { ...state.events[b.dataset.id] };
  if (b.closest('#toast')) $('#toast').innerHTML = '';
  acts[b.dataset.act]?.(b.dataset);
});
document.addEventListener('keydown', (ev) => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches?.('g[data-act]')) { ev.preventDefault(); acts.tip(ev.target.dataset); } });

const forms = {
  kid: (f, id) => {
    const name = f.get('name').trim(); if (!name) return;
    const isNew = !id, first = !kid(); id ||= C.uid();
    put('kids', id, { ...(isNew && { made: Date.now(), interval: 60 }), name, engine: f.get('engine') });
    if (isNew) { C.DEFAULT_STOPS.forEach(([at, n, reward], i) => { state.stops[`${id}-${i}`] = { id: `${id}-${i}`, u: 1, kid: id, at, name: n, reward, claimed: 0 }; }); changed(); phone.active = id; savePhone(); }
    closeSheet(); if (first) tab = 'today'; render(); if (first) whistle();
  },
  event: (f, id, form) => {
    const t = new Date(f.get('t')).getTime(), kind = f.get('kind'), went = kind === 'potty' || kind === 'accident';
    const pee = went && f.has('pee'), poop = went && f.has('poop'), err = $('.err', form);
    if (!Number.isFinite(t) || t > Date.now() + 120e3) { err.textContent = 'Pick a time that has already happened.'; return; }
    if (kind === 'potty' && !pee && !poop) { err.textContent = 'Choose pee, poop or both. If nothing came out, pick Tried.'; return; }
    const boxed = id ? state.events[id].box && kind !== 'accident' : kind !== 'accident';
    const same = id && localInput(state.events[id].t) === f.get('t');
    put('events', id || C.uid(), { kid: id ? state.events[id].kid : kid().id, t: same ? state.events[id].t : t, kind, box: boxed, pee, poop, self: (kind === 'potty' || kind === 'try') && f.has('self'), where: kind === 'potty' || kind === 'try' ? f.get('where') : '', ctx: kind === 'accident' || kind === 'dry' ? f.get('ctx') : 'awake', stool: poop ? f.get('stool') : '', note: f.get('note').trim() });
    closeSheet(); render(); toast('Saved.');
  },
  treats: (f) => { put('kids', kid().id, { treats: String(f.get('treats')).split('\n').map((t) => t.trim()).filter(Boolean), odds: f.get('odds') }); closeSheet(); render(); toast('Deliveries saved.'); },
  stop: (f, id) => { put('stops', id || C.uid(), { kid: kid().id, name: f.get('name').trim(), reward: f.get('reward').trim(), at: +f.get('at') }); closeSheet(); render(); },
  join: (f) => join(f.get('code')),
};
document.addEventListener('submit', (ev) => { const f = ev.target; if (!f.dataset.form) return; ev.preventDefault(); forms[f.dataset.form](new FormData(f), f.dataset.id, f); });
document.addEventListener('change', async (ev) => {
  const el = ev.target, c = el.dataset.change;
  if (el.name === 'kind' && el.form?.dataset.form === 'event') el.form.dataset.kind = el.value;
  if (c === 'interval') put('kids', kid().id, { interval: +el.value });
  if (c === 'wake' || c === 'bed') { put('kids', kid().id, { [c]: +el.value }); el.blur(); render(); }
  if (c === 'sound') { phone.sound = el.checked; savePhone(); if (el.checked) whistle(); }
  if (c === 'fopt') { put('follows', kid().id, { [el.dataset.k]: el.checked }); followNote = ''; }
  if (c === 'ready') { const i = +el.dataset.i, r = new Set(kid().ready); el.checked ? r.add(i) : r.delete(i); put('kids', kid().id, { ready: [...r] }); }
  if (c === 'restore' && el.files[0]) {
    try {
      const s = C.clean(JSON.parse(await el.files[0].text())); if (!Object.keys(s.kids).length) throw 0;
      state = C.merge(state, s); changed(); render(); toast('Backup restored and combined with this log.');
    } catch { toast("That file isn't a Potty Express backup."); }
    el.value = '';
  }
});
$('#sheet').addEventListener('cancel', (e) => { if (!kid()) e.preventDefault(); });
$('#ride').addEventListener('close', () => { clearInterval(washTimer); if (kid()) render(true); });

/* ---------- sharing ---------- */
async function post(url, body, keepalive = false) {
  const r = await fetch(url, { method: 'POST', keepalive, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'server'), { status: r.status });
  return data;
}
const api = (body) => post('/api/sync', { code: phone.share, device: phone.device, ...body });
const unshare = () => { phone.share = ''; phone.seen = ''; phone.pushed = false; syncNote = ''; savePhone(); sendDues(); };
let syncTimer, busy = false, synced = false;
function syncSoon() { if (phone.share) { clearTimeout(syncTimer); syncTimer = setTimeout(sync, 1500); } }
async function sync(loud) {
  if (!phone.share || busy) { if (busy) syncSoon(); return; }
  busy = true; const code = phone.share, sending = !phone.pushed;
  if (sending) { phone.pushed = true; savePhone(); }
  try {
    const r = await api({ seen: phone.seen, ...(sending && { state }) });
    if (code !== phone.share) return;
    if (r.states) { for (const s of r.states) state = C.merge(state, C.clean(s)); state = C.merge(state, C.clean(read(KEY))); write(KEY, state); }
    synced = true; phone.seen = r.tag; savePhone(); syncNote = `Last synced at ${clock(Date.now())}.`;
    if (r.states?.length && !$('#train.go')) render(true);
    if (loud === true) toast('Up to date.');
  } catch (e) {
    if (sending) { phone.pushed = false; savePhone(); }
    if (e.message === 'closed') { unshare(); render(true); toast('Sharing was turned off by someone in the family. Your log is still on this phone.'); }
    else {
      syncNote = { full: 'This family already has 12 phones, so this one is not syncing.', too_big: 'This log is too big to sync. Your copy on this phone is safe.' }[e.message] || 'Not synced yet. It will try again when you have a connection.';
      if (loud === true) toast(syncNote);
    }
  } finally { busy = false; const n = $('#syncnote'); if (n && syncNote) n.textContent = syncNote; }
}
/* Keeps each follow page current and brings in new cheers. */
let followNote = '', hostTimer, hostRun = null;
function hostSoon() { if (phone.closing.length || kids().some((k) => followOf(k.id))) { clearTimeout(hostTimer); hostTimer = setTimeout(hosting, 2500); } }
function hosting() { hostRun = (hostRun || Promise.resolve()).then(hostOnce, hostOnce); return hostRun; }
async function hostOnce() {
  for (const c of [...phone.closing]) {
    let done = true;
    try { await post('/api/follow', { op: 'close', view: c.view, key: c.key }); } catch (e) { done = [403, 404, 410].includes(e.status); }
    if (done) { phone.closing = phone.closing.filter((x) => x.view !== c.view); savePhone(); }
  }
  // A shared phone that hasn't caught up yet would publish old numbers.
  if (phone.share && !synced) return;
  let news = 0;
  for (const k of kids()) {
    const f = followOf(k.id); if (!f) continue;
    const ask = (x) => post('/api/follow', { op: 'host', view: f.view, key: f.key, ...x });
    try {
      const data = C.snapshot(k, C.eventsFor(state, k.id), C.stopsFor(state, k.id), f, Date.now()), sig = JSON.stringify(data);
      const { mail = [] } = await ask(phone.published[f.view] === sig ? {} : { data });
      phone.published[f.view] = sig; savePhone(); followNote = `Follow page up to date at ${clock(Date.now())}.`;
      const got = [];
      for (const m of mail) {
        if (!m || typeof m.id !== 'string') continue;
        got.push(m.id);
        if (!state.cheers[m.id]) { put('cheers', m.id, { kid: k.id, t: m.t, from: m.from, msg: m.msg, kind: m.kind, seen: false }); news++; }
      }
      // Only clear the mailbag once the cheers are safely stored here.
      if (got.length && !saveFailed) await ask({ got });
    } catch (e) {
      if (e.status === 410) { if (followOf(k.id)?.view === f.view) remove('follows', k.id); delete phone.published[f.view]; savePhone(); }
      else followNote = 'Follow page not updated yet. It will try again when you have a connection.';
    }
  }
  const n = $('#follownote'); if (n && followNote) n.textContent = followNote;
  if (news) { if (!$('#train.go')) render(true); toast(`${plural(news, 'new cheer')} for the train!`); }
}
async function join(raw) {
  const code = String(raw || '').trim().toLowerCase().replace(/^.*join=/, '');
  if (!/^[a-z2-9]{20}$/.test(code)) return toast("That code doesn't look right. It should be 20 letters and numbers.");
  if (code === phone.share) return;
  if (kid() && !confirm('Join this family log? Trips already on this phone will be combined with it and visible to everyone sharing it.')) return;
  const old = phone.share; phone.share = code;
  try {
    const r = await api({ join: true });
    for (const s of r.states || []) state = C.merge(state, C.clean(s));
    write(KEY, state); phone.pushed = false; phone.seen = r.tag; savePhone();
    if (kid()) closeSheet();
    render(); toast("You're on board. This phone now shares the family log."); sync(); sendDues();
  } catch (e) { phone.share = old; toast({ not_found: 'No family log uses that code. Check it and try again.', closed: 'That family log was closed. Ask for a new link.' }[e.message] || 'Could not connect. Check your internet and try again.'); }
}
function joinFromLink() {
  const m = location.hash.match(/^#join=(.+)$/); if (!m) return;
  history.replaceState(null, '', location.pathname); join(m[1]);
}
addEventListener('hashchange', joinFromLink);

/* ---------- clockwork ---------- */
let shownDay = C.dayStart(Date.now()), shownMin = 0;
setInterval(() => {
  if (!kid() || document.hidden) return;
  const now = Date.now();
  if (C.dayStart(now) !== shownDay) { shownDay = C.dayStart(now); render(true); }
  const due = C.dueAt(kid(), evs(), now);
  if (due && now >= due && chimed !== due) {
    chimed = due;
    if (now - due < 60e3) { bell(); if (tab !== 'today') toast('Potty time!'); }
  } else if (Math.floor(now / 10e3) === shownMin) return;
  shownMin = Math.floor(now / 10e3);
  const b = $('#board'); if (b && !b.contains(document.activeElement)) b.innerHTML = board();
}, 1000);
const refresh = async () => {
  await sync(); await hosting();
  if (phone.push && canPush && Notification.permission !== 'granted') { phone.push = false; savePhone(); render(true); }
  if (!phone.share || synced) await sendDues();
};
setInterval(() => { if (!document.hidden) refresh(); }, 60e3);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (kid()) render(true); refresh(); } });
addEventListener('online', refresh);

render(); joinFromLink(); refresh();
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('/sw.js').catch(() => {});
