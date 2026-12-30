// Shared helpers for the kids' games: page shell, sounds, speech, confetti and drag and drop.

import './no-zoom.js';

const MUTE_KEY = 'games:muted';
const VOLUME = 0.8;

let ctx = null;
let master = null;
let noiseBuffer = null;
let voice = null;
let muted = readMuted();

// Audio

export function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : VOLUME;
    const limiter = ctx.createDynamicsCompressor();
    master.connect(limiter).connect(ctx.destination);
  }
  // iOS Safari: play through the speaker even with the silent switch on.
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
  } catch {
    // Not supported.
  }
  if (ctx.state !== 'running') ctx.resume();
  return ctx;
}

// Node that every game sound should connect to, so the mute button covers it.
export function output() {
  audio();
  return master;
}

export function isMuted() {
  return muted;
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : VOLUME;
  if (muted && 'speechSynthesis' in window) speechSynthesis.cancel();
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // Storage unavailable.
  }
}

function readMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export const NOTES = {
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880, B5: 987.77, C6: 1046.5,
};

// A plucked note. slide glides the pitch to another frequency over the note.
export function tone(freq, { delay = 0, duration = 0.3, wave = 'triangle', volume = 0.5, slide } = {}) {
  const ac = audio();
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  osc.type = wave;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t + duration);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + duration + 0.05);
}

function noise({ delay = 0, duration = 0.2, from = 1000, to = from, q = 1, volume = 0.5 } = {}) {
  const ac = audio();
  if (!noiseBuffer) {
    noiseBuffer = new AudioBuffer({ length: ac.sampleRate, sampleRate: ac.sampleRate });
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t = ac.currentTime + delay;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + duration);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  src.connect(filter).connect(gain).connect(master);
  src.start(t);
  src.stop(t + duration + 0.05);
}

export const sfx = {
  tap: () => tone(660, { duration: 0.08, volume: 0.25 }),
  pop() {
    noise({ duration: 0.12, from: 2500, to: 600, q: 0.8, volume: 0.9 });
    tone(700, { duration: 0.1, slide: 180, wave: 'sine', volume: 0.4 });
  },
  // Correct answer.
  ding() {
    tone(NOTES.E5, { duration: 0.35, volume: 0.45 });
    tone(NOTES.B5, { delay: 0.09, duration: 0.5, volume: 0.35 });
  },
  // Gentle "not that one", never a harsh buzzer.
  oops: () => tone(330, { duration: 0.3, slide: 220, wave: 'sine', volume: 0.35 }),
  boing: () => tone(180, { duration: 0.35, slide: 520, wave: 'sine', volume: 0.45 }),
  whoosh: () => noise({ duration: 0.35, from: 400, to: 3000, q: 1.5, volume: 0.5 }),
  fanfare() {
    [NOTES.C5, NOTES.E5, NOTES.G5].forEach((f, i) => tone(f, { delay: i * 0.12, duration: 0.18, volume: 0.45 }));
    tone(NOTES.C6, { delay: 0.36, duration: 0.7, volume: 0.45 });
    tone(NOTES.G5, { delay: 0.36, duration: 0.7, volume: 0.25 });
  },
};

// Speech

// Says text out loud in a friendly voice. Resolves when done, or at once if speech is off or unsupported.
export function speak(text, { rate = 0.9, pitch = 1.1 } = {}) {
  if (muted || !('speechSynthesis' in window)) return Promise.resolve();
  speechSynthesis.cancel();
  voice ??= pickVoice();
  const utterance = new SpeechSynthesisUtterance(text);
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang ?? 'en-US';
  utterance.rate = rate;
  utterance.pitch = pitch;
  return new Promise((resolve) => {
    utterance.onend = utterance.onerror = () => resolve();
    speechSynthesis.speak(utterance);
    setTimeout(resolve, 1500 + text.length * 120);
  });
}

function pickVoice() {
  const voices = speechSynthesis.getVoices().filter((v) => /^en[-_]/i.test(v.lang));
  return voices.find((v) => /samantha|aria|jenny|zira|google us english|female/i.test(v.name)) ?? voices[0] ?? null;
}

if ('speechSynthesis' in window) {
  speechSynthesis.addEventListener?.('voiceschanged', () => {
    voice = pickVoice();
  });
}

// Celebration

const CONFETTI_COLORS = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ff924c'];

export function celebrate({ sound = true } = {}) {
  if (sound) sfx.fanfare();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const layer = document.createElement('div');
  layer.className = 'kit-confetti';
  layer.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 90; i++) {
    const piece = document.createElement('i');
    piece.style.setProperty('--x', `${Math.random() * 100}vw`);
    piece.style.setProperty('--drift', `${(Math.random() - 0.5) * 30}vw`);
    piece.style.setProperty('--delay', `${Math.random() * 0.6}s`);
    piece.style.setProperty('--spin', `${(Math.random() - 0.5) * 1440}deg`);
    piece.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    layer.append(piece);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 3200);
}

// Page shell

const ICONS = {
  back: '<path d="M15 5 8 12l7 7"/>',
  soundOn: '<path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  soundOff: '<path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor"/><path d="m16 9 6 6M22 9l-6 6"/>',
  restart: '<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v5h5"/>',
  play: '<path d="M8 5v14l11-7z" fill="currentColor"/>',
};
const icon = (name, size = 28) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

// Adds the header and a start screen with a big Play button; browsers only allow sound after a tap.
// onStart runs after Play is tapped, onRestart when the restart button is tapped (omit it to hide the button).
export function setupGame({ title, emoji, intro, onStart, onRestart }) {
  const header = document.createElement('header');
  header.className = 'kit-top';
  header.innerHTML = `
    <a class="kit-round" href="../" aria-label="All games">${icon('back')}</a>
    <h1>${title}</h1>
    <div class="kit-actions">
      ${onRestart ? `<button class="kit-round" type="button" data-kit="restart" aria-label="Start over">${icon('restart')}</button>` : ''}
      <button class="kit-round" type="button" data-kit="sound" aria-label="Sound"></button>
    </div>`;
  document.body.prepend(header);
  if (window.top !== window.self) header.querySelector('a').hidden = true;

  const soundButton = header.querySelector('[data-kit="sound"]');
  const renderSound = () => {
    soundButton.innerHTML = icon(muted ? 'soundOff' : 'soundOn');
    soundButton.setAttribute('aria-pressed', String(!muted));
  };
  renderSound();
  soundButton.addEventListener('click', () => {
    setMuted(!muted);
    renderSound();
    if (!muted) sfx.tap();
  });
  header.querySelector('[data-kit="restart"]')?.addEventListener('click', () => {
    sfx.whoosh();
    onRestart();
  });

  const start = document.createElement('div');
  start.className = 'kit-start';
  start.innerHTML = `
    <div class="kit-start-card">
      <div class="kit-start-emoji" aria-hidden="true">${emoji}</div>
      <h2>${title}</h2>
      <button class="kit-play" type="button" aria-label="Play">${icon('play', 56)}</button>
    </div>`;
  document.body.append(start);
  start.querySelector('button').addEventListener('click', () => {
    audio();
    sfx.pop();
    start.remove();
    if (intro) speak(intro);
    onStart?.();
  });
  start.querySelector('button').focus();
}

// Drag and drop

// Makes el draggable with mouse or touch. targets() returns the elements it can be dropped on.
// onDrop(target, el) returns true to accept the drop; el is then left where the game puts it,
// otherwise it slides back. The target under the finger gets the class kit-over while dragging.
export function draggable(el, { targets, onDrop, onPickUp }) {
  el.classList.add('kit-draggable');
  el.addEventListener('pointerdown', (down) => {
    if (el.dataset.locked || down.button > 0) return;
    down.preventDefault();
    audio();
    el.setPointerCapture(down.pointerId);
    el.classList.add('kit-dragging');
    el.style.transition = 'none';
    onPickUp?.(el);
    let over = null;

    const move = (e) => {
      el.style.transform = `translate(${e.clientX - down.clientX}px, ${e.clientY - down.clientY}px) scale(1.12)`;
      const target = targetAt(targets(), e.clientX, e.clientY);
      if (target !== over) {
        over?.classList.remove('kit-over');
        target?.classList.add('kit-over');
        over = target;
      }
    };
    const end = (e) => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      over?.classList.remove('kit-over');
      el.classList.remove('kit-dragging');
      const target = e.type === 'pointerup' ? targetAt(targets(), e.clientX, e.clientY) : null;
      if (target && onDrop(target, el)) {
        el.style.transform = '';
        el.style.transition = '';
        return;
      }
      el.style.transition = 'transform 0.3s ease';
      el.style.transform = '';
      setTimeout(() => (el.style.transition = ''), 320);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  });
}

// Generous hit area: small fingers rarely land exactly on target.
function targetAt(list, x, y, slack = 24) {
  let best = null;
  let bestDistance = Infinity;
  for (const target of list) {
    const r = target.getBoundingClientRect();
    if (x < r.left - slack || x > r.right + slack || y < r.top - slack || y > r.bottom + slack) continue;
    const distance = Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2);
    if (distance < bestDistance) {
      best = target;
      bestDistance = distance;
    }
  }
  return best;
}

// Helpers

export function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const random = (min, max) => min + Math.random() * (max - min);
export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
