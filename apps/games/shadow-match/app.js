import { celebrate, draggable, pick, random, setupGame, sfx, shuffle, speak, wait } from '../shared/kit.js';

// Items with the same family have similar outlines, so they never share a round.
const ITEMS = [
  { emoji: '🦒', name: 'Giraffe', family: 'neck' },
  { emoji: '🦕', name: 'Dinosaur', family: 'neck' },
  { emoji: '🐘', name: 'Elephant' },
  { emoji: '🐢', name: 'Turtle', family: 'shell' },
  { emoji: '🐌', name: 'Snail', family: 'shell' },
  { emoji: '🦋', name: 'Butterfly' },
  { emoji: '🦀', name: 'Crab' },
  { emoji: '🐙', name: 'Octopus' },
  { emoji: '🐓', name: 'Rooster', family: 'bird' },
  { emoji: '🦩', name: 'Flamingo', family: 'bird' },
  { emoji: '🐇', name: 'Bunny' },
  { emoji: '🚗', name: 'Car' },
  { emoji: '🚁', name: 'Helicopter', family: 'air' },
  { emoji: '✈️', name: 'Airplane', family: 'air' },
  { emoji: '🍌', name: 'Banana' },
  { emoji: '🍐', name: 'Pear' },
  { emoji: '☂️', name: 'Umbrella' },
  { emoji: '🎸', name: 'Guitar' },
];

const FIRST_SIZE = 3;
const MAX_SIZE = 5;
const MAX_PICTURE = 170;
const PRAISE = ['You did it!', 'Well done!', 'Super matching!', 'Great job!', 'Hooray!'];
const SPARKS = ['✨', '⭐', '💫', '✨', '🌟', '✨'];

const stage = document.querySelector('.kit-stage');
const board = document.querySelector('.board');
const toys = document.querySelector('.toys');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

let level = 0;
let pieces = [];
let previous = [];
// Bumped on every new round so that pending steps of an old one stop.
let run = 0;

setupGame({
  title: 'Shadow Match',
  emoji: '🦒',
  intro: 'Help each picture find its shadow!',
  onRestart() {
    level = 0;
    newRound();
  },
});

new ResizeObserver(layout).observe(stage);
newRound();

function newRound() {
  run++;
  const size = Math.min(FIRST_SIZE + level, MAX_SIZE);
  const chosen = choose(size);
  const shadowSlots = shuffle(chosen.map((_, i) => i));
  const itemSlots = derange(shadowSlots);
  pieces = chosen.map((item, i) => ({
    item,
    done: false,
    shadow: makeShadow(item),
    toy: makeToy(item),
    shadowSlot: shadowSlots[i],
    toySlot: itemSlots[i],
    shadowJitter: [random(-1, 1), random(-1, 1)],
    toyJitter: [random(-1, 1), random(-1, 1)],
  }));
  pieces.forEach((piece, i) => {
    piece.toy.style.animationDelay = `${0.1 + i * 0.08}s`;
    piece.toy.querySelector('.pic').style.rotate = `${random(-12, 12)}deg`;
  });
  board.replaceChildren(...pieces.map((p) => p.shadow));
  toys.replaceChildren(...pieces.map((p) => p.toy));
  previous = chosen;
  layout();
}

// Picks items with clearly different outlines, avoiding last round's items.
function choose(count) {
  const fresh = shuffle(ITEMS.filter((item) => !previous.includes(item)));
  const chosen = [];
  for (const item of fresh) {
    if (item.family && chosen.some((other) => other.family === item.family)) continue;
    chosen.push(item);
    if (chosen.length === count) break;
  }
  return chosen;
}

// Shuffles the slots so no picture starts right below its own shadow.
function derange(slots) {
  if (slots.length < 2) return [...slots];
  let result;
  do {
    result = shuffle(slots);
  } while (result.some((slot, i) => slot === slots[i]));
  return result;
}

function makeShadow(item) {
  const shadow = document.createElement('div');
  shadow.className = 'shadow';
  shadow.setAttribute('role', 'img');
  shadow.setAttribute('aria-label', `${item.name} shadow`);
  shadow.append(picture(item));
  shadow.addEventListener('click', () => {
    if (shadow.classList.contains('matched')) return;
    replay(shadow, 'wiggle');
    sfx.tap();
  });
  return shadow;
}

function makeToy(item) {
  const toy = document.createElement('div');
  toy.className = 'toy';
  toy.setAttribute('role', 'img');
  toy.setAttribute('aria-label', item.name);
  toy.append(picture(item));
  draggable(toy, {
    targets: () => pieces.filter((p) => !p.done).map((p) => p.shadow),
    onDrop: (target, el) => drop(item, target, el),
    onPickUp: () => sfx.tap(),
  });
  onTap(toy, () => {
    replay(toy, 'wiggle');
    speak(`${item.name}!`);
  });
  return toy;
}

function picture(item) {
  const pic = document.createElement('span');
  pic.className = 'pic';
  pic.textContent = item.emoji;
  return pic;
}

// Click also fires after a drag, so only count it as a tap if the pointer barely moved.
function onTap(el, handler) {
  let start = null;
  el.addEventListener('pointerdown', (e) => (start = { x: e.clientX, y: e.clientY }));
  el.addEventListener('click', (e) => {
    if (!start || el.dataset.locked) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 12) handler();
  });
}

function drop(item, target, toy) {
  const piece = pieces.find((p) => p.item === item);
  if (target !== piece.shadow) {
    sfx.oops();
    replay(target, 'nope');
    return false;
  }
  piece.done = true;
  toy.dataset.locked = '1';
  snap(toy, target).then(() => reveal(target));
  sfx.ding();
  speak(`${item.name}!`);
  if (pieces.every((p) => p.done)) finishRound();
  return true;
}

// Glides a copy of the picture from where it was dropped onto the shadow.
function snap(toy, shadow) {
  const from = toy.getBoundingClientRect();
  const to = shadow.getBoundingClientRect();
  const ghost = document.createElement('div');
  ghost.className = 'ghost';
  const pic = toy.querySelector('.pic');
  const tilt = pic.style.rotate || '0deg';
  ghost.append(picture({ emoji: pic.textContent }));
  ghost.style.left = `${to.left}px`;
  ghost.style.top = `${to.top}px`;
  ghost.style.setProperty('--size', `${to.width}px`);
  document.body.append(ghost);
  toy.style.visibility = 'hidden';

  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const scale = from.width / to.width;
  const duration = reducedMotion.matches ? 1 : 220;
  const glide = ghost.animate(
    [{ transform: `translate(${dx}px, ${dy}px) scale(${scale}) rotate(${tilt})` }, { transform: 'none' }],
    { duration, easing: 'ease-out', fill: 'forwards' },
  );
  return glide.finished.then(() => ghost.remove());
}

function reveal(shadow) {
  shadow.classList.add('matched');
  if (reducedMotion.matches) return;
  const reach = shadow.offsetWidth * 0.6;
  SPARKS.forEach((spark, i) => {
    const angle = (i / SPARKS.length) * Math.PI * 2 + random(-0.3, 0.3);
    const el = document.createElement('span');
    el.className = 'spark';
    el.textContent = spark;
    el.style.setProperty('--dx', `${Math.cos(angle) * reach}px`);
    el.style.setProperty('--dy', `${Math.sin(angle) * reach}px`);
    shadow.append(el);
    setTimeout(() => el.remove(), 900);
  });
}

async function finishRound() {
  const thisRun = run;
  await wait(900);
  if (thisRun !== run) return;
  celebrate();
  board.querySelectorAll('.shadow').forEach((shadow, i) => {
    shadow.style.animationDelay = `${i * 0.1}s`;
    shadow.classList.add('party');
  });
  await wait(500);
  if (thisRun !== run) return;
  await Promise.all([speak(pick(PRAISE)), wait(2600)]);
  if (thisRun !== run) return;
  level++;
  newRound();
}

// Lays out shadows and pictures in a loose grid that fits the available space.
function layout() {
  for (const piece of pieces) {
    place(board, piece.shadow, piece.shadowSlot, piece.shadowJitter);
    place(toys, piece.toy, piece.toySlot, piece.toyJitter);
  }
}

function place(area, el, slot, jitter) {
  const style = getComputedStyle(area);
  const w = area.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  const h = area.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  const { cols, rows } = bestGrid(w, h, pieces.length);
  const cellW = w / cols;
  const cellH = h / rows;
  const size = Math.min(cellW * 0.82, cellH * 0.82, MAX_PICTURE);
  const row = Math.floor(slot / cols);
  const inRow = row === rows - 1 ? pieces.length - row * cols : cols;
  const centerX = parseFloat(style.paddingLeft) + ((cols - inRow) * cellW) / 2 + (slot % cols + 0.5) * cellW;
  const centerY = parseFloat(style.paddingTop) + (row + 0.5) * cellH;
  const x = centerX + jitter[0] * ((cellW - size) / 2) * 0.8;
  const y = centerY + jitter[1] * ((cellH - size) / 2) * 0.8;
  el.style.left = `${x - size / 2}px`;
  el.style.top = `${y - size / 2}px`;
  el.style.setProperty('--size', `${size}px`);
}

function bestGrid(w, h, count) {
  let best = null;
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    const cell = Math.min(w / cols, h / rows);
    if (!best || cell > best.cell + 1) best = { cols, rows, cell };
  }
  return best;
}

// Restarts a CSS animation class even if it is already set.
function replay(el, name) {
  el.classList.remove('wiggle', 'nope');
  void el.offsetWidth;
  el.classList.add(name);
}
