import { setupGame, sfx, speak, celebrate, draggable, shuffle, pick, random, wait } from '../shared/kit.js';

const COLORS = {
  red: { fill: '#f03e3e', dark: '#a31b1b' },
  blue: { fill: '#2f80ed', dark: '#164a99' },
  yellow: { fill: '#ffd43b', dark: '#b8860b' },
  green: { fill: '#2fb344', dark: '#1b7029' },
  purple: { fill: '#9b51e0', dark: '#5b2391' },
  orange: { fill: '#ff8a1f', dark: '#b35400' },
};

const LEVELS = [
  { colors: ['red', 'blue', 'yellow'], toys: 6 },
  { colors: ['red', 'blue', 'yellow'], toys: 7 },
  { colors: ['red', 'blue', 'yellow', 'green'], toys: 8 },
  { colors: ['red', 'blue', 'yellow', 'green'], toys: 8 },
  { colors: ['red', 'blue', 'yellow', 'green', 'purple'], toys: 9 },
  { colors: ['red', 'blue', 'yellow', 'green', 'orange'], toys: 9 },
];

const CHEERS = ['Great job!', 'You sorted them all!', 'Hooray!', 'Super sorting!', 'Well done!'];
const RUG_PADDING = 18;
const MIN_BASKET = 78;

const STAR = starPoints(50, 54, 47, 21);
const TOYS = {
  ball: ({ fill, dark }) => `
    <circle cx="50" cy="50" r="42" fill="${fill}" stroke="${dark}" stroke-width="5"/>
    <path d="M10 48c24 13 56 13 80 0" fill="none" stroke="${dark}" stroke-width="4" stroke-linecap="round" opacity=".45"/>
    <ellipse cx="34" cy="28" rx="11" ry="7" fill="#fff" opacity=".65" transform="rotate(-30 34 28)"/>`,
  star: ({ fill, dark }) => `
    <polygon points="${STAR}" fill="${fill}" stroke="${dark}" stroke-width="5" stroke-linejoin="round"/>
    <ellipse cx="40" cy="38" rx="7" ry="4.5" fill="#fff" opacity=".6" transform="rotate(-35 40 38)"/>`,
  heart: ({ fill, dark }) => `
    <path d="M50 88C22 68 6 52 6 33 6 18 17 9 30 9c9 0 16 5 20 13 4-8 11-13 20-13 13 0 24 9 24 24 0 19-16 35-44 55Z" fill="${fill}" stroke="${dark}" stroke-width="5" stroke-linejoin="round"/>
    <ellipse cx="27" cy="27" rx="9" ry="5.5" fill="#fff" opacity=".6" transform="rotate(-35 27 27)"/>`,
  block: ({ fill, dark }) => `
    <rect x="9" y="9" width="82" height="82" rx="14" fill="${fill}" stroke="${dark}" stroke-width="5"/>
    <rect x="25" y="25" width="50" height="50" rx="9" fill="none" stroke="${dark}" stroke-width="4" opacity=".4"/>
    <ellipse cx="25" cy="21" rx="8" ry="4" fill="#fff" opacity=".6"/>`,
  car: ({ fill, dark }) => `
    <path d="M10 72V57c0-7 4-11 11-12l9-1 8-15c2-4 5-6 10-6h16c5 0 8 2 10 6l8 15c9 1 14 5 14 12v16Z" fill="${fill}" stroke="${dark}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M41 43l6-12h7v12Zm19 0V31h6l6 12Z" fill="#e3f4ff" stroke="${dark}" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="30" cy="74" r="11" fill="#2b2d38"/><circle cx="30" cy="74" r="4.5" fill="#d9dce6"/>
    <circle cx="72" cy="74" r="11" fill="#2b2d38"/><circle cx="72" cy="74" r="4.5" fill="#d9dce6"/>
    <ellipse cx="22" cy="53" rx="6" ry="3" fill="#fff" opacity=".55"/>`,
  fish: ({ fill, dark }) => `
    <path d="M70 50 93 30c-4 13-4 27 0 40Z" fill="${fill}" stroke="${dark}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M38 28c6-10 16-12 24-6" fill="none" stroke="${dark}" stroke-width="5" stroke-linecap="round"/>
    <ellipse cx="44" cy="52" rx="34" ry="25" fill="${fill}" stroke="${dark}" stroke-width="5"/>
    <path d="M55 40c4 7 4 17 0 24" fill="none" stroke="${dark}" stroke-width="4" stroke-linecap="round" opacity=".4"/>
    <circle cx="27" cy="46" r="7.5" fill="#fff" stroke="${dark}" stroke-width="2"/><circle cx="25.5" cy="46" r="3.6" fill="#222"/>
    <ellipse cx="42" cy="37" rx="8" ry="3.5" fill="#fff" opacity=".55" transform="rotate(-12 42 37)"/>`,
};
const SHAPES = Object.keys(TOYS);

const stage = document.querySelector('.sort');
const rug = document.querySelector('.rug');
const basketRow = document.querySelector('.baskets');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

let round = 0;
let token = 0;
let toys = [];
let rugSize = '';

setupGame({
  title: 'Color Sort',
  emoji: '🧺',
  intro: 'Put each toy in the basket with the same color!',
  onStart: () => startRound(0),
  onRestart: () => startRound(0),
});

basketRow.replaceChildren(...LEVELS[0].colors.map(makeBasket));

new ResizeObserver(() => {
  if (!toys.length) return;
  fitBaskets();
  if (`${rug.clientWidth}x${rug.clientHeight}` !== rugSize) scatter();
}).observe(stage);

function levelFor(n) {
  return LEVELS[n] ?? { colors: shuffle(Object.keys(COLORS)).slice(0, 5), toys: 9 };
}

function startRound(n) {
  token++;
  round = n;
  const level = levelFor(n);
  basketRow.replaceChildren(...shuffle(level.colors).map(makeBasket));
  toys = makeToys(level);
  rug.replaceChildren(...toys);
  fitBaskets();
  scatter();
  const fresh = n > 0 && n < LEVELS.length && level.colors.find((c) => !LEVELS[n - 1].colors.includes(c));
  if (fresh) {
    speak(`A new color! ${capital(fresh)}!`);
    wiggle(basketFor(fresh));
  }
}

function makeToys({ colors, toys: count }) {
  const order = shuffle(colors);
  const shapes = Object.fromEntries(colors.map((c) => [c, shuffle(SHAPES)]));
  const list = Array.from({ length: count }, (_, i) => order[i % order.length]);
  return shuffle(list).map((color, i) => makeToy(color, shapes[color].pop(), i));
}

function makeToy(color, shape, index) {
  const toy = document.createElement('div');
  toy.className = 'toy';
  toy.dataset.color = color;
  toy.setAttribute('role', 'img');
  toy.setAttribute('aria-label', `${color} ${shape}`);
  toy.style.setProperty('--delay', `${index * 70}ms`);
  toy.style.setProperty('--tilt', `${random(-10, 10).toFixed(1)}deg`);
  toy.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${TOYS[shape](COLORS[color])}</svg>`;
  draggable(toy, {
    targets: () => [...basketRow.children],
    onPickUp: () => sfx.tap(),
    onDrop: (basket) => drop(toy, basket),
  });
  return toy;
}

function makeBasket(color) {
  const basket = document.createElement('div');
  basket.className = 'basket';
  basket.dataset.color = color;
  basket.style.setProperty('--c', COLORS[color].fill);
  basket.style.setProperty('--c-dark', COLORS[color].dark);
  basket.innerHTML = `
    <div class="basket-art">
      <div class="basket-back"></div>
      <div class="basket-load"></div>
      <div class="basket-front"><div class="basket-band"></div></div>
      <div class="basket-rim"></div>
    </div>`;
  return basket;
}

// Narrow screens with many colors get two rows of baskets so each stays big enough for small fingers.
function fitBaskets() {
  const count = basketRow.children.length;
  const style = getComputedStyle(basketRow);
  const gap = parseFloat(style.columnGap) || 0;
  const width = basketRow.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  basketRow.classList.toggle('two-rows', count > 3 && (width - gap * (count - 1)) / count < MIN_BASKET);
}

const basketFor = (color) => basketRow.querySelector(`[data-color="${color}"]`);
const capital = (word) => word[0].toUpperCase() + word.slice(1);

// Spread the loose toys over a grid of cells on the rug, one toy per cell with a little jitter.
function scatter() {
  rugSize = `${rug.clientWidth}x${rug.clientHeight}`;
  const w = rug.clientWidth - RUG_PADDING * 2;
  const h = rug.clientHeight - RUG_PADDING * 2;
  const { cols, rows } = bestGrid(Math.ceil(toys.length * 1.4), w, h);
  const cellW = w / cols;
  const cellH = h / rows;
  const size = Math.max(56, Math.min(150, Math.min(cellW, cellH) * 0.82));
  stage.style.setProperty('--toy', `${size}px`);
  const cells = shuffle([...Array(cols * rows).keys()]);
  const freeX = Math.max(0, cellW - size) / 2;
  const freeY = Math.max(0, cellH - size) / 2;
  toys
    .filter((toy) => !toy.dataset.locked)
    .forEach((toy, i) => {
      const col = cells[i] % cols;
      const row = Math.floor(cells[i] / cols);
      toy.style.left = `${RUG_PADDING + (col + 0.5) * cellW - size / 2 + random(-freeX, freeX) * 0.8}px`;
      toy.style.top = `${RUG_PADDING + (row + 0.5) * cellH - size / 2 + random(-freeY, freeY) * 0.8}px`;
    });
}

function bestGrid(cells, w, h) {
  let best = { cols: 1, rows: cells, size: 0 };
  for (let cols = 1; cols <= cells; cols++) {
    const rows = Math.ceil(cells / cols);
    const size = Math.min(w / cols, h / rows);
    if (size > best.size) best = { cols, rows, size };
  }
  return best;
}

function drop(toy, basket) {
  if (basket.dataset.color !== toy.dataset.color) {
    sfx.oops();
    wiggle(basketFor(toy.dataset.color));
    return false;
  }
  sfx.ding();
  const said = speak(`${capital(toy.dataset.color)}!`);
  putInBasket(toy, basket);
  if (toys.every((t) => t.dataset.locked)) finishRound(said);
  return true;
}

// Move the toy into the basket, then animate it from where it was let go: up, down and a squishy bounce.
function putInBasket(toy, basket) {
  const from = toy.getBoundingClientRect();
  toy.dataset.locked = '1';
  toy.style.transform = '';
  toy.style.left = '';
  toy.style.top = '';
  toy.classList.add('in');
  basket.querySelector('.basket-load').append(toy);
  if (reduceMotion.matches) return;
  const to = toy.getBoundingClientRect();
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  toy.animate(
    [
      { transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width})` },
      { transform: 'translate(0, -55%) scale(1.05)', offset: 0.55 },
      { transform: 'translate(0, 8%) scale(1.12, 0.86)', offset: 0.8 },
      { transform: 'none' },
    ],
    { duration: 560, easing: 'ease-in-out' },
  );
  basket.querySelector('.basket-art').animate(
    [{ transform: 'none' }, { transform: 'scale(1.08, 0.94)', offset: 0.8 }, { transform: 'none' }],
    { duration: 380, delay: 380 },
  );
}

function wiggle(basket) {
  if (!basket || reduceMotion.matches) return;
  basket.querySelector('.basket-art').animate(
    [
      { transform: 'none' },
      { transform: 'rotate(-7deg) scale(1.06)' },
      { transform: 'rotate(7deg) scale(1.06)' },
      { transform: 'rotate(-5deg) scale(1.04)' },
      { transform: 'none' },
    ],
    { duration: 700, delay: 150, easing: 'ease-in-out' },
  );
}

async function finishRound(said) {
  const id = token;
  await said;
  await wait(250);
  if (id !== token) return;
  celebrate();
  speak(pick(CHEERS));
  await wait(3400);
  if (id === token) startRound(round + 1);
}

function starPoints(cx, cy, outer, inner) {
  return Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const a = (Math.PI * i) / 5 - Math.PI / 2;
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
}
