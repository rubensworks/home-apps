import { setupGame, sfx, speak, random } from '../shared/kit.js';

const COLORS = [
  { name: 'Red', paint: '#ff3b3b' },
  { name: 'Orange', paint: '#ff8a1f' },
  { name: 'Yellow', paint: '#ffd21f' },
  { name: 'Green', paint: '#2ec45a' },
  { name: 'Blue', paint: '#2f7dff' },
  { name: 'Purple', paint: '#9b4dff' },
  { name: 'Pink', paint: '#ff5fb4' },
  { name: 'Black', paint: '#26262e' },
  { name: 'Rainbow', paint: 'rainbow' },
];

const STAMPS = [
  { name: 'Star', emoji: '⭐' },
  { name: 'Heart', emoji: '❤️' },
  { name: 'Flower', emoji: '🌸' },
  { name: 'Sun', emoji: '☀️' },
  { name: 'Puppy', emoji: '🐶' },
  { name: 'Kitty', emoji: '🐱' },
  { name: 'Bunny', emoji: '🐰' },
  { name: 'Butterfly', emoji: '🦋' },
  { name: 'Fish', emoji: '🐠' },
];

const SIZES = [
  { name: 'Small', brush: 8, stamp: 46 },
  { name: 'Medium', brush: 18, stamp: 74 },
  { name: 'Big', brush: 36, stamp: 112 },
];

const RAINBOW_SWATCH = 'conic-gradient(#ff3b3b, #ff8a1f, #ffd21f, #2ec45a, #2f7dff, #9b4dff, #ff5fb4, #ff3b3b)';
const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
const STORE_KEY = 'finger-paint:picture';
const POP_MS = 320;
const SAVE_EVERY_MS = 1000;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const state = { mode: 'brush', color: COLORS[0], stamp: STAMPS[0], size: SIZES[1] };

const paper = document.querySelector('.paper');
const art = paper.querySelector('.art');
const fx = paper.querySelector('.fx');
const hint = paper.querySelector('.hint');
const tools = document.querySelector('.tools');
const trash = tools.querySelector('.trash');
const artCtx = art.getContext('2d');
const fxCtx = fx.getContext('2d');

const buffer = { width: 0, height: 0, scale: 1 };
const strokes = new Map();
const popping = [];
let drawn = false;
let saveTimer = 0;
let armTimer = 0;

// Canvas size

function fitCanvas() {
  const { width, height } = paper.getBoundingClientRect();
  growCanvas(Math.ceil(width), Math.ceil(height));
}

// The canvas only ever grows, so shrinking or rotating the window never crops the picture.
function growCanvas(width, height, scale = window.devicePixelRatio || 1) {
  width = Math.max(width, buffer.width);
  height = Math.max(height, buffer.height);
  if (width === buffer.width && height === buffer.height && scale === buffer.scale) return;
  const old = buffer.width && drawn ? copyOf(art) : null;
  for (const canvas of [art, fx]) {
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }
  if (old) artCtx.drawImage(old, 0, 0, buffer.width * scale, buffer.height * scale);
  Object.assign(buffer, { width, height, scale });
  for (const ctx of [artCtx, fxCtx]) {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }
}

function copyOf(canvas) {
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  copy.getContext('2d').drawImage(canvas, 0, 0);
  return copy;
}

function pointFrom(event) {
  const rect = art.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

// Brush strokes: a quadratic curve through the midpoints of the pointer samples keeps lines smooth.

const paintOf = (stroke) => (stroke.paint === 'rainbow' ? `hsl(${stroke.hue} 95% 55%)` : stroke.paint);

function startStroke(id, point) {
  const stroke = { last: point, mid: point, width: state.size.brush, paint: state.color.paint, hue: random(0, 360) };
  strokes.set(id, stroke);
  artCtx.beginPath();
  artCtx.arc(point.x, point.y, stroke.width / 2, 0, Math.PI * 2);
  artCtx.fillStyle = paintOf(stroke);
  artCtx.fill();
  markDrawn();
}

function extendStroke(stroke, point) {
  const distance = Math.hypot(point.x - stroke.last.x, point.y - stroke.last.y);
  if (distance < 1) return;
  const mid = { x: (stroke.last.x + point.x) / 2, y: (stroke.last.y + point.y) / 2 };
  artCtx.lineWidth = stroke.width;
  if (stroke.paint === 'rainbow') {
    rainbowCurve(stroke, mid, distance);
  } else {
    artCtx.beginPath();
    artCtx.moveTo(stroke.mid.x, stroke.mid.y);
    artCtx.quadraticCurveTo(stroke.last.x, stroke.last.y, mid.x, mid.y);
    artCtx.strokeStyle = stroke.paint;
    artCtx.stroke();
  }
  stroke.last = point;
  stroke.mid = mid;
}

// Tiny pieces with slowly shifting hue, so the colors blend instead of showing round blobs.
function rainbowCurve(stroke, end, distance) {
  const { mid: start, last: control } = stroke;
  const pieces = Math.ceil(distance / 2);
  let from = start;
  for (let i = 1; i <= pieces; i++) {
    const t = i / pieces;
    const to = {
      x: (1 - t) ** 2 * start.x + 2 * (1 - t) * t * control.x + t ** 2 * end.x,
      y: (1 - t) ** 2 * start.y + 2 * (1 - t) * t * control.y + t ** 2 * end.y,
    };
    stroke.hue = (stroke.hue + (distance * 0.7) / pieces) % 360;
    artCtx.beginPath();
    artCtx.moveTo(from.x, from.y);
    artCtx.lineTo(to.x, to.y);
    artCtx.strokeStyle = paintOf(stroke);
    artCtx.stroke();
    from = to;
  }
}

function endStroke(stroke) {
  artCtx.beginPath();
  artCtx.moveTo(stroke.mid.x, stroke.mid.y);
  artCtx.lineTo(stroke.last.x, stroke.last.y);
  artCtx.lineWidth = stroke.width;
  artCtx.strokeStyle = paintOf(stroke);
  artCtx.stroke();
}

// Stamps pop in on the effects layer, then settle onto the picture.

function placeStamp(point) {
  sfx.pop();
  const stamp = { emoji: state.stamp.emoji, size: state.size.stamp, tilt: random(-0.3, 0.3), born: performance.now(), ...point };
  markDrawn();
  if (reducedMotion.matches) {
    drawStamp(artCtx, stamp, 1);
    scheduleSave();
    return;
  }
  popping.push(stamp);
  if (popping.length === 1) requestAnimationFrame(animateStamps);
}

function animateStamps(now) {
  fxCtx.clearRect(0, 0, buffer.width, buffer.height);
  for (const stamp of [...popping]) {
    const t = Math.max(0, (now - stamp.born) / POP_MS);
    if (t < 1) {
      drawStamp(fxCtx, stamp, popScale(t));
    } else {
      drawStamp(artCtx, stamp, 1);
      popping.splice(popping.indexOf(stamp), 1);
    }
  }
  if (popping.length) requestAnimationFrame(animateStamps);
  else scheduleSave();
}

// Grows past full size, then settles back.
function popScale(t) {
  const overshoot = 2.6;
  return 1 + (overshoot + 1) * (t - 1) ** 3 + overshoot * (t - 1) ** 2;
}

function drawStamp(ctx, stamp, scale) {
  ctx.save();
  ctx.translate(stamp.x, stamp.y);
  ctx.rotate(stamp.tilt);
  ctx.scale(scale, scale);
  ctx.font = `${stamp.size}px ${EMOJI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000';
  ctx.fillText(stamp.emoji, 0, 0);
  ctx.restore();
}

// Painting with fingers or a mouse; every finger gets its own stroke.

paper.addEventListener('pointerdown', (event) => {
  if (event.button > 0) return;
  event.preventDefault();
  paper.setPointerCapture(event.pointerId);
  disarmTrash();
  const point = pointFrom(event);
  if (state.mode === 'stamp') placeStamp(point);
  else startStroke(event.pointerId, point);
});

paper.addEventListener('pointermove', (event) => {
  const stroke = strokes.get(event.pointerId);
  if (!stroke) return;
  const samples = event.getCoalescedEvents?.() ?? [];
  for (const sample of samples.length ? samples : [event]) extendStroke(stroke, pointFrom(sample));
});

for (const type of ['pointerup', 'pointercancel']) {
  paper.addEventListener(type, (event) => {
    const stroke = strokes.get(event.pointerId);
    if (!stroke) return;
    endStroke(stroke);
    strokes.delete(event.pointerId);
    scheduleSave();
  });
}

function markDrawn() {
  drawn = true;
  hint.hidden = true;
}

// Clearing takes two taps so a stray touch never wipes a picture.

trash.addEventListener('click', () => {
  if (trash.classList.contains('armed')) {
    disarmTrash();
    clearPicture();
    return;
  }
  sfx.boing();
  speak('Tap again to clean up!');
  trash.classList.add('armed');
  armTimer = setTimeout(disarmTrash, 3500);
});

function disarmTrash() {
  clearTimeout(armTimer);
  trash.classList.remove('armed');
}

async function clearPicture() {
  sfx.whoosh();
  if (!reducedMotion.matches) {
    const wipe = [
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: 'translate(-6%, -4%) rotate(-4deg) scale(0.92)' },
    ];
    await Promise.all([art, fx].map((canvas) => canvas.animate(wipe, { duration: 380, easing: 'ease-in' }).finished));
  }
  strokes.clear();
  popping.length = 0;
  drawn = false;
  buffer.width = 0;
  buffer.height = 0;
  fitCanvas();
  hint.hidden = false;
  save();
}

// Saving: the picture is kept in localStorage so it survives a reload.

function scheduleSave() {
  if (!saveTimer) saveTimer = setTimeout(save, SAVE_EVERY_MS);
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  try {
    if (drawn) {
      localStorage.setItem(STORE_KEY, JSON.stringify({ width: buffer.width, height: buffer.height, image: snapshot() }));
    } else {
      localStorage.removeItem(STORE_KEY);
    }
  } catch {
    // Storage full or unavailable: the picture just will not survive a reload.
  }
}

// Stores at most 2x resolution to stay well inside the storage quota.
function snapshot() {
  const scale = Math.min(buffer.scale, 2);
  if (scale === buffer.scale) return art.toDataURL('image/png');
  const small = document.createElement('canvas');
  small.width = Math.round(buffer.width * scale);
  small.height = Math.round(buffer.height * scale);
  small.getContext('2d').drawImage(art, 0, 0, small.width, small.height);
  return small.toDataURL('image/png');
}

function restore() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORE_KEY));
  } catch {
    return;
  }
  const valid = saved && typeof saved.image === 'string' && saved.image.startsWith('data:image/png') && saved.width > 0 && saved.height > 0;
  if (!valid) return;
  const image = new Image();
  image.onload = () => {
    growCanvas(Math.ceil(saved.width), Math.ceil(saved.height));
    // Underneath anything painted while the image was loading.
    artCtx.globalCompositeOperation = 'destination-over';
    artCtx.drawImage(image, 0, 0, saved.width, saved.height);
    artCtx.globalCompositeOperation = 'source-over';
    markDrawn();
  };
  image.src = saved.image;
}

const saveNow = () => saveTimer && save();
window.addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && saveNow());

// Toolbar

function toolButton(className, label, onTap) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `tool ${className}`;
  button.setAttribute('aria-label', label);
  button.addEventListener('click', () => {
    sfx.tap();
    disarmTrash();
    onTap();
    render();
  });
  return button;
}

function buildToolbar() {
  tools.querySelector('[data-palette="brush"]').append(...COLORS.map((color) => {
    const button = toolButton('swatch', color.name, () => {
      state.color = color;
      speak(color.name);
    });
    button.style.setProperty('--paint', swatchPaint(color));
    button.dataset.choice = color.name;
    return button;
  }));
  tools.querySelector('[data-palette="stamp"]').append(...STAMPS.map((stamp) => {
    const button = toolButton('stamp', stamp.name, () => {
      state.stamp = stamp;
      speak(stamp.name);
    });
    button.textContent = stamp.emoji;
    button.dataset.choice = stamp.name;
    return button;
  }));
  tools.querySelector('.sizes').append(...SIZES.map((size, i) => {
    const button = toolButton('size', size.name, () => {
      state.size = size;
      speak(size.name);
    });
    button.dataset.choice = size.name;
    button.style.setProperty('--step', i);
    button.innerHTML = '<span class="dot"></span><span class="mini-stamp"></span>';
    return button;
  }));
  for (const tab of tools.querySelectorAll('.tab')) {
    tab.addEventListener('click', () => {
      sfx.tap();
      disarmTrash();
      state.mode = tab.dataset.mode;
      speak(state.mode === 'stamp' ? 'Stamps!' : 'Paint brush!');
      render();
    });
  }
}

const swatchPaint = (color) => (color.paint === 'rainbow' ? RAINBOW_SWATCH : `linear-gradient(${color.paint}, ${color.paint})`);

function render() {
  tools.dataset.mode = state.mode;
  tools.style.setProperty('--paint', swatchPaint(state.color));
  for (const palette of tools.querySelectorAll('.palette')) palette.hidden = palette.dataset.palette !== state.mode;
  const chosen = new Set([state.color.name, state.stamp.name, state.size.name]);
  for (const button of tools.querySelectorAll('[data-choice]')) button.setAttribute('aria-pressed', String(chosen.has(button.dataset.choice)));
  for (const tab of tools.querySelectorAll('.tab')) tab.setAttribute('aria-pressed', String(tab.dataset.mode === state.mode));
  tools.querySelector('.stamp-icon').textContent = state.stamp.emoji;
  for (const mini of tools.querySelectorAll('.mini-stamp')) mini.textContent = state.stamp.emoji;
}

buildToolbar();
render();
new ResizeObserver(fitCanvas).observe(paper);
fitCanvas();
restore();

setupGame({ title: 'Finger Paint', emoji: '🎨', intro: "Let's paint!" });
