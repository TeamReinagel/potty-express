// Surprises: what can be in a crate, special deliveries, and where the train goes each day.
const SETS = {
  Dinosaurs: [['trex', '🦖', 'a T. rex'], ['longneck', '🦕', 'a long-neck dinosaur'], ['croc', '🐊', 'a crocodile'], ['turtle', '🐢', 'a turtle'], ['lizard', '🦎', 'a lizard'], ['frog', '🐸', 'a frog']],
  'Up in the sky': [['plane', '✈️', 'an airplane'], ['heli', '🚁', 'a helicopter'], ['rocket', '🚀', 'a rocket'], ['saucer', '🛸', 'a flying saucer'], ['balloon', '🎈', 'a balloon'], ['eagle', '🦅', 'an eagle']],
  'Things that go': [['firetruck', '🚒', 'a fire truck'], ['tractor', '🚜', 'a tractor'], ['police', '🚓', 'a police car'], ['racecar', '🏎️', 'a race car'], ['bigtruck', '🚛', 'a big truck'], ['bike', '🚲', 'a bike']],
  Animals: [['penguin', '🐧', 'a penguin'], ['lion', '🦁', 'a lion'], ['elephant', '🐘', 'an elephant'], ['giraffe', '🦒', 'a giraffe'], ['monkey', '🐒', 'a monkey'], ['panda', '🐼', 'a panda']],
  'From the sea': [['octopus', '🐙', 'an octopus'], ['shark', '🦈', 'a shark'], ['whale', '🐳', 'a whale'], ['crab', '🦀', 'a crab'], ['fish', '🐠', 'a fish'], ['boat', '⛵', 'a sailboat']],
  Snacks: [['pizza', '🍕', 'a pizza'], ['donut', '🍩', 'a donut'], ['melon', '🍉', 'a watermelon'], ['cookie', '🍪', 'a cookie'], ['cheese', '🧀', 'some cheese'], ['berry', '🍓', 'a strawberry']],
  'Super rare': [['unicorn', '🦄', 'a unicorn'], ['dragon', '🐉', 'a dragon'], ['robot', '🤖', 'a robot'], ['crown', '👑', 'a golden crown'], ['rainbow', '🌈', 'a rainbow'], ['gem', '💎', 'a giant diamond']],
};
export const PRIZE_SETS = Object.entries(SETS).map(([name, list]) => ({ name, items: list.map(([id, e, label]) => ({ id, e, label, rare: name === 'Super rare' })) }));
const ALL = PRIZE_SETS.flatMap((s) => s.items);
const BY_ID = new Map(ALL.map((p) => [p.id, p]));
export const PRIZE_COUNT = ALL.length;
export const prize = (id) => BY_ID.get(id) || null;

/** Mostly something new, now and then a repeat, and about one in ten is rare. */
export function pickPrize(found, rnd = Math.random) {
  const has = new Set(found), any = (l) => l[Math.floor(rnd() * l.length)];
  const pool = rnd() < 0.1 ? ALL.filter((p) => p.rare) : ALL.filter((p) => !p.rare);
  const fresh = pool.filter((p) => !has.has(p.id)), rest = ALL.filter((p) => !has.has(p.id));
  if (rnd() < 0.85) return any(fresh.length ? fresh : rest.length ? rest : pool).id;
  return any(pool).id;
}

export const DEFAULT_TREATS = ['Dance party', 'Pick the next song', 'Call someone who loves you', 'Piggyback ride', 'Silly face contest', 'Pick the bedtime book', 'Blow bubbles', 'Airplane ride in the air'];
/** history: the treat (or '') from each opened crate, oldest first. */
export function pickTreat(treats, odds, history, rnd = Math.random) {
  if (!treats.length || odds === 'off') return '';
  const [chance, limit] = odds === 'often' ? [1 / 3, 3] : [1 / 6, 7];
  let since = 0;
  while (since < history.length && !history[history.length - 1 - since]) since++;
  if (!since && history.length) return ''; // never two in a row
  if (since < limit && rnd() >= chance) return '';
  const last = history[history.length - 1 - since], list = treats.length > 1 ? treats.filter((t) => t !== last) : treats;
  return list[Math.floor(rnd() * list.length)];
}

/* Scenes: drawn on a 400 x 236 stage, cropped at the sides on narrow screens. */
const at = (list, f) => list.map(([x, y, s = 1]) => `<g transform="translate(${x} ${y}) scale(${s})">${f}</g>`).join('');
const cloud = '<path d="M-26 8a10 10 0 0 1 4-19 15 15 0 0 1 28-3 12 12 0 0 1 20 11 6 6 0 0 1 0 11z" fill="#fff" opacity=".9"/>';
const SCENES = {
  snow: ['Snowy Mountains', '#b9dcf2', '#e8f2f8', `<path d="M-20 200L70 70l50 70 60-96 80 110 50-60 110 106z" fill="#7f9bb8"/><path d="M70 70l-22 32 14-6 10 10 12-10 10 8zM180 44l-24 38 14-6 12 12 14-12 12 8zM310 94l-18 22 12-4 8 8 10-8 8 6z" fill="#fff"/><path d="M0 190q100-34 200-8t200-10v64H0z" fill="#e8f2f8"/>${at([[40, 196], [120, 188, 0.8], [262, 194, 1.1], [360, 188, 0.8]], '<path d="M0-52l16 26H8l14 24h-44l14-24h-8z" fill="#2f7d5c"/><path d="M0-52l8 13-8 4-8-4z" fill="#fff"/>')}`],
  beach: ['Sunny Beach', '#8fd6f0', '#f2d58b', `<circle cx="318" cy="92" r="24" fill="#ffd34d"/><path d="M0 128h400v60H0z" fill="#2f9fc6"/><path d="M0 140q20-8 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0" fill="none" stroke="#bfe9f5" stroke-width="4"/><path d="M0 176q120-22 400-4v64H0z" fill="#f2d58b"/>${at([[70, 196], [344, 200, 0.8]], '<path d="M0 0q-8-44 6-84" fill="none" stroke="#9a6a3c" stroke-width="8"/><g fill="#2f8f55"><path d="M6-84q-34-20-50 8 26-14 50-8z"/><path d="M6-84q32-24 52 4-26-10-52-4z"/><path d="M6-84q-24 4-28 32 12-22 28-32zM6-84q26 6 30 32-14-20-30-32z"/></g>')}<g transform="translate(210 176)"><path d="M0 14V-26" stroke="#7a5a3e" stroke-width="4"/><path d="M-32-22q32-40 64 0z" fill="#d32f2f"/><path d="M-11-24q11-26 22 0z" fill="#fff"/></g>`],
  jungle: ['Dinosaur Jungle', '#bfe8c4', '#3f8a4a', `<path d="M0 130q50-50 100-20t100-10 100 14 100-20v142H0z" fill="#74bd74"/><g fill="#5a8f6b"><path d="M196 190v-34q-2-26 26-28h30q20 2 26 24l22 20q-24 2-32-8v26h-14v-20h-30v20z"/><path d="M204 150q-22-14-20-62-2-20 16-22 16-2 16 12h-18q4 34 28 56z"/><circle cx="203" cy="73" r="2.500" fill="#16233f"/></g><path d="M0 184q100-24 400-4v56H0z" fill="#3f8a4a"/>${at([[40, 196, 1.2], [120, 192, 0.8], [350, 196, 1.1]], '<g fill="#2c6b3a"><path d="M0 0q-30-24-36-52Q-8-36 0 0zM0 0q30-24 36-52Q8-36 0 0z"/><path d="M0 0q-12-36 0-66 12 30 0 66z"/></g>')}`],
  space: ['Outer Space', '#1b2450', '#8b8fae', `${at([[30, 40], [80, 90, 0.7], [140, 30, 0.8], [250, 96, 0.7], [290, 30], [370, 60, 0.8], [200, 120, 0.6], [340, 130, 0.7], [20, 130, 0.8]], '<path d="M0-6l1.800 4.200L6 0 1.800 1.800 0 6l-1.800-4.200L-6 0l4.200-1.800z" fill="#ffe48c"/>')}<circle cx="96" cy="96" r="28" fill="#e58a4a"/><path d="M52 106q44 6 90-22" fill="none" stroke="#ffe0b0" stroke-width="7" stroke-linecap="round"/><circle cx="322" cy="98" r="19" fill="#5aa9d6"/><path d="M309 92q10-8 18 0t10 12" fill="none" stroke="#7fd08a" stroke-width="7" stroke-linecap="round"/><path d="M0 182q90-26 200-8t200-8v70H0z" fill="#8b8fae"/><g fill="#6d7192"><ellipse cx="60" cy="196" rx="24" ry="7"/><ellipse cx="190" cy="190" rx="16" ry="5"/><ellipse cx="320" cy="196" rx="28" ry="7"/></g>`],
  desert: ['Cactus Desert', '#ffd9a0', '#dd9a55', `<circle cx="90" cy="96" r="26" fill="#fff0b8"/><path d="M150 186v-74h22V98h66v14h20v74zM318 186v-54h56v54z" fill="#c4653f"/><path d="M150 140h108v12H150zM318 152h56v9h-56z" fill="#dc8357"/><path d="M0 182q120-22 220-4t180-6v64H0z" fill="#dd9a55"/>${at([[56, 198], [294, 200, 0.85], [370, 196, 0.6]], '<path d="M0 0v-58M0-20h-18v-20M0-28h18v-18" fill="none" stroke="#3f8a55" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>')}`],
  city: ['Big City', '#a9d8ee', '#7d8797', `${at([[70, 86], [320, 92, 0.8]], cloud)}<g fill="#5b77a8"><path d="M10 200V126h48v74zM128 200V96h44v104zM252 200v-86h50v86zM350 200v-66h44v66z"/></g><g fill="#3d5686"><path d="M56 200v-50h62v50zM172 200v-62l34-24 34 24v62zM300 200v-46h46v46z"/></g><g fill="#ffe48c">${[[20, 136], [38, 136], [20, 156], [38, 156], [138, 108], [154, 108], [138, 128], [154, 128], [138, 148], [68, 162], [92, 162], [188, 146], [212, 146], [188, 166], [262, 126], [282, 126], [262, 146], [282, 146], [312, 164], [330, 164], [360, 146], [376, 146]].map(([x, y]) => `<path d="M${x} ${y}h9v10h-9z"/>`).join('')}</g><path d="M0 188h400v48H0z" fill="#7d8797"/>`],
  farm: ['Happy Farm', '#a9d8ee', '#7cbb52', `${at([[60, 88], [214, 84, 0.8]], cloud)}<path d="M0 156q100-34 200-10t200-14v104H0z" fill="#a6d36e"/><g transform="translate(292 184)"><path d="M-44 0v-48l22-26h44l22 26V0z" fill="#c9302c"/><path d="M-50-46l26-32h48l26 32" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d="M-16 0v-32h32V0zM-16-32L16 0M16-32L-16 0" fill="none" stroke="#fff" stroke-width="4"/></g><g transform="translate(116 186)"><path d="M-24-28h44q8 0 8 10v8h-52z" fill="#fff"/><path d="M-20-12V0M-8-12V0M10-12V0M22-12V0" stroke="#fff" stroke-width="7"/><path d="M24-36h18l4 18H26z" fill="#fff"/><circle cx="36" cy="-28" r="2.500" fill="#16233f"/><path d="M34-18h13v7H34z" fill="#f2a6a0"/><path d="M-16-28q8 12 16 0zM6-10q6-10 14 0z" fill="#16233f"/></g><path d="M0 184q140-12 400 0v52H0z" fill="#7cbb52"/>`],
  sea: ['Under the Sea', '#3fa7cc', '#e6cf96', `<path d="M60 0l-50 180h70L100 0zM240 0l-20 180h80L290 0z" fill="#fff" opacity=".12"/>${at([[50, 120], [146, 96, 0.7], [352, 118, 0.8]], '<path d="M-18 0q18-18 36 0l12-10v20L18 0Q0 18-18 0z" fill="#ff9d3c"/><path d="M-4-9v18" stroke="#fff" stroke-width="5"/><circle cx="-10" cy="-2" r="2" fill="#16233f"/>')}<g fill="none" stroke="#d8f3fb" stroke-width="3"><circle cx="100" cy="66" r="6"/><circle cx="112" cy="46" r="4"/><circle cx="300" cy="76" r="7"/><circle cx="312" cy="52" r="4"/></g><path d="M0 184q100-20 200-4t200-6v62H0z" fill="#e6cf96"/>${at([[26, 200], [184, 194, 0.8], [376, 198]], '<path d="M0 0q-12-18 0-36t0-34M14 0q-10-14 0-28t0-24" fill="none" stroke="#2f8f6b" stroke-width="8" stroke-linecap="round"/>')}${at([[100, 198], [290, 196, 1.1]], '<path d="M0 0v-24M0-10l-16-16M0-14l16-18M-16-26v-14M16-32v-12" fill="none" stroke="#e8617c" stroke-width="9" stroke-linecap="round"/>')}`],
  candy: ['Candy Hills', '#ffd3e4', '#f6a9c6', `<path d="M0 150q60-60 130-10t130-10 140 6v100H0z" fill="#c9a4e6"/><path d="M0 184q120-26 220-4t180-8v64H0z" fill="#f6a9c6"/>${at([[50, 196, 1.1], [330, 196]], '<path d="M0 0v-50" stroke="#fff" stroke-width="6"/><circle cy="-66" r="24" fill="#d32f2f"/><path d="M0-66m0 0a7 7 0 0 1 12 6 14 14 0 0 1-26-4 18 18 0 0 1 34-8" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>')}${at([[150, 194], [256, 196, 0.8]], '<path d="M-10 0v-44a12 12 0 0 1 24 0v8" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round"/><path d="M-10 0v-44a12 12 0 0 1 24 0v8" fill="none" stroke="#d32f2f" stroke-width="12" stroke-dasharray="8 9"/>')}`],
  volcano: ['Volcano Valley', '#ffb98a', '#6b5a50', `<path d="M96 200l74-108h60l74 108z" fill="#7a5348"/><path d="M170 92h60l12 18-12 20-10-14-12 34-14-32-14 16-20-22z" fill="#ff6a2b"/><path d="M182 88q-24-26 4-38-2-24 24-20 22-6 24 16 24 8 2 38z" fill="#fff" opacity=".8"/><path d="M0 200l40-60 50 60zM320 200l40-52 50 52z" fill="#94685a"/><path d="M0 186q120-16 400-2v52H0z" fill="#6b5a50"/><path d="M0 192q80-8 160 0t240-2" fill="none" stroke="#ff8a3c" stroke-width="5"/>`],
};
export const PLACES = Object.keys(SCENES);
export const placeName = (id) => SCENES[id]?.[0] || '';
const MYSTERY = ['', '#8d7fc4', '#4f8a5b', `<path d="M-10 236V120q60-90 170-70t150 20 100 20v146z" fill="#5f9d68"/><path d="M36 218v-56a50 50 0 0 1 100 0v56z" fill="#c9bfae"/><path d="M48 218v-54a38 38 0 0 1 76 0v54z" fill="#1c1a33"/>${at([[212, 128, 1], [300, 146, 0.8]], '<text text-anchor="middle" font-size="46" font-weight="900" fill="#ffe48c" font-family="Overpass, sans-serif">?</text>')}<path d="M0 200q200-14 400 0v36H0z" fill="#4f8a5b"/>`];
/** Everyone in the family sees the same place on the same date, and it changes every day. */
export const placeFor = (dayStart) => PLACES[Math.floor((dayStart + 12 * 3600e3) / 86400e3) % PLACES.length];
/** Attributes and artwork for a .scene; no id means the train hasn't left the tunnel yet. */
export function scene(id) {
  const [, sky, ground, art] = SCENES[id] || MYSTERY;
  return { style: `background:${sky};--ground:${ground}`, art: `<svg class="place" viewBox="0 0 400 236" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${art}</svg>` };
}
export const stamp = (id) => `<svg viewBox="60 40 280 196" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M0 0h400v236H0z" fill="${SCENES[id][1]}"/>${SCENES[id][3]}</svg>`;
