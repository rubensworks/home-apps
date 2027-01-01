import { setupGame, sfx, tone, NOTES, speak, celebrate, shuffle, pick, random, wait } from '../shared/kit.js';

const at = (x, y, more = '', offset) => ({
  transform: `translate(${x}px, ${y}px) ${more}`.trim(),
  ...(offset === undefined ? {} : { offset }),
});

// A few hops along x, as keyframes that rise and fall between the stops.
function hops(from, to, c, count = 3) {
  return Array.from({ length: count * 2 + 1 }, (_, i) => {
    const share = i / (count * 2);
    return { ...at(from + (to - from) * share, i % 2 ? -c * 0.7 : 0, '', share), easing: i % 2 ? 'ease-in' : 'ease-out' };
  });
}

const whoosh = () => sfx.whoosh();
const boing = () => sfx.boing();
const bubbles = () => [0, 0.12, 0.24].forEach((delay) => tone(random(700, 1100), { delay, duration: 0.09, wave: 'sine', volume: 0.22, slide: 1500 }));
const vroom = () => tone(90, { duration: 0.8, slide: 260, wave: 'sawtooth', volume: 0.1 });
const rise = () => tone(440, { duration: 0.9, slide: 990, wave: 'sine', volume: 0.28 });
const rumble = () => tone(170, { duration: 0.5, slide: 120, volume: 0.3 });
const slideIn = () => tone(520, { duration: 0.25, slide: 780, wave: 'sine', volume: 0.25 });
const blastOff = () => {
  sfx.whoosh();
  tone(150, { duration: 0.8, slide: 900, wave: 'sawtooth', volume: 0.08 });
};

// How things come in from the right edge in an adding story. right and down are the distances to just past the edges.
const ARRIVALS = {
  fly: {
    words: ['flies in', 'fly in'], sound: whoosh, duration: 1100, easing: 'ease-out',
    path: ({ right, c }) => [at(right, -c, 'rotate(-10deg)'), at(right * 0.5, -c * 1.2, 'rotate(8deg)', 0.45), at(right * 0.12, -c * 0.3, 'rotate(-4deg)', 0.8), at(0, 0)],
  },
  zoom: {
    words: ['zooms in', 'zoom in'], sound: whoosh, duration: 800, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)',
    path: ({ right, c }) => [at(right, -c * 0.5, 'rotate(-30deg)'), at(0, 0)],
  },
  swim: {
    words: ['swims in', 'swim in'], sound: bubbles, duration: 1300, easing: 'ease-out',
    path: ({ right, c }) => [at(right, 0), at(right * 0.66, -c * 0.12, 'rotate(-6deg)', 0.33), at(right * 0.33, c * 0.12, 'rotate(6deg)', 0.66), at(0, 0)],
  },
  hop: {
    words: ['hops in', 'hop in'], sound: boing, duration: 1200, easing: 'linear',
    path: ({ right, c }) => hops(right, 0, c),
  },
  drive: {
    words: ['drives in', 'drive in'], sound: vroom, duration: 1000, easing: 'ease-out',
    path: ({ right, c }) => [at(right, 0), at(-c * 0.08, 0, '', 0.85), at(0, 0)],
  },
  float: {
    words: ['floats in', 'float in'], sound: rise, duration: 1500, easing: 'ease-out',
    path: ({ right, down }) => [at(right * 0.4, down, 'rotate(-8deg)'), at(right * 0.1, down * 0.3, 'rotate(6deg)', 0.6), at(0, 0)],
  },
  roll: {
    words: ['rolls in', 'roll in'], sound: rumble, duration: 1100, easing: 'ease-out',
    path: ({ right, c }) => [at(right, 0, `rotate(${(right / c) * 190}deg)`), at(0, 0, 'rotate(0deg)')],
  },
  slide: {
    words: ['comes', 'come'], sound: slideIn, duration: 900, easing: 'ease-out',
    path: ({ right, c }) => [at(right, 0), at(-c * 0.1, 0, 'scale(1.08, 0.92)', 0.8), at(0, 0)],
  },
};

// How things leave in a taking-away story: up or to the left, where no other object is in the way.
const EXITS = {
  fly: {
    words: ['flies away', 'fly away'], sound: whoosh, duration: 1200, easing: 'ease-in',
    path: ({ left, up, c }) => [at(0, 0), at(c * 0.1, -c * 0.3, 'rotate(8deg)', 0.2), at(-left * 0.25, -up * 0.55, 'rotate(-8deg)', 0.6), at(-left * 0.5, -up, 'rotate(6deg)')],
  },
  swim: {
    words: ['swims away', 'swim away'], sound: bubbles, duration: 1300, easing: 'ease-in',
    path: ({ left, c }) => [at(0, 0), at(-left * 0.33, -c * 0.12, 'rotate(6deg)', 0.33), at(-left * 0.66, c * 0.12, 'rotate(-6deg)', 0.66), at(-left, 0)],
  },
  hop: {
    words: ['hops away', 'hop away'], sound: boing, duration: 1200, easing: 'linear',
    path: ({ left, c }) => hops(0, -left, c),
  },
  drive: {
    words: ['drives away', 'drive away'], sound: vroom, duration: 1000, easing: 'ease-in',
    path: ({ left, c }) => [at(0, 0), at(c * 0.12, 0, '', 0.2), at(-left, 0)],
  },
  float: {
    words: ['floats away', 'float away'], sound: rise, duration: 1500, easing: 'ease-in',
    path: ({ up, c }) => [at(0, 0), at(c * 0.12, -up * 0.35, 'rotate(6deg)', 0.35), at(-c * 0.12, -up * 0.7, 'rotate(-6deg)', 0.7), at(0, -up)],
  },
  blast: {
    words: ['blasts off', 'blast off'], sound: blastOff, duration: 1100, easing: 'ease-in',
    path: ({ up, c }) => [at(0, 0), at(c * 0.04, 0, '', 0.08), at(-c * 0.04, 0, '', 0.16), at(c * 0.04, 0, '', 0.24), at(0, -up)],
  },
  eat: {
    words: ['gets eaten', 'get eaten'], sound: () => {}, duration: 1300, easing: 'ease-out', bites: [0.2, 0.55, 0.95],
    path: () => [
      { transform: 'none' },
      { transform: 'scale(0.8) rotate(-8deg)', offset: 0.2 },
      { transform: 'scale(0.8) rotate(-8deg)', offset: 0.4 },
      { transform: 'scale(0.5) rotate(6deg)', offset: 0.55 },
      { transform: 'scale(0.5) rotate(6deg)', offset: 0.75 },
      { transform: 'scale(0) rotate(-10deg)' },
    ],
  },
};

const THINGS = [
  { emoji: '🍎', one: 'apple', many: 'apples', come: 'roll', go: 'eat', crumb: '#f4dc8a' },
  { emoji: '🐦', one: 'bird', many: 'birds', come: 'fly', go: 'fly' },
  { emoji: '🦆', one: 'duck', many: 'ducks', come: 'swim', go: 'swim' },
  { emoji: '🐟', one: 'fish', many: 'fish', come: 'swim', go: 'swim' },
  { emoji: '🚗', one: 'car', many: 'cars', come: 'drive', go: 'drive' },
  { emoji: '🎈', one: 'balloon', many: 'balloons', come: 'float', go: 'float' },
  { emoji: '🧁', one: 'cupcake', many: 'cupcakes', come: 'slide', go: 'eat', crumb: '#f9a8cc' },
  { emoji: '🐝', one: 'bee', many: 'bees', come: 'fly', go: 'fly' },
  { emoji: '🍪', one: 'cookie', many: 'cookies', come: 'roll', go: 'eat', crumb: '#d4944f' },
  { emoji: '🐸', one: 'frog', many: 'frogs', come: 'hop', go: 'hop' },
  { emoji: '🦋', one: 'butterfly', many: 'butterflies', come: 'fly', go: 'fly' },
  { emoji: '🐰', one: 'bunny', many: 'bunnies', come: 'hop', go: 'hop' },
  { emoji: '🍓', one: 'strawberry', many: 'strawberries', come: 'slide', go: 'eat', crumb: '#ff6b7d' },
  { emoji: '🐞', one: 'ladybug', many: 'ladybugs', come: 'fly', go: 'fly' },
  { emoji: '🚀', one: 'rocket', many: 'rockets', come: 'zoom', go: 'blast' },
  { emoji: '🐥', one: 'chick', many: 'chicks', come: 'hop', go: 'hop' },
];

const LEVELS = [
  { kinds: ['add'], max: 5 },
  { kinds: ['take'], max: 5 },
  { kinds: ['add', 'take'], max: 5 },
  { kinds: ['add'], max: 10 },
  { kinds: ['take'], max: 10 },
  { kinds: ['add', 'take'], max: 10 },
];

const MODES = [
  { id: 'add', label: '+', name: 'Only adding', kinds: ['add'], speech: 'Adding!' },
  { id: 'take', label: '−', name: 'Only taking away', kinds: ['take'], speech: 'Taking away!' },
  { id: 'both', label: '+−', name: 'Adding and taking away', kinds: ['add', 'take'], speech: 'Adding and taking away!' },
];

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const SCALE = [NOTES.C5, NOTES.D5, NOTES.E5, NOTES.F5, NOTES.G5, NOTES.A5, NOTES.B5, NOTES.C6, NOTES.D5 * 2, NOTES.E5 * 2];
const LEVEL_KEY = 'games:plus-minus:level';
const MODE_KEY = 'games:plus-minus:mode';
const STAR_COUNT = 5;
const ZERO_ANSWER_LEVEL = 3;
const ZERO_PART_LEVEL = 4;
const ZERO_PART_CHANCE = 0.06;
const ALL_GONE_CHANCE = 0.12;
const HOLD_MS = 700;
const ZONE_PAD = 0.12;
const MAX_CELL = 150;
const COMFY_CELL = 72;
// How far into the second group its number sits at least, in cells.
const B_INSET = 0.3;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const slate = document.querySelector('.slate');
const answers = document.querySelector('.answers');
const stars = [...document.querySelectorAll('.star')];
const tokens = [...slate.querySelectorAll('.tok')];
const [firstTok, opTok, secondTok, equalsTok, slot] = tokens;

const state = {
  level: readLevel(),
  mode: readMode(),
  stars: 0,
  q: null,
  thing: null,
  items: [],
  zones: [],
  counted: 0,
  cell: 0,
  busy: true,
  round: 0,
};
let modeButtons = [];

// Questions

export function makeQuestion(level, kinds, last) {
  const wanted = LEVELS[level - 1].kinds.filter((kind) => kinds.includes(kind));
  const options = questionsFor(pick(wanted.length ? wanted : kinds), level);
  const fresh = options.filter((q) => !last || q.kind !== last.kind || q.a !== last.a || q.b !== last.b);
  return pick(fresh.length ? fresh : options);
}

// Every sum of one kind the level allows. "+ 0", "− 0" and "all gone" only come up now and then.
function questionsFor(kind, level) {
  const { max } = LEVELS[level - 1];
  const zeroPart = level >= ZERO_PART_LEVEL && Math.random() < ZERO_PART_CHANCE;
  const allGone = kind === 'take' && !zeroPart && level >= ZERO_ANSWER_LEVEL && Math.random() < ALL_GONE_CHANCE;
  const list = [];
  for (let a = 1; a <= max; a++) {
    for (let b = 0; b <= max; b++) {
      const answer = kind === 'add' ? a + b : a - b;
      if (answer < 0 || answer > max || (b === 0) !== zeroPart) continue;
      if (kind === 'take' && !zeroPart && (answer === 0) !== allGone) continue;
      list.push({ kind, a, b, answer });
    }
  }
  return list;
}

// The right answer and two close ones, avoiding the numbers in the sum when possible.
export function choicesFor(q, level) {
  const low = level >= ZERO_ANSWER_LEVEL ? 0 : 1;
  const near = [-2, -1, 1, 2].map((d) => q.answer + d).filter((n) => n >= low && n <= 10);
  const fresh = shuffle(near.filter((n) => n !== q.a && n !== q.b));
  const spare = shuffle(near.filter((n) => !fresh.includes(n)));
  return [q.answer, ...[...fresh, ...spare].slice(0, 2)].sort((x, y) => x - y);
}

// Words

const capitalize = (text) => text[0].toUpperCase() + text.slice(1);
const nounFor = (n) => (n === 1 ? state.thing.one : state.thing.many);
const amount = (n) => `${capitalize(WORDS[n])} ${nounFor(n)}`;
const verb = ([one, many], n) => (n === 1 ? one : many);

function changeText() {
  const { q, thing } = state;
  if (q.kind === 'add') {
    const words = ARRIVALS[thing.come].words;
    if (q.b === 0) return `No more ${thing.many} ${words[1]}.`;
    return `${capitalize(WORDS[q.b])} more ${nounFor(q.b)} ${verb(words, q.b)}.`;
  }
  const words = EXITS[thing.go].words;
  if (q.b === 0) return `None ${words[1]}.`;
  return `${capitalize(WORDS[q.b])} ${verb(words, q.b)}.`;
}

const question = () => (state.q.kind === 'add' ? `How many ${state.thing.many} now?` : 'How many are left?');
const storyText = () => `${amount(state.q.a)}. ${changeText()} ${question()}`;

// Storage

function readLevel() {
  const level = Number(load(LEVEL_KEY));
  return Number.isInteger(level) && level >= 1 && level <= LEVELS.length ? level : 1;
}

function readMode() {
  const id = load(MODE_KEY);
  return MODES.some((mode) => mode.id === id) ? id : 'both';
}

function load(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Storage unavailable.
  }
}

const currentMode = () => MODES.find((mode) => mode.id === state.mode);

// Rounds

async function playRound() {
  const round = ++state.round;
  state.busy = true;
  state.q = makeQuestion(state.level, currentMode().kinds, state.q);
  state.thing = pick(THINGS.filter((thing) => thing !== state.thing));
  buildScene();
  renderAnswers();
  layout();
  await (state.q.kind === 'add' ? tellAdding(round) : tellTakingAway(round));
  if (round !== state.round) return;
  ask();
}

async function tellAdding(round) {
  const { q } = state;
  const shown = popIn(groupOf(0), state.zones[0], firstTok);
  await Promise.all([speak(`${amount(q.a)}.`), wait(shown + 500)]);
  if (round !== state.round) return;
  state.zones[1].el.classList.add('on');
  opTok.classList.add('on');
  secondTok.classList.add('on');
  const arrived = arrive(groupOf(1), round);
  await Promise.all([speak(changeText()), wait(arrived + 300)]);
}

async function tellTakingAway(round) {
  const { q } = state;
  const shown = popIn(state.items, state.zones[0], firstTok);
  await Promise.all([speak(`${amount(q.a)}.`), wait(shown + 500)]);
  if (round !== state.round) return;
  opTok.classList.add('on');
  secondTok.classList.add('on');
  const gone = leave(state.items.filter((item) => item.leaving), round);
  await Promise.all([speak(changeText()), wait(gone + 300)]);
}

function ask() {
  equalsTok.classList.add('on');
  slot.classList.add('on');
  answers.classList.add('ready');
  state.busy = false;
  speak(question());
}

const groupOf = (group) => state.items.filter((item) => item.group === group);
const countable = () => state.items.filter((item) => !item.gone);

// Scene

function buildScene() {
  const { q } = state;
  slate.querySelectorAll('.zone, .thing, .crumb').forEach((el) => el.remove());
  const groups = q.kind === 'add' ? [q.a, q.b] : [q.a];
  state.zones = groups.map((n, group) => {
    const el = document.createElement('div');
    el.className = `zone ${group ? 'second' : 'first'}`;
    slate.prepend(el);
    return { el };
  });
  state.items = groups.flatMap((n, group) => Array.from({ length: n }, () => makeItem(group)));
  // The first ones leave, so they go out over the edge without crossing the ones that stay.
  if (q.kind === 'take') state.items.slice(0, q.b).forEach((item) => (item.leaving = true));
  state.counted = 0;

  firstTok.textContent = q.a;
  opTok.textContent = q.kind === 'add' ? '+' : '−';
  secondTok.textContent = q.b;
  secondTok.classList.toggle('away', q.kind === 'take');
  slot.textContent = '?';
  slot.classList.remove('solved');
  tokens.forEach((tok) => tok.classList.remove('on'));
  slate.style.setProperty('--crumb', state.thing.crumb ?? '#fff');
}

function makeItem(group) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'thing waiting';
  el.setAttribute('aria-label', state.thing.one);
  el.innerHTML = '<span class="ghost"><span></span></span><span class="spot"><span class="glow"></span><span class="emoji"></span><span class="badge"></span></span>';
  el.querySelector('.ghost span').textContent = state.thing.emoji;
  el.querySelector('.emoji').textContent = state.thing.emoji;
  const item = { el, spot: el.querySelector('.spot'), badge: el.querySelector('.badge'), group, n: 0, gone: false, leaving: false, x: 0, y: 0 };
  el.addEventListener('click', () => tapItem(item));
  slate.append(el);
  return item;
}

// Layout: the groups as big as the board allows, with the sum underneath and each number under its group.

function layout() {
  const { q } = state;
  const width = slate.clientWidth;
  const height = slate.clientHeight;
  if (!q || !width || !height) return;
  const base = Math.round(Math.max(26, Math.min(height * 0.15, width * 0.11, 80)));
  slate.style.setProperty('--f', `${base}px`);
  const measured = tokens.map((tok) => tok.offsetWidth);
  // When the objects get small, a smaller sum is fine if it leaves clearly more room for them.
  const plain = fitScene(q, width, height, base, measured);
  let best = plain;
  for (let font = base - 2; font >= Math.max(24, base * 0.78) && plain.cell < COMFY_CELL; font -= 2) {
    const fit = fitScene(q, width, height, font, measured.map((size) => (size * font) / base));
    if (fit.cell > Math.max(best.cell, plain.cell * 1.06)) best = fit;
  }
  if (best.font !== base) slate.style.setProperty('--f', `${best.font}px`);
  placeScene(q, best, width, height, tokens.map((tok) => tok.offsetWidth));
}

function fitScene(q, width, height, font, sizes) {
  const edge = Math.round(Math.max(6, Math.min(12, Math.min(width, height) * 0.03)));
  const space = font * 0.22;
  const sumHeight = font * 1.25;
  const below = font * 0.25;
  const areaWidth = width - edge * 2;
  const areaHeight = height - edge * 2 - sumHeight - below;
  const gap = Math.max(14, Math.min(areaWidth * 0.05, 48));
  // Room "b = ?" needs to the right of where b sits, just inside the second group.
  const tail = sizes[2] / 2 + space + sizes[3] + space + sizes[4];
  const plan = q.kind === 'add'
    ? planAdding(q.a, q.b, areaWidth, areaHeight, gap, tail)
    : planTakingAway(q.a, areaWidth, areaHeight);
  return { ...plan, font, edge, space, sumHeight, below, gap };
}

function placeScene(q, fit, width, height, sizes) {
  const { edge, gap, below, sumHeight, space } = fit;
  const cell = Math.floor(fit.cell);
  const pad = cell * ZONE_PAD;
  state.cell = cell;
  slate.style.setProperty('--cell', `${cell}px`);
  const boxes = fit.zones.map(({ rows, cols }) => ({ rows, cols, w: cell * cols + pad * 2, h: cell * rows + pad * 2 }));
  const tallest = Math.max(...boxes.map((box) => box.h));
  const top = Math.max(edge, (height - tallest - below - sumHeight) / 2);
  if (q.kind === 'add') {
    const [first, second] = boxes;
    const tail = sizes[2] / 2 + space + sizes[3] + space + sizes[4];
    const centered = (width - first.w - gap - second.w) / 2;
    first.x = Math.max(edge, Math.min(centered, width - edge - first.w - gap - cell * B_INSET - tail));
    second.x = first.x + first.w + gap;
  } else {
    boxes[0].x = (width - boxes[0].w) / 2;
  }
  boxes.forEach((box, i) => {
    box.y = top + (tallest - box.h) / 2;
    Object.assign(state.zones[i].el.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
    placeGroup(state.items.filter((item) => item.group === i), box, cell, pad);
  });
  placeSum(boxes, sizes, space, top + tallest + below, width, edge, cell);
}

function planAdding(a, b, width, height, gap, tail) {
  let best = null;
  for (const first of shapes(a)) {
    for (const second of shapes(b)) {
      const cell = Math.min(
        (width - gap) / (first.cols + second.cols + ZONE_PAD * 4),
        (width - gap - tail) / (first.cols + ZONE_PAD * 2 + B_INSET),
        height / (Math.max(first.rows, second.rows) + ZONE_PAD * 2),
        MAX_CELL,
      );
      if (!best || cell > best.cell * 1.02) best = { cell, zones: [first, second] };
    }
  }
  return best;
}

function planTakingAway(n, width, height) {
  let best = null;
  for (const shape of shapes(n)) {
    const cell = Math.min(width / (shape.cols + ZONE_PAD * 2), height / (shape.rows + ZONE_PAD * 2), MAX_CELL);
    if (!best || cell > best.cell * 1.02) best = { cell, zones: [shape] };
  }
  return best;
}

// Grid shapes for n objects, widest first, without empty rows. An empty group still gets one empty spot.
function shapes(n) {
  if (!n) return [{ rows: 1, cols: 1 }];
  const list = [];
  for (let cols = n; cols >= 1; cols--) {
    const rows = Math.ceil(n / cols);
    if (!list.some((shape) => shape.rows === rows)) list.push({ rows, cols: Math.ceil(n / rows) });
  }
  return list;
}

function placeGroup(items, box, cell, pad) {
  const perRow = Array.from({ length: box.rows }, (_, r) => Math.floor(items.length / box.rows) + (r < items.length % box.rows ? 1 : 0));
  let i = 0;
  perRow.forEach((count, row) => {
    const left = box.x + pad + ((box.cols - count) * cell) / 2;
    for (let col = 0; col < count; col++, i++) {
      const item = items[i];
      item.x = left + col * cell;
      item.y = box.y + pad + row * cell;
      Object.assign(item.el.style, { left: `${item.x}px`, top: `${item.y}px`, width: `${cell}px`, height: `${cell}px` });
    }
  });
}

function placeSum(boxes, sizes, space, y, width, edge, cell) {
  const x = [];
  if (state.q.kind === 'add') {
    const [first, second] = boxes;
    const tail = sizes[2] + space + sizes[3] + space + sizes[4];
    x[0] = first.x + first.w / 2 - sizes[0] / 2;
    x[2] = Math.max(second.x + cell * B_INSET - sizes[2] / 2, Math.min(second.x + second.w / 2 - sizes[2] / 2, width - edge - tail));
    x[1] = (x[0] + sizes[0] + x[2]) / 2 - sizes[1] / 2;
    x[3] = x[2] + sizes[2] + space;
    x[4] = x[3] + sizes[3] + space;
  } else {
    const total = sizes.reduce((sum, size) => sum + size, 0) + space * 4;
    let left = Math.max(edge, Math.min(boxes[0].x + boxes[0].w / 2 - total / 2, width - edge - total));
    sizes.forEach((size, i) => {
      x[i] = left;
      left += size + space;
    });
  }
  tokens.forEach((tok, i) => {
    tok.style.left = `${x[i]}px`;
    tok.style.top = `${y}px`;
  });
}

// Story animations. Each returns how long it takes in ms.

function later(round, ms, fn) {
  setTimeout(() => round === state.round && fn(), ms);
}

function popIn(items, zone, tok) {
  zone.el.classList.add('on');
  tok.classList.add('on');
  items.forEach((item, i) => {
    item.el.classList.remove('waiting');
    const frames = calm.matches
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [{ transform: 'scale(0)' }, { transform: 'scale(1.15)', offset: 0.7 }, { transform: 'none' }];
    item.spot.animate(frames, { duration: 420, delay: i * 110, easing: 'ease-out', fill: 'backwards' });
    tone(SCALE[i], { delay: i * 0.11, duration: 0.18, volume: 0.18 });
  });
  return 420 + items.length * 110;
}

function arrive(items, round) {
  if (!items.length) return 600;
  const style = ARRIVALS[state.thing.come];
  const duration = calm.matches ? 450 : style.duration;
  const stagger = 220;
  const width = slate.clientWidth;
  const height = slate.clientHeight;
  items.forEach((item, i) => {
    const c = state.cell;
    const frames = calm.matches
      ? [{ opacity: 0 }, { opacity: 1 }]
      : style.path({ right: width - item.x + c * 0.3, down: height - item.y + c * 0.3, c });
    item.el.classList.remove('waiting');
    item.el.classList.add('moving');
    item.spot.animate(frames, { duration, delay: i * stagger, easing: style.easing, fill: 'backwards' })
      .finished.then(() => item.el.classList.remove('moving'), () => {});
    later(round, i * stagger, style.sound);
  });
  return duration + (items.length - 1) * stagger;
}

function leave(items, round) {
  if (!items.length) return 600;
  const style = EXITS[state.thing.go];
  const duration = calm.matches ? 450 : style.duration;
  const stagger = 280;
  items.forEach((item, i) => {
    const c = state.cell;
    const delay = i * stagger;
    const frames = calm.matches
      ? [{ opacity: 1 }, { opacity: 0 }]
      : style.path({ left: item.x + c * 1.2, up: item.y + c * 1.2, c });
    item.gone = true;
    item.el.disabled = true;
    item.el.style.setProperty('--delay', `${delay}ms`);
    item.el.classList.add('leaving', 'moving');
    item.spot.animate(frames, { duration, delay, easing: style.easing, fill: 'forwards' });
    later(round, delay, style.sound);
    for (const bite of style.bites ?? []) later(round, delay + bite * duration, () => munch(item));
  });
  return duration + (items.length - 1) * stagger;
}

function munch(item) {
  sfx.pop();
  if (calm.matches) return;
  const c = state.cell;
  for (let i = 0; i < 5; i++) {
    const bit = document.createElement('i');
    bit.className = 'crumb';
    bit.style.left = `${item.x + c / 2}px`;
    bit.style.top = `${item.y + c / 2}px`;
    slate.append(bit);
    const angle = random(-Math.PI * 0.9, -Math.PI * 0.1);
    const reach = random(0.3, 0.55) * c;
    const dx = Math.cos(angle) * reach;
    const dy = Math.sin(angle) * reach;
    bit.animate(
      [{ transform: 'none' }, { transform: `translate(${dx}px, ${dy}px)`, offset: 0.35 }, { transform: `translate(${dx * 1.3}px, ${c * 0.45}px)`, opacity: 0 }],
      { duration: 750, easing: 'ease-out' },
    ).finished.then(() => bit.remove(), () => bit.remove());
  }
}

// Counting

function tapItem(item) {
  if (state.busy || item.gone) return;
  if (item.n) bounce(item);
  else markCounted(item, ++state.counted, { sound: false });
  tone(SCALE[item.n - 1], { duration: 0.3, volume: 0.35 });
  speak(WORDS[item.n], { rate: 1 });
}

function markCounted(item, n, { sound = true } = {}) {
  item.n = n;
  item.badge.textContent = n;
  item.el.classList.add('counted');
  bounce(item);
  if (sound) tone(SCALE[n - 1], { duration: 0.3, volume: 0.35 });
}

function clearCounted() {
  state.counted = 0;
  for (const item of state.items) {
    item.n = 0;
    item.el.classList.remove('counted');
  }
}

function bounce(item) {
  if (calm.matches) return;
  item.spot.querySelector('.emoji').animate(
    [{ transform: 'none' }, { transform: 'translateY(-14%) scale(1.25)' }, { transform: 'none' }],
    { duration: 380, easing: 'ease-out' },
  );
}

// Answers

function renderAnswers() {
  const choices = choicesFor(state.q, state.level);
  const frame = Math.max(...choices) > 5 ? 10 : 5;
  answers.classList.remove('ready');
  answers.replaceChildren(...choices.map((n, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'answer';
    button.dataset.n = n;
    button.style.setProperty('--i', i);
    button.setAttribute('aria-label', String(n));
    const numeral = document.createElement('span');
    numeral.className = 'numeral';
    numeral.textContent = n;
    const dots = document.createElement('span');
    dots.className = 'frame';
    dots.append(...Array.from({ length: frame }, (_, d) => {
      const dot = document.createElement('i');
      if (d < n) dot.className = 'on';
      return dot;
    }));
    button.append(numeral, dots);
    button.addEventListener('click', () => choose(button, n));
    return button;
  }));
}

async function choose(button, n) {
  if (state.busy || button.classList.contains('tried')) return;
  const round = state.round;
  state.busy = true;
  if (n !== state.q.answer) {
    sfx.oops();
    wiggle(button);
    button.classList.add('tried');
    await countTogether(round);
    return;
  }

  sfx.ding();
  button.classList.remove('hint');
  button.classList.add('right');
  slot.textContent = n;
  slot.classList.add('solved');
  cheer();
  state.stars += 1;
  const full = state.stars >= STAR_COUNT;
  if (full) levelUp();
  renderStars();
  await Promise.all([speak(`${amount(n)}! Well done!`), wait(1900)]);
  if (round !== state.round) return;

  if (full) {
    celebrate();
    await Promise.all([speak('Hooray! You got all the stars!'), wait(2800)]);
    if (round !== state.round) return;
    state.stars = 0;
    renderStars();
  }
  playRound();
}

async function countTogether(round) {
  await speak("Let's count them together!");
  if (round !== state.round) return;
  clearCounted();
  const list = countable();
  if (list.length) {
    for (const [i, item] of list.entries()) {
      markCounted(item, i + 1);
      await Promise.all([speak(WORDS[i + 1], { rate: 1 }), wait(750)]);
      if (round !== state.round) return;
    }
    state.counted = list.length;
    await speak(`${amount(state.q.answer)}!`);
  } else {
    state.items.forEach((item) => item.el.classList.add('flash'));
    await Promise.all([speak(`They all went away. Zero ${state.thing.many}!`), wait(1500)]);
    state.items.forEach((item) => item.el.classList.remove('flash'));
  }
  if (round !== state.round) return;
  answers.querySelector(`[data-n="${state.q.answer}"]`).classList.add('hint');
  state.busy = false;
}

function wiggle(el) {
  el.animate(
    [{ transform: 'none' }, { transform: 'rotate(-7deg)' }, { transform: 'rotate(7deg)' }, { transform: 'rotate(-4deg)' }, { transform: 'none' }],
    { duration: 450, easing: 'ease-in-out' },
  );
}

function cheer() {
  const list = countable();
  list.forEach((item) => {
    if (!item.n) markCounted(item, ++state.counted, { sound: false });
  });
  if (calm.matches) return;
  list.forEach((item, i) => {
    item.el.animate(
      [{ transform: 'none' }, { transform: 'translateY(-18%)' }, { transform: 'none' }, { transform: 'translateY(-8%)' }, { transform: 'none' }],
      { duration: 700, delay: i * 60, easing: 'ease-out' },
    );
  });
  slot.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35) rotate(-6deg)' }, { transform: 'scale(1)' }], { duration: 550, easing: 'ease-out' });
}

// Progress

function renderStars() {
  stars.forEach((star, i) => star.classList.toggle('on', i < state.stars));
}

function levelUp() {
  state.level = Math.min(state.level + 1, LEVELS.length);
  save(LEVEL_KEY, state.level);
}

function restart() {
  state.level = 1;
  save(LEVEL_KEY, 1);
  state.stars = 0;
  renderStars();
  playRound();
}

// Grown-up setting: which kinds of sums to practice. Only a press and hold changes it, so fast taps never do.

function buildModes() {
  const tray = document.createElement('div');
  tray.className = 'modes';
  tray.setAttribute('role', 'group');
  tray.setAttribute('aria-label', 'Kind of sums, press and hold to choose');
  tray.style.setProperty('--hold', `${HOLD_MS}ms`);
  modeButtons = MODES.map((mode) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mode';
    button.dataset.mode = mode.id;
    button.setAttribute('aria-label', mode.name);
    button.innerHTML = `<span class="mode-face"></span>
      <svg class="hold" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" pathLength="1"/></svg>`;
    button.querySelector('.mode-face').textContent = mode.label;
    holdToChoose(button, () => chooseMode(mode.id), () => hintHold(tray, button));
    return button;
  });
  const tip = document.createElement('span');
  tip.className = 'modes-tip';
  tip.textContent = 'Press and hold to choose';
  tray.append(...modeButtons, tip);
  document.querySelector('.kit-top .kit-actions').before(tray);
}

function renderModes() {
  modeButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.mode === state.mode)));
}

async function chooseMode(id) {
  state.mode = id;
  save(MODE_KEY, id);
  renderModes();
  sfx.pop();
  const round = ++state.round;
  state.busy = true;
  await speak(currentMode().speech);
  if (round === state.round) playRound();
}

function holdToChoose(button, onChoose, onShortTap) {
  let timer = 0;
  const chosen = () => button.getAttribute('aria-pressed') === 'true';
  const cancel = () => {
    clearTimeout(timer);
    timer = 0;
    button.classList.remove('holding');
  };
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (event.button > 0 || chosen()) return;
    // Without the implicit touch capture, sliding off the button cancels the hold.
    if (button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId);
    cancel();
    button.classList.add('holding');
    timer = setTimeout(() => {
      cancel();
      onChoose();
    }, HOLD_MS);
  });
  button.addEventListener('pointerup', () => {
    if (!timer) return;
    cancel();
    onShortTap();
  });
  button.addEventListener('pointerleave', cancel);
  button.addEventListener('pointercancel', cancel);
  button.addEventListener('contextmenu', (event) => event.preventDefault());
  // Enter and Space still choose right away.
  button.addEventListener('click', (event) => {
    if (event.detail === 0 && !chosen()) onChoose();
  });
}

let tipTimer = 0;
function hintHold(tray, button) {
  button.classList.remove('nudge');
  void button.offsetWidth;
  button.classList.add('nudge');
  tray.classList.add('tip');
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => tray.classList.remove('tip'), 1800);
}

// Start

slot.addEventListener('click', () => {
  if (!state.busy && !slot.classList.contains('solved')) speak(storyText());
});
new ResizeObserver(layout).observe(slate);
renderStars();

setupGame({
  title: 'Plus and Minus',
  emoji: '🧮',
  async onStart() {
    const round = ++state.round;
    await speak("Let's add and take away!");
    if (round === state.round) playRound();
  },
  onRestart: restart,
});
buildModes();
renderModes();
