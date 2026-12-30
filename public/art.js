import { prize } from './play.js';
// All artwork is drawn here as inline SVG. Sizes come from CSS.
const wheel = (x, r = 9, y = 71) => `<g class="wheel" style="transform-origin:${x}px ${y}px"><circle cx="${x}" cy="${y}" r="${r}" fill="#22304f"/><circle cx="${x}" cy="${y}" r="${r * 0.55}" fill="#c9d3dd"/><path d="M${x - r * 0.55} ${y}h${r * 1.1}M${x} ${y - r * 0.55}v${r * 1.1}" stroke="#22304f" stroke-width="2"/></g>`;
const svg = (w, h, body, cls = '') => `<svg viewBox="0 0 ${w} ${h}" class="${cls}" aria-hidden="true" focusable="false">${body}</svg>`;
export const ENGINE_COLORS = { red: ['#d32f2f', '#9f1f24'], blue: ['#1f6fb2', '#144f82'], green: ['#2f7d4f', '#1f5a37'], purple: ['#7a4bb3', '#563184'] };

export function engine(color = 'red') {
  const [c, d] = ENGINE_COLORS[color] || ENGINE_COLORS.red;
  return svg(130, 82, `
    <path d="M0 62h8" stroke="#22304f" stroke-width="5"/>
    <rect x="6" y="56" width="104" height="9" rx="2" fill="#22304f"/>
    <path d="M108 55l18 17h-20z" fill="${d}"/>
    <rect x="46" y="30" width="62" height="27" rx="5" fill="${c}"/>
    <rect x="58" y="30" width="5" height="27" fill="#ffc533"/><rect x="88" y="30" width="5" height="27" fill="#ffc533"/>
    <path d="M10 18h38v39H10z" fill="${c}"/><rect x="17" y="24" width="23" height="17" rx="3" fill="#dff1fb"/>
    <circle cx="28" cy="34" r="6" fill="#f2c79b"/><path d="M20 30q8-9 16 0l3 1H20z" fill="#22304f"/>
    <path d="M4 18q0-7 7-7h37q7 0 7 7z" fill="${d}"/>
    <path d="M90 30V17h-4l-3-8h24l-3 8h-4v13z" fill="#22304f"/>
    <path d="M68 30v-4q0-6 6-6t6 6v4z" fill="#ffc533"/>
    <circle cx="109" cy="42" r="6" fill="#ffe48c" stroke="#22304f" stroke-width="2.5"/>
    ${wheel(24, 12, 68)}${wheel(54, 12, 68)}${wheel(80)}${wheel(101)}
    <path class="rod" d="M24 68h30" stroke="#c9d3dd" stroke-width="4" stroke-linecap="round"/>`);
}
const base = '<path d="M0 62h84" stroke="#22304f" stroke-width="5"/><rect x="5" y="56" width="74" height="8" rx="2" fill="#22304f"/>' + wheel(21) + wheel(63);
const dropAt = (x, y, s, f = '#fff') => `<path transform="translate(${x} ${y}) scale(${s})" d="M0-11C4-4 8 0 8 5a8 8 0 0 1-16 0c0-5 4-9 8-16z" fill="${f}"/>`;
const pile = (x, y, s, f = '#93481a') => `<g transform="translate(${x} ${y}) scale(${s})" fill="${f}"><rect x="-15" y="3" width="30" height="10" rx="5"/><rect x="-10.500" y="-4" width="21" height="9" rx="4.500"/><path d="M-6-3q-1-6 4-8 3-1 2-5 8 3 7 13z"/></g>`;
export const cars = {
  pee: () => svg(84, 82, base + `<rect x="8" y="27" width="68" height="29" rx="14" fill="#ffc533"/><rect x="35" y="21" width="14" height="8" rx="2" fill="#d99a00"/>${dropAt(42, 42, 1)}`),
  poop: () => svg(84, 82, base + `${pile(42, 24, 1.15)}<path d="M8 32h68l-7 24H15z" fill="#4f8fc6"/><path d="M27 34l3 20M57 34l-3 20" stroke="#2f6d9f" stroke-width="3"/>`),
  both: () => svg(84, 82, base + `${pile(26, 27, .85)}<path d="M8 34h34v22H8z" fill="#4f8fc6"/><rect x="42" y="27" width="35" height="29" rx="10" fill="#ffc533"/>${dropAt(60, 43, .8)}`),
  try: () => svg(84, 82, base + `<path d="M42 25l5.500 10.500 11.500 1.500-8.500 8 2 11.500L42 51l-10.500 5.500 2-11.500-8.500-8 11.500-1.500z" fill="#ffc533" stroke="#fff" stroke-width="2"/><path d="M9 56V45M75 56V45" stroke="#93481a" stroke-width="5"/>`),
  dry: () => svg(84, 82, base + `<rect x="8" y="26" width="68" height="30" rx="4" fill="#2f7d4f"/><rect x="4" y="21" width="76" height="7" rx="3" fill="#1f5a37"/><rect x="15" y="33" width="14" height="12" rx="2" fill="#dff1fb"/><rect x="35" y="33" width="14" height="12" rx="2" fill="#dff1fb"/><rect x="55" y="33" width="14" height="12" rx="2" fill="#dff1fb"/>`),
};
cars.wash = () => svg(84, 82, base + `<path d="M12 34h60l-5 22H17z" fill="#7fc4ea"/><g fill="#fff" stroke="#4f8fc6" stroke-width="2.500"><circle cx="26" cy="28" r="9"/><circle cx="43" cy="22" r="11"/><circle cx="60" cy="29" r="8"/></g>`);
const crateBody = '<rect x="0" y="0" width="60" height="44" rx="3" fill="#c98f4e"/><path d="M0 11h60M0 33h60" stroke="#93622d" stroke-width="3"/><path d="M0 0h60v44H0z" fill="none" stroke="#93622d" stroke-width="5" stroke-linejoin="round"/>';
const mark = '<path d="M24 17q0-8 7-8t7 7q0 5-7 8v4" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="31" cy="36" r="3" fill="#fff"/>';
cars.crate = () => svg(84, 82, base + `<g transform="translate(12 12)">${crateBody}${mark}</g>`);
cars.flat = () => svg(84, 82, base + '<path d="M9 56V44M75 56V44" stroke="#93481a" stroke-width="5"/>');
export const crate = svg(76, 60, `<g transform="translate(8 8)">${crateBody}${mark}</g>`);
export const icon = {
  wash: svg(32, 32, '<g fill="#dff1fb" stroke="#1f6fb2" stroke-width="2.500"><circle cx="12" cy="19" r="8"/><circle cx="22" cy="12" r="6"/><circle cx="24" cy="24" r="4"/></g>'),
  pee: svg(32, 32, dropAt(16, 17, 1.25, '#c98500')),
  poop: svg(32, 32, pile(16, 17, .92)),
  both: svg(32, 32, dropAt(9, 16, .85, '#c98500') + pile(21, 19, .66)),
  try: svg(32, 32, '<path d="M16 4l3.700 7.400 8.300 1.200-6 5.800 1.400 8.200L16 22.700l-7.400 3.900L10 18.400l-6-5.800 8.300-1.200z" fill="#2f7d4f"/>'),
  accident: svg(32, 32, '<path d="M4 23c0-4 5-4 7-6s6-3 9 0 8 2 8 6-6 5-12 5-12-1-12-5z" fill="#1f6fb2"/>' + dropAt(16, 9, .6, '#1f6fb2')),
  dry: svg(32, 32, '<path d="M4 8h24v7c-6 0-8 4-9 10h-6C12 19 10 15 4 15z" fill="#fff" stroke="#2f7d4f" stroke-width="2.500" stroke-linejoin="round"/><path d="M4 11.500h24" stroke="#2f7d4f" stroke-width="2"/>'),
};
const nav = (d) => svg(24, 24, `<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</g>`);
export const navIcon = {
  today: nav('<path d="M4 16V8h6v3h9l1 5zM4 8l-1-2h8l-1 2M16 11V6"/><circle cx="8" cy="19" r="2"/><circle cx="16" cy="19" r="2"/>'),
  rewards: nav('<path d="M3 8a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v2a2 2 0 0 0 0 4v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2a2 2 0 0 0 0-4zM14 7v10"/>'),
  progress: nav('<path d="M4 20h16M7 16v-4M12 16V6M17 16v-7"/>'),
  ride: nav('<path d="M6 4v6h12V4M5 10h14a7 6 0 0 1-5 6l1 4H9l1-4a7 6 0 0 1-5-6z"/>'),
  more: nav('<path d="M4 7h16M4 12h16M4 17h16"/>'),
};
const C = '#ffc533', N = '#22304f', S = '#4f8fc6';
const potty = `<path d="M62 40h76v52H62z" fill="#fff" stroke="${N}" stroke-width="5" stroke-linejoin="round"/><path d="M46 92h108q0 34-34 40l5 26H75l5-26q-34-6-34-40z" fill="#fff" stroke="${N}" stroke-width="5" stroke-linejoin="round"/><rect x="42" y="86" width="116" height="13" rx="6" fill="${C}" stroke="${N}" stroke-width="5"/>`;
export const steps = [
  ['Pants down', svg(200, 180, `<path d="M58 34h84l10 116h-40l-12-66-12 66H48z" fill="${S}" stroke="${N}" stroke-width="5" stroke-linejoin="round"/><path d="M57 50h86" stroke="${N}" stroke-width="5"/><path d="M24 66v64m-13-15 13 16 13-16M176 66v64m-13-15 13 16 13-16" fill="none" stroke="${C}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`)],
  ['Sit on the potty', svg(200, 180, potty)],
  ['Let it go', svg(200, 180, potty + dropAt(100, 64, 1.7, C) + `<path d="M22 60q10-10 0-22M178 60q-10-10 0-22" fill="none" stroke="${S}" stroke-width="7" stroke-linecap="round"/>`)],
  ['Train wash', svg(200, 180, `<path d="M86 46h66v98l-11-9-11 9-11-9-11 9-11-9-11 9z" fill="#fff" stroke="${N}" stroke-width="5" stroke-linejoin="round"/><ellipse cx="86" cy="78" rx="32" ry="32" fill="#fff" stroke="${N}" stroke-width="5"/><ellipse cx="86" cy="78" rx="11" ry="11" fill="${C}" stroke="${N}" stroke-width="5"/><path d="M98 112h42" stroke="${S}" stroke-width="4" stroke-dasharray="6 8"/>`)],
  ['Flush', svg(200, 180, potty + `<path d="M138 54h20" stroke="${N}" stroke-width="9" stroke-linecap="round"/><path d="M80 66a21 12 0 1 1 21 12m-6-9 6 9-9 7" fill="none" stroke="${S}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`)],
  ['Wash hands', svg(200, 180, `<path d="M40 44h72q24 0 24 24v8h-22v-8H40z" fill="#c9d3dd" stroke="${N}" stroke-width="5" stroke-linejoin="round"/><path d="M68 44V28m-17 0h34" stroke="${N}" stroke-width="8" stroke-linecap="round"/><path d="M125 84v24" stroke="${S}" stroke-width="12" stroke-linecap="round"/><path d="M60 132q32-26 62-14 28 0 36 16-22 24-54 22-28 0-44-24z" fill="#f2c79b" stroke="${N}" stroke-width="5" stroke-linejoin="round"/><g fill="#fff" stroke="${S}" stroke-width="4"><circle cx="86" cy="112" r="11"/><circle cx="160" cy="112" r="9"/><circle cx="66" cy="96" r="7"/></g>`)],
];

/** The day's train: engine in front, newest car at the back. A car is a kind of cargo, 'crate', or { item } once a surprise is found. */
export function train(color, list, label) {
  const n = list.length, w = n <= 3 ? 74 : n <= 5 ? 54 : 44;
  return `<div class="train" style="--w:${w}px" role="img" aria-label="${label}"><div class="eng">${engine(color)}<i class="puff"></i><i class="puff p2"></i></div>${list.map((c) => (c.item ? `<div class="car">${cars.flat()}<span class="load">${prize(c.item).e}</span></div>` : `<div class="car ${c === 'crate' ? 'wiggle' : ''}">${cars[c]()}</div>`)).join('')}</div>`;
}
export const cheerArt = {
  toot: svg(80, 80, `<rect x="10" y="30" width="44" height="20" rx="10" fill="#ffc533" stroke="${N}" stroke-width="4"/><circle cx="24" cy="40" r="4" fill="${N}"/><path d="M36 30v-9h9v9" fill="#d32f2f" stroke="${N}" stroke-width="4" stroke-linejoin="round"/><path d="M60 28l9-7M62 40h11M60 52l9 7" stroke="${S}" stroke-width="5" stroke-linecap="round"/>`),
  star: svg(80, 80, `<path d="M40 8l9.500 20 22 2.700-16.200 15 4.300 21.800L40 56.700 20.400 67.500l4.300-21.800L8.500 30.700l22-2.700z" fill="#ffc533" stroke="${N}" stroke-width="4" stroke-linejoin="round"/>`),
  five: svg(80, 80, `<path d="M24 70V40l-9-10q-3-5 1-7t7 2l7 8V15q0-5 4.500-5t4.500 5v15-19q0-5 4.500-5t4.500 5v19-15q0-5 4.500-5t4.500 5v18-9q0-4.500 4-4.500t4 4.500v23q0 12-8 22z" fill="#f2c79b" stroke="${N}" stroke-width="4" stroke-linejoin="round"/>`),
  heart: svg(80, 80, `<path d="M40 70Q8 48 8 28 8 12 23 12q11 0 17 11 6-11 17-11 15 0 15 16 0 20-32 42z" fill="#d32f2f" stroke="${N}" stroke-width="4" stroke-linejoin="round"/>`),
};
