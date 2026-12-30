import { setupGame, sfx, tone, speak, celebrate, pick, random, wait } from '../shared/kit.js';

const ANIMALS = [
  { emoji: '🐹', name: 'Hamster', pitch: 1.25 },
  { emoji: '🐰', name: 'Bunny', pitch: 1.15 },
  { emoji: '🦔', name: 'Hedgehog', pitch: 1.05 },
  { emoji: '🐸', name: 'Frog', pitch: 0.85 },
  { emoji: '🐥', name: 'Chick', pitch: 1.4 },
  { emoji: '🐿️', name: 'Squirrel', pitch: 1.2 },
  { emoji: '🐻', name: 'Bear', pitch: 0.7 },
  { emoji: '🐭', name: 'Mouse', pitch: 1.35 },
  { emoji: '🦊', name: 'Fox', pitch: 0.95 },
];
const STARS = ['⭐', '✨', '🌟', '💛'];
const PRAISE = ['Hooray! You found so many friends!', 'Wow! Great finding!', 'Yay! You are super!'];
const MILESTONE = 10;
const FOUND_MS = 750;
const LEAVE_GRACE_MS = 300;

const holesEl = document.getElementById('holes');
const garden = document.getElementById('garden');
const countEl = document.getElementById('count');
const scoreEl = document.getElementById('score');
const friendsEl = document.getElementById('friends');
const effects = document.getElementById('effects');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

let holes = [];
let layout = '';
let found = 0;
let friends = [];
let playing = false;
let paused = false;
let lastHole = null;
let lastAnimal = null;
let session = 0;
let nextTimer = 0;

// Difficulty eases in over the first 40 finds, and stays gentle.
const pace = () => Math.min(1, found / 40);
const upTime = () => random(1900, 2600) - pace() * 450;
const gapTime = () => random(550, 1100) - pace() * 200;
const maxUp = () => (found < MILESTONE ? 1 : 2);

function buildHoles(count) {
  holes.forEach((h) => clearTimeout(h.timer));
  holes = Array.from({ length: count }, () => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'hole';
    el.setAttribute('aria-label', 'Hole');
    el.innerHTML = `
      <span class="mound"></span>
      <span class="pit"></span>
      <span class="peek"><span class="critter"><span class="face"></span></span></span>
      <span class="lip"></span>`;
    const hole = { el, face: el.querySelector('.face'), state: 'down', animal: null, timer: 0 };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      tap(hole);
    });
    el.addEventListener('click', (e) => {
      if (e.detail === 0) tap(hole);
    });
    return hole;
  });
  holesEl.replaceChildren(...holes.map((h) => h.el));
  lastHole = null;
}

// Six holes on small screens, nine when there is room; cell size fills the lawn.
function fit() {
  const w = garden.clientWidth - 24;
  const h = garden.clientHeight - Math.min(40, garden.clientHeight * 0.12);
  const count = w >= 520 && h >= 400 ? 9 : 6;
  const cols = count === 9 ? 3 : w > h * 1.15 ? 3 : 2;
  const rows = count / cols;
  const cell = Math.floor(Math.min(260, w / (cols * 1.1 - 0.1), h / (rows * 0.96 - 0.06)));
  holesEl.style.setProperty('--c', `${cell}px`);
  holesEl.style.setProperty('--cols', cols);
  const side = (garden.clientWidth - cell * (cols * 1.1 - 0.1)) / 2;
  const deco = Math.floor(Math.min(76, side * 0.3, (garden.clientHeight - 44) / 3.4));
  garden.style.setProperty('--side', `${Math.floor(side)}px`);
  garden.style.setProperty('--deco', `${deco}px`);
  garden.classList.toggle('roomy', side >= 110 && deco >= 26);
  const next = `${count}x${cols}`;
  if (next !== layout) {
    layout = next;
    buildHoles(count);
  }
}

function show(hole) {
  const animal = pick(ANIMALS.filter((a) => a !== lastAnimal));
  lastAnimal = animal;
  hole.animal = animal;
  hole.face.textContent = animal.emoji;
  hole.state = 'up';
  hole.el.classList.remove('found');
  hole.el.classList.add('up');
  hole.el.setAttribute('aria-label', animal.name);
  lastHole = hole;
  tone(420, { duration: 0.14, slide: 820, wave: 'sine', volume: 0.12 });
  hole.timer = setTimeout(() => hide(hole), upTime());
}

function hide(hole) {
  clearTimeout(hole.timer);
  hole.el.classList.remove('up');
  hole.el.setAttribute('aria-label', 'Hole');
  hole.state = 'leaving';
  hole.timer = setTimeout(() => {
    hole.state = 'down';
    hole.el.classList.remove('found');
  }, LEAVE_GRACE_MS);
}

function peek() {
  if (!playing || paused) return;
  const up = holes.filter((h) => h.state !== 'down').length;
  const free = holes.filter((h) => h.state === 'down' && h !== lastHole);
  if (up < maxUp() && free.length) show(pick(free));
  schedule(gapTime());
}

function schedule(ms) {
  clearTimeout(nextTimer);
  nextTimer = setTimeout(peek, ms);
}

function tap(hole) {
  if (!playing || paused) return;
  const catchable = hole.state === 'up' || (hole.state === 'leaving' && !hole.el.classList.contains('found'));
  if (!catchable) {
    sfx.tap();
    hole.el.classList.remove('puff');
    void hole.el.offsetWidth;
    hole.el.classList.add('puff');
    return;
  }
  clearTimeout(hole.timer);
  hole.state = 'found';
  hole.el.classList.add('up', 'found');
  giggle(hole.animal.pitch);
  stars(hole);
  hole.timer = setTimeout(() => hide(hole), FOUND_MS);
  score(hole.animal);
}

// A quick "hee-hee-hee", higher for small animals and lower for big ones.
function giggle(pitch) {
  const base = 760 * pitch;
  sfx.boing();
  for (let i = 0; i < 4; i++) {
    const f = base * (1 - i * 0.07);
    const delay = 0.12 + i * 0.1;
    tone(f, { delay, duration: 0.085, slide: f * 0.78, wave: 'triangle', volume: 0.32 });
    tone(f * 2, { delay, duration: 0.06, slide: f * 1.5, wave: 'sine', volume: 0.06 });
  }
}

function stars(hole) {
  const box = hole.face.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const count = reducedMotion.matches ? 5 : 9;
  const size = box.width;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2 + random(-0.25, 0.25);
    const distance = size * random(0.7, 1.1);
    const star = document.createElement('span');
    star.className = 'star';
    star.textContent = pick(STARS);
    star.style.left = `${x}px`;
    star.style.top = `${y}px`;
    star.style.setProperty('--s', `${Math.round(size * random(0.22, 0.34))}px`);
    star.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
    star.style.setProperty('--dy', `${Math.sin(angle) * distance}px`);
    star.style.setProperty('--spin', `${random(-120, 120)}deg`);
    effects.append(star);
    setTimeout(() => star.remove(), 850);
  }
}

function score(animal) {
  found += 1;
  friends = [...friends, animal.emoji].slice(-MILESTONE);
  countEl.textContent = String(found);
  renderFriends(true);
  scoreEl.animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }],
    { duration: 300, easing: 'ease-out' },
  );
  if (found % MILESTONE === 0) party();
  else setTimeout(() => speak(animal.name, { pitch: 1.3 }), 450);
}

// Everyone pops up to cheer, then the next round starts.
async function party() {
  const at = session;
  const still = () => session === at;
  paused = true;
  clearTimeout(nextTimer);
  await wait(500);
  if (!still()) return;
  celebrate();
  holes.forEach((hole, i) => setTimeout(() => still() && cheer(hole), 150 + i * 90));
  await wait(900);
  if (!still()) return;
  speak(pick(PRAISE));
  await wait(1900);
  if (!still()) return;
  holes.forEach(hide);
  friends = [];
  renderFriends(false);
  await wait(900);
  if (!still()) return;
  paused = false;
  schedule(300);
}

function cheer(hole) {
  clearTimeout(hole.timer);
  if (hole.state !== 'found') hole.face.textContent = pick(ANIMALS).emoji;
  hole.state = 'party';
  hole.el.classList.add('up');
}

function renderFriends(animateLast) {
  friendsEl.replaceChildren(
    ...Array.from({ length: MILESTONE }, (_, i) => {
      const slot = document.createElement('i');
      slot.textContent = friends[i] ?? '';
      if (animateLast && i === friends.length - 1) slot.className = 'new';
      return slot;
    }),
  );
}

function start() {
  clearTimeout(nextTimer);
  holes.forEach((h) => {
    clearTimeout(h.timer);
    h.state = 'down';
    h.el.classList.remove('up', 'found', 'puff');
  });
  session += 1;
  found = 0;
  friends = [];
  paused = false;
  playing = true;
  countEl.textContent = '0';
  renderFriends(false);
  schedule(1500);
}

new ResizeObserver(fit).observe(garden);
fit();
renderFriends(false);

setupGame({
  title: 'Peekaboo Garden',
  emoji: '🐹',
  intro: 'Find the animals in the garden!',
  onStart: start,
  onRestart: start,
});
