import { setupGame, sfx, speak, celebrate, draggable, shuffle, pick, random, wait, audio, output, tone, NOTES } from '../shared/kit.js';

const SHAPES = {
  circle: '<circle cx="50" cy="50" r="44"/>',
  square: '<rect x="8" y="8" width="84" height="84" rx="9"/>',
  triangle: '<path d="M50 8 95 88H5Z"/>',
  star: `<polygon points="${polygonPoints(50, 54, 48, 10, 21)}"/>`,
  heart: '<path d="M50 90C21 69 5 53 5 33 5 17 17 8 30 8c9 0 16 5 20 13 4-8 11-13 20-13 13 0 25 9 25 25 0 20-16 36-45 57Z"/>',
  moon: '<path d="M45.8 6.2A44 44 0 1 0 92.9 60 36 36 0 1 1 45.8 6.2Z"/>',
  diamond: '<path d="M50 4 88 50 50 96 12 50Z"/>',
  hexagon: `<polygon points="${polygonPoints(50, 50, 47, 6)}"/>`,
  oval: '<ellipse cx="50" cy="50" rx="46" ry="31"/>',
};
const BASIC = ['circle', 'square', 'triangle', 'star', 'heart'];
const EXTRA = ['moon', 'diamond', 'hexagon', 'oval'];

const PAINTS = [
  { fill: '#ff4f5e', dark: '#b3202e' },
  { fill: '#ff9f1c', dark: '#b8630a' },
  { fill: '#ffd23f', dark: '#b08500' },
  { fill: '#3cc46b', dark: '#1d7f3f' },
  { fill: '#2d8ff0', dark: '#1656a3' },
  { fill: '#9b5de5', dark: '#5c2d9a' },
  { fill: '#ff6fb5', dark: '#b8357a' },
  { fill: '#1ec8c8', dark: '#0d7f80' },
];

const CHEERS = ['You did it!', 'Great job!', 'All in!', 'Hooray!', 'Super!'];

// Sizes relative to one shape: gap between holes, board padding, room around each loose piece.
const GAP = 0.32;
const PAD = 0.38;
const SPREAD = 1.2;
const MAX_SIZE = 150;
const MAX_COLS = 4;

const arena = document.querySelector('.arena');
const board = document.querySelector('.board');
const holesEl = document.querySelector('.holes');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

let round = 0;
let token = 0;
let pieces = [];
let arenaSize = '';
let knockBuffer = null;

setupGame({
  title: 'Shape Sorter',
  emoji: '🔺',
  intro: 'Put each shape in its hole!',
  onStart: () => startRound(0),
  onRestart: () => startRound(0),
});

startRound(0, { quiet: true });

new ResizeObserver(() => {
  if (`${arena.clientWidth}x${arena.clientHeight}` !== arenaSize) layout();
}).observe(arena);

// Rounds grow from 4 to 6 shapes; from round 3 on, one new shape joins each round.
function shapesFor(n) {
  if (n === 0) return shuffle(BASIC).slice(0, 4);
  if (n === 1) return shuffle(BASIC);
  const fresh = EXTRA[n - 2];
  const known = [...BASIC, ...EXTRA.slice(0, Math.max(0, n - 2))];
  const others = shuffle(known.filter((s) => s !== fresh));
  const count = n === 2 ? 5 : 6;
  return shuffle([...(fresh ? [fresh] : []), ...others].slice(0, count));
}

function startRound(n, { quiet = false } = {}) {
  token++;
  round = n;
  const shapes = shapesFor(n);
  const paints = shuffle(PAINTS);
  holesEl.replaceChildren(...shuffle(shapes).map(makeHole));
  pieces.forEach((piece) => piece.remove());
  pieces = shapes.map((shape, i) => makePiece(shape, paints[i], i));
  arena.append(...pieces);
  layout();
  const fresh = EXTRA[n - 2];
  if (!quiet && fresh) {
    speak(`A new shape! ${capital(fresh)}!`);
    nudge(holeFor(fresh));
  }
}

function makeHole(shape) {
  const hole = document.createElement('div');
  hole.className = 'hole';
  hole.dataset.shape = shape;
  hole.innerHTML = `
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <g fill="#ffe2b0" stroke="#ffe2b0" stroke-width="3" stroke-linejoin="round" opacity=".75" transform="translate(0 3)">${SHAPES[shape]}</g>
      <g fill="url(#pit)" stroke="#1e0f05" stroke-width="3" stroke-linejoin="round">${SHAPES[shape]}</g>
    </svg>`;
  return hole;
}

function makePiece(shape, { fill, dark }, index) {
  const piece = document.createElement('div');
  piece.className = 'piece';
  piece.dataset.shape = shape;
  piece.setAttribute('role', 'img');
  piece.setAttribute('aria-label', shape);
  piece.style.setProperty('--rot', `${random(-12, 12).toFixed(1)}deg`);
  piece.style.setProperty('--delay', `${150 + index * 80}ms`);
  piece.innerHTML = `
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <g class="side" fill="${dark}" stroke="${dark}" stroke-width="3" stroke-linejoin="round" transform="translate(0 6)">${SHAPES[shape]}</g>
      <g fill="${fill}" stroke="${dark}" stroke-width="3" stroke-linejoin="round">${SHAPES[shape]}</g>
      <g fill="url(#gloss)">${SHAPES[shape]}</g>
    </svg>`;
  draggable(piece, {
    targets: () => [...holesEl.querySelectorAll('.hole:not(.filled)')],
    onPickUp: () => sfx.tap(),
    onDrop: (hole) => drop(piece, hole),
  });
  return piece;
}

const holeFor = (shape) => holesEl.querySelector(`[data-shape="${shape}"]`);
const capital = (word) => word[0].toUpperCase() + word.slice(1);

// Pick the split between board and loose pieces (stacked or side by side) that gives the biggest shapes.
function layout() {
  const w = arena.clientWidth;
  const h = arena.clientHeight;
  arenaSize = `${w}x${h}`;
  const n = pieces.length;
  let best = null;
  for (const wide of [false, true]) {
    for (let f = 0.36; f <= 0.64; f += 0.02) {
      const boardFit = fitBoard(n, wide ? w * f : w, wide ? h : h * f);
      const trayFit = fitTray(n, wide ? w * (1 - f) : w, wide ? h : h * (1 - f));
      const size = Math.min(boardFit.size, trayFit.size, MAX_SIZE);
      if (!best || size > best.size + 0.5) best = { size, wide, f, cols: boardFit.cols, rows: boardFit.rows };
    }
  }
  const { size, wide, f, cols, rows } = best;
  const boardW = size * (cols + (cols - 1) * GAP + PAD * 2);
  const boardH = size * (rows + (rows - 1) * GAP + PAD * 2);
  arena.style.setProperty('--s', `${size}px`);
  arena.style.setProperty('--cols', cols);
  const space = size * 0.25 + 14;
  let tray;
  if (wide) {
    const left = Math.max(0, (w * f - boardW) / 2);
    const top = (h - boardH) / 2;
    placeBoard(left, top);
    tray = { x: left + boardW + space, y: 0, w: w - left - boardW - space, h };
  } else {
    const top = Math.max(0, (h * f - boardH) / 2);
    placeBoard((w - boardW) / 2, top);
    tray = { x: 0, y: top + boardH + space, w, h: h - top - boardH - space };
  }
  scatter(tray, size);
}

function placeBoard(left, top) {
  board.style.left = `${left}px`;
  board.style.top = `${top}px`;
}

function fitBoard(n, w, h) {
  let best = { size: 0 };
  for (let cols = 1; cols <= Math.min(n, MAX_COLS); cols++) {
    const rows = Math.ceil(n / cols);
    const size = Math.min(w / (cols + (cols - 1) * GAP + PAD * 2), h / (rows + (rows - 1) * GAP + PAD * 2 + 0.2));
    if (size > best.size) best = { size, cols, rows };
  }
  return best;
}

function fitTray(n, w, h) {
  const cells = Math.ceil(n * 1.3);
  let best = { size: 0 };
  for (let cols = 1; cols <= cells; cols++) {
    const rows = Math.ceil(cells / cols);
    const size = Math.min(w / cols, h / rows) / SPREAD;
    if (size > best.size) best = { size, cols, rows };
  }
  return best;
}

// One loose piece per grid cell, jittered so it looks tipped out of the box.
function scatter(tray, size) {
  const loose = pieces.filter((piece) => !piece.dataset.locked);
  const { cols, rows } = fitTray(pieces.length, tray.w, tray.h);
  const cellW = tray.w / cols;
  const cellH = tray.h / rows;
  const freeX = Math.max(0, cellW - size * 1.08) / 2;
  const freeY = Math.max(0, cellH - size * 1.08) / 2;
  const cells = shuffle([...Array(cols * rows).keys()]);
  loose.forEach((piece, i) => {
    const col = cells[i] % cols;
    const row = Math.floor(cells[i] / cols);
    piece.style.left = `${tray.x + (col + 0.5) * cellW - size / 2 + random(-freeX, freeX)}px`;
    piece.style.top = `${tray.y + (row + 0.5) * cellH - size / 2 + random(-freeY, freeY)}px`;
  });
}

function drop(piece, hole) {
  if (hole.dataset.shape !== piece.dataset.shape) {
    sfx.oops();
    shake(hole);
    nudge(holeFor(piece.dataset.shape));
    return false;
  }
  const said = place(piece, hole);
  if (pieces.every((p) => p.dataset.locked)) finishRound(said);
  return true;
}

// Fly the piece into the hole, then clunk and say the shape's name as it lands.
function place(piece, hole) {
  const from = piece.getBoundingClientRect();
  const rotation = getComputedStyle(piece).getPropertyValue('--rot');
  piece.dataset.locked = '1';
  piece.style.transform = '';
  piece.style.left = '';
  piece.style.top = '';
  piece.classList.add('placed');
  hole.classList.add('filled');
  hole.append(piece);
  const landing = reduceMotion.matches ? 0 : 0.22;
  clunk(landing);
  if (!reduceMotion.matches) {
    const to = piece.getBoundingClientRect();
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    piece.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(1.12)` },
        { transform: 'scale(1.06)', offset: 0.7 },
        { transform: 'scale(0.92)', offset: 0.85 },
        { transform: 'none' },
      ],
      { duration: 320, easing: 'ease-in' },
    );
    piece.querySelector('svg').animate([{ transform: `rotate(${rotation})` }, { transform: 'none' }], { duration: 230 });
  }
  return wait(landing * 1000).then(() => speak(`${capital(piece.dataset.shape)}!`));
}

// A short wooden knock: a falling low sine with a muffled click on top.
function clunk(delay = 0) {
  const ac = audio();
  const t = ac.currentTime + delay;
  const body = ac.createOscillator();
  body.type = 'sine';
  body.frequency.setValueAtTime(200, t);
  body.frequency.exponentialRampToValueAtTime(65, t + 0.16);
  const bodyGain = ac.createGain();
  bodyGain.gain.setValueAtTime(0.0001, t);
  bodyGain.gain.exponentialRampToValueAtTime(0.9, t + 0.006);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
  body.connect(bodyGain).connect(output());
  body.start(t);
  body.stop(t + 0.3);

  knockBuffer ??= noiseBuffer(ac, 0.06);
  const knock = ac.createBufferSource();
  knock.buffer = knockBuffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1400;
  const knockGain = ac.createGain();
  knockGain.gain.setValueAtTime(0.7, t);
  knockGain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
  knock.connect(filter).connect(knockGain).connect(output());
  knock.start(t);

  tone(NOTES.G5, { delay: delay + 0.09, duration: 0.25, volume: 0.22 });
  tone(NOTES.C6, { delay: delay + 0.16, duration: 0.35, volume: 0.2 });
}

function noiseBuffer(ac, seconds) {
  const buffer = new AudioBuffer({ length: Math.round(ac.sampleRate * seconds), sampleRate: ac.sampleRate });
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function shake(hole) {
  if (reduceMotion.matches) return;
  hole.animate(
    [{ transform: 'none' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-3px)' }, { transform: 'none' }],
    { duration: 380 },
  );
}

function nudge(hole) {
  if (!hole) return;
  hole.classList.remove('hint');
  void hole.offsetWidth;
  hole.classList.add('hint');
}

async function finishRound(said) {
  const id = token;
  await said;
  await wait(250);
  if (id !== token) return;
  celebrate();
  speak(pick(CHEERS));
  if (!reduceMotion.matches) {
    board.animate(
      [{ transform: 'none' }, { transform: 'translateY(-14px) rotate(-1.5deg)' }, { transform: 'none' }, { transform: 'translateY(-8px) rotate(1deg)' }, { transform: 'none' }],
      { duration: 900, easing: 'ease-in-out' },
    );
  }
  await wait(3400);
  if (id === token) startRound(round + 1);
}

function polygonPoints(cx, cy, outer, count, inner = outer) {
  return Array.from({ length: count }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const a = (Math.PI * 2 * i) / count - Math.PI / 2;
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
}
