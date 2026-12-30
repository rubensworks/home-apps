import { setupGame, sfx, tone, NOTES, speak, celebrate, pick, random, wait } from '../shared/kit.js';

const COLORS = ['#ff4d6d', '#ff9f1c', '#ffd60a', '#3fd16b', '#1fa2ff', '#7b5cff', '#ff5ccd', '#00c4c9'];
const TUNE = ['C5', 'E5', 'G5', 'A5', 'G5', 'E5', 'D5', 'G5', 'C6', 'A5', 'G5', 'E5', 'D5', 'C5'].map((n) => NOTES[n]);
const SURPRISES = ['⭐', '💖', '🌈', '🦋', '🐶', '🐱', '🐰', '🐻', '🐼', '🐥', '🐸', '🦄'];
const PRAISE = ['Hooray!', 'Wow! Ten balloons!', 'Super popping!', 'Yay! Great job!'];
const MILESTONE = 10;
const SPAWN_GAP = 900;
const QUICK_SPAWN_GAP = 450;

const BALLOON_SVG = `
  <svg viewBox="0 0 100 190" aria-hidden="true">
    <path class="string" d="M50 119q-9 12 0 24t0 24 0 22"/>
    <path class="knot" d="M50 109l-7 11q7-3 14 0z"/>
    <path class="body" d="M50 4C77 4 95 25 95 52c0 30-25 52-45 60C30 104 5 82 5 52 5 25 23 4 50 4z"/>
    <path d="M50 4C77 4 95 25 95 52c0 30-25 52-45 60C30 104 5 82 5 52 5 25 23 4 50 4z" fill="url(#balloon-shade)"/>
    <ellipse cx="32" cy="34" rx="11" ry="18" transform="rotate(25 32 34)" fill="url(#balloon-shine)"/>
    <circle cx="27" cy="62" r="3.5" fill="#fff" opacity="0.6"/>
  </svg>`;

const layer = document.getElementById('balloons');
const effects = document.getElementById('effects');
const countEl = document.getElementById('count');
const counterEl = document.getElementById('counter');
const dotsEl = document.getElementById('dots');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

let balloons = [];
let popped = 0;
let noteIndex = 0;
let dotColors = [];
let lastColors = [];
let lastSpawn = 0;
let lastFrame = 0;
let view = measure();

function measure() {
  const w = innerWidth;
  const h = innerHeight;
  const size = Math.round(Math.min(150, Math.max(96, Math.min(w, h) * 0.22)));
  const target = Math.min(7, Math.max(4, Math.floor(w / (size * 1.15))));
  document.documentElement.style.setProperty('--size', `${size}px`);
  return { w, h, size, target };
}

function pickColor() {
  const color = pick(COLORS.filter((c) => !lastColors.includes(c)));
  lastColors = [color, ...lastColors].slice(0, 3);
  return color;
}

// Picks a horizontal spot (0..1) far from the balloons still low on the screen.
function freeSpot() {
  const low = balloons.filter((b) => b.y > view.h * 0.4);
  let best = Math.random();
  let bestGap = -1;
  for (let i = 0; i < 10; i++) {
    const fx = Math.random();
    const gap = Math.min(1, ...low.map((b) => Math.abs(b.fx - fx)));
    if (gap > bestGap) {
      best = fx;
      bestGap = gap;
    }
  }
  return best;
}

function spawn(y = view.h + view.size * 0.2) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'balloon';
  el.setAttribute('aria-label', 'Balloon');
  el.innerHTML = BALLOON_SVG;
  const balloon = {
    el,
    color: pickColor(),
    fx: freeSpot(),
    y,
    speed: view.h / random(8, 11),
    phase: random(0, Math.PI * 2),
    sway: random(0.8, 1.4),
  };
  el.style.color = balloon.color;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    pop(balloon);
  });
  el.addEventListener('click', (e) => {
    if (e.detail === 0) pop(balloon);
  });
  layer.append(el);
  balloons.push(balloon);
  place(balloon, performance.now() / 1000);
}

function place(b, t) {
  const still = reducedMotion.matches;
  const amp = still ? 0 : view.size * 0.12;
  const swing = t * b.sway + b.phase;
  const x = amp + b.fx * (view.w - view.size - amp * 2) + Math.sin(swing) * amp;
  const tilt = still ? 0 : Math.cos(swing) * 5;
  b.el.style.transform = `translate3d(${x}px, ${b.y}px, 0) rotate(${tilt}deg)`;
}

function frame(now) {
  const t = now / 1000;
  const dt = Math.min(0.05, t - lastFrame);
  lastFrame = t;
  for (const b of balloons) {
    b.y -= b.speed * dt;
    place(b, t);
  }
  const gone = balloons.filter((b) => b.y < -view.size * 2);
  gone.forEach((b) => b.el.remove());
  balloons = balloons.filter((b) => !gone.includes(b));
  const gap = balloons.length < view.target - 1 ? QUICK_SPAWN_GAP : SPAWN_GAP;
  if (balloons.length < view.target && now - lastSpawn > gap) {
    spawn();
    lastSpawn = now;
  }
  requestAnimationFrame(frame);
}

function pop(balloon) {
  if (!balloons.includes(balloon)) return;
  balloons = balloons.filter((b) => b !== balloon);
  const { el, color } = balloon;
  const box = el.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height * 0.45;

  sfx.pop();
  playNote();
  burst(x, y, color);
  if (Math.random() < 1 / 3) surprise(x, y);

  el.disabled = true;
  el.querySelector('svg').animate(
    [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.35)', opacity: 0 }],
    { duration: 140, easing: 'ease-out', fill: 'forwards' },
  );
  setTimeout(() => el.remove(), 160);
  score(color);
}

function playNote() {
  const freq = TUNE[noteIndex];
  noteIndex = (noteIndex + 1) % TUNE.length;
  tone(freq, { delay: 0.04, duration: 0.7, wave: 'sine', volume: 0.32 });
  tone(freq * 2, { delay: 0.04, duration: 0.35, wave: 'triangle', volume: 0.08 });
}

function burst(x, y, color) {
  const count = 14;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + random(-0.2, 0.2);
    const distance = view.size * random(0.55, 1.05);
    const bit = document.createElement('i');
    bit.className = i % 4 === 0 ? 'bit square' : 'bit';
    bit.style.left = `${x}px`;
    bit.style.top = `${y}px`;
    bit.style.background = i % 3 === 0 ? pick(COLORS) : color;
    bit.style.setProperty('--s', `${Math.round(random(8, 16))}px`);
    bit.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
    bit.style.setProperty('--dy', `${Math.sin(angle) * distance}px`);
    effects.append(bit);
    setTimeout(() => bit.remove(), 750);
  }
  const ring = document.createElement('i');
  ring.className = 'ring';
  ring.style.left = `${x}px`;
  ring.style.top = `${y}px`;
  effects.append(ring);
  setTimeout(() => ring.remove(), 400);
}

function surprise(x, y) {
  const el = document.createElement('span');
  el.className = 'surprise';
  el.textContent = pick(SURPRISES);
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.style.setProperty('--spin', reducedMotion.matches ? '0deg' : `${random(-200, 200)}deg`);
  effects.append(el);
  setTimeout(() => el.remove(), 1850);
}

function score(color) {
  popped += 1;
  dotColors = popped % MILESTONE === 1 ? [color] : [...dotColors, color];
  countEl.textContent = String(popped);
  renderDots();
  counterEl.animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }],
    { duration: 280, easing: 'ease-out' },
  );
  if (popped % MILESTONE === 0) party();
}

async function party() {
  const at = popped;
  celebrate();
  await wait(900);
  speak(pick(PRAISE));
  await wait(900);
  if (popped === at) {
    dotColors = [];
    renderDots();
  }
}

function renderDots() {
  dotsEl.replaceChildren(
    ...Array.from({ length: MILESTONE }, (_, i) => {
      const dot = document.createElement('i');
      if (dotColors[i]) {
        dot.className = 'on';
        dot.style.backgroundColor = dotColors[i];
      }
      return dot;
    }),
  );
}

function fill() {
  const start = [0.3, 0.55, 0.8, 0.45, 0.7];
  start.slice(0, Math.min(3, view.target)).forEach((f) => spawn(view.h * f));
}

function reset() {
  balloons.forEach((b) => b.el.remove());
  balloons = [];
  effects.replaceChildren();
  popped = 0;
  noteIndex = 0;
  dotColors = [];
  countEl.textContent = '0';
  renderDots();
  fill();
  lastSpawn = performance.now();
}

addEventListener('resize', () => {
  view = measure();
});

renderDots();
fill();
requestAnimationFrame((now) => {
  lastFrame = now / 1000;
  frame(now);
});

setupGame({
  title: 'Balloon Pop',
  emoji: '🎈',
  intro: 'Pop the balloons!',
  onRestart: reset,
});
