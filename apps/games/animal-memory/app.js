import { SOUNDS } from './sounds.js';

const ANIMALS = [
  { id: 'dog', name: 'Dog', emoji: '🐶' },
  { id: 'cat', name: 'Cat', emoji: '🐱' },
  { id: 'cow', name: 'Cow', emoji: '🐮' },
  { id: 'pig', name: 'Pig', emoji: '🐷' },
  { id: 'sheep', name: 'Sheep', emoji: '🐑' },
  { id: 'duck', name: 'Duck', emoji: '🦆' },
  { id: 'rooster', name: 'Rooster', emoji: '🐓' },
  { id: 'horse', name: 'Horse', emoji: '🐴' },
  { id: 'lion', name: 'Lion', emoji: '🦁' },
  { id: 'elephant', name: 'Elephant', emoji: '🐘' },
  { id: 'frog', name: 'Frog', emoji: '🐸' },
  { id: 'owl', name: 'Owl', emoji: '🦉' },
  { id: 'bee', name: 'Bee', emoji: '🐝' },
  { id: 'snake', name: 'Snake', emoji: '🐍' },
  { id: 'bird', name: 'Bird', emoji: '🐦' },
  { id: 'mouse', name: 'Mouse', emoji: '🐭' },
  { id: 'wolf', name: 'Wolf', emoji: '🐺' },
  { id: 'monkey', name: 'Monkey', emoji: '🐒' },
];
const LEVELS = { easy: 6, medium: 8, hard: 12, expert: 18 };
const LEVEL_NAMES = { easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' };
const MISMATCH_MS = 1100;
// Delay so a sound starts as the card finishes turning over.
const REVEAL_DELAY = 0.2;
const STORAGE_KEY = 'animal-memory';
const FARTS = ['fart-1', 'fart-2', 'fart-3'];
const ANIMAL_IDS = new Set(ANIMALS.map((animal) => animal.id));
// Brings the recordings to about the loudness of the synth sounds.
const RECORDING_GAIN = 1.25;
const SOUND_ON = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
const SOUND_OFF = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor"/><path d="m16 9 6 6M22 9l-6 6"/></svg>';

const $ = (id) => document.getElementById(id);
const els = {
  back: $('back'),
  sound: $('sound'),
  newGame: $('new-game'),
  levels: $('levels'),
  voices: $('voices'),
  moves: $('moves'),
  pairs: $('pairs'),
  time: $('time'),
  bestBox: $('best-box'),
  best: $('best'),
  board: $('board'),
  win: $('win'),
  winText: $('win-text'),
  winBest: $('win-best'),
  again: $('again'),
};

const saved = load();
const settings = {
  level: LEVELS[saved.level] ? saved.level : 'easy',
  muted: Boolean(saved.muted),
  voice: saved.voice === 'synth' ? 'synth' : 'real',
};
const best = saved.best ?? {};

let ctx = null;
let master = null;
let lastFart = '';
const downloads = {};
const decoding = {};
const recordings = {};
const game = { cards: [], open: [], moves: 0, found: 0, startedAt: 0, seconds: 0, timer: 0, mismatchTimer: 0 };

// Audio

function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = settings.muted ? 0 : 0.9;
    const limiter = ctx.createDynamicsCompressor();
    master.connect(limiter).connect(ctx.destination);
    preload();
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

// Fetching needs no AudioContext, so it can start before the first tap.
function download(name) {
  downloads[name] ??= fetch(`sounds/${name}.mp3`)
    .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(response.status))))
    .catch(() => null);
  return downloads[name];
}

function decode(name) {
  decoding[name] ??= download(name)
    .then((data) => (data ? ctx.decodeAudioData(data) : null))
    .then((buffer) => { recordings[name] = buffer; })
    .catch(() => {});
  return decoding[name];
}

function preload() {
  if (settings.voice !== 'real') return;
  [...ANIMAL_IDS, ...FARTS].forEach((name) => (ctx ? decode(name) : download(name)));
}

// Plays a recording in real mode when it has loaded, otherwise the synth version. Returns the length in seconds.
function play(name, delay = 0) {
  const ac = audio();
  const when = ac.currentTime + delay;
  if (settings.voice === 'real' && (name === 'fart' || ANIMAL_IDS.has(name))) {
    const file = name === 'fart' ? (lastFart = pick(FARTS.filter((f) => f !== lastFart))) : name;
    if (recordings[file]) return playBuffer(recordings[file], when);
  }
  return SOUNDS[name](ac, master, when);
}

function playBuffer(buffer, when) {
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  source.buffer = buffer;
  gain.gain.value = RECORDING_GAIN;
  source.connect(gain).connect(master);
  source.start(when);
  return buffer.duration;
}

// Game

function newGame() {
  clearTimeout(game.mismatchTimer);
  clearInterval(game.timer);
  const animals = shuffle([...ANIMALS]).slice(0, LEVELS[settings.level]);
  Object.assign(game, {
    cards: shuffle([...animals, ...animals].map((animal) => ({ animal, matched: false }))),
    open: [],
    moves: 0,
    found: 0,
    startedAt: 0,
    seconds: 0,
  });
  els.board.classList.remove('celebrate');
  els.board.innerHTML = game.cards.map((card, i) => `
    <button class="card" type="button" data-i="${i}" style="--i:${i}" aria-label="Card ${i + 1}, face down">
      <span class="inner" aria-hidden="true">
        <span class="face cover"></span>
        <span class="face picture"><span class="emoji">${card.animal.emoji}</span><span class="label">${card.animal.name}</span></span>
      </span>
    </button>`).join('');
  layout();
  renderControls();
  renderStats();
}

function onCardClick(index) {
  const card = game.cards[index];
  if (card.matched) {
    play(card.animal.id);
    hop(index);
    return;
  }
  if (game.open.includes(index)) return;
  // A wrong pair is still showing: turn it back now instead of waiting.
  if (game.open.length === 2) hideOpen();
  if (!game.startedAt) startTimer();

  game.open.push(index);
  turn(index, true);
  play('flip');
  if (game.open.length < 2) return;

  game.moves += 1;
  const [a, b] = game.open.map((i) => game.cards[i]);
  if (a.animal === b.animal) {
    a.matched = b.matched = true;
    game.found += 1;
    game.open.forEach((i) => {
      cardEl(i).classList.add('matched');
      hop(i);
    });
    game.open = [];
    const length = play(a.animal.id, REVEAL_DELAY);
    if (game.found === game.cards.length / 2) finish(length);
  } else {
    play('fart', REVEAL_DELAY);
    game.open.forEach((i) => restartAnimation(cardEl(i), 'wrong'));
    game.mismatchTimer = setTimeout(hideOpen, MISMATCH_MS);
  }
  renderStats();
}

function hideOpen() {
  clearTimeout(game.mismatchTimer);
  game.open.forEach((i) => turn(i, false));
  game.open = [];
}

function finish(soundLength) {
  clearInterval(game.timer);
  game.seconds = Math.round((performance.now() - game.startedAt) / 1000);
  const previous = best[settings.level];
  const isBest = !previous || game.moves < previous.moves || (game.moves === previous.moves && game.seconds < previous.seconds);
  if (isBest) {
    best[settings.level] = { moves: game.moves, seconds: game.seconds };
    persist();
  }
  renderStats();

  setTimeout(() => {
    play('fanfare');
    els.board.classList.add('celebrate');
    const pairs = game.cards.length / 2;
    els.winText.textContent = `${pairs} pairs in ${game.moves} moves and ${clock(game.seconds)}.`;
    els.winBest.textContent = isBest
      ? `That's your best on ${LEVEL_NAMES[settings.level]}!`
      : `Your best on ${LEVEL_NAMES[settings.level]}: ${formatBest(previous)}.`;
    els.win.showModal();
  }, (REVEAL_DELAY + soundLength) * 1000 + 200);
}

function startTimer() {
  game.startedAt = performance.now();
  game.timer = setInterval(() => {
    game.seconds = Math.floor((performance.now() - game.startedAt) / 1000);
    els.time.textContent = clock(game.seconds);
  }, 500);
}

// Rendering

const cardEl = (i) => els.board.children[i];

function turn(index, up) {
  const el = cardEl(index);
  el.classList.toggle('up', up);
  el.setAttribute('aria-label', up ? game.cards[index].animal.name : `Card ${index + 1}, face down`);
}

function hop(index) {
  restartAnimation(cardEl(index), 'hop');
}

function restartAnimation(el, className) {
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
}

function renderStats() {
  els.moves.textContent = game.moves;
  els.pairs.textContent = `${game.found}/${game.cards.length / 2}`;
  els.time.textContent = clock(game.seconds);
  const record = best[settings.level];
  els.bestBox.hidden = !record;
  if (record) els.best.textContent = `${record.moves} moves`;
}

function renderControls() {
  els.levels.querySelectorAll('button').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.level === settings.level));
  });
  els.voices.querySelectorAll('button').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.voice === settings.voice));
  });
  els.sound.innerHTML = settings.muted ? SOUND_OFF : SOUND_ON;
  els.sound.setAttribute('aria-pressed', String(!settings.muted));
}

// Picks the column count that gives the biggest cards that still fit on screen.
function layout() {
  const n = game.cards.length;
  const gap = n > 24 ? 6 : 10;
  const width = els.board.clientWidth;
  const top = els.board.getBoundingClientRect().top + window.scrollY;
  const height = Math.max(240, window.innerHeight - top - 16);
  let fit = { size: 0, cols: 4 };
  for (let cols = 2; cols <= n; cols++) {
    if (n % cols) continue;
    const rows = n / cols;
    const size = Math.min((width - (cols - 1) * gap) / cols, (height - (rows - 1) * gap) / rows);
    if (size > fit.size) fit = { size, cols };
  }
  const size = Math.floor(Math.max(48, Math.min(170, fit.size)));
  els.board.style.setProperty('--cols', fit.cols);
  els.board.style.setProperty('--size', `${size}px`);
  els.board.style.setProperty('--gap', `${gap}px`);
  els.board.classList.toggle('compact', size < 76);
}

// Helpers

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function clock(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function formatBest(record) {
  return `${record.moves} moves in ${clock(record.seconds)}`;
}

function load() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {};
  } catch {
    return {};
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...settings, best }));
  } catch {
    // Storage unavailable; settings and best scores just won't persist.
  }
}

// Setup

if (window.top !== window.self) els.back.hidden = true;

els.board.addEventListener('click', (e) => {
  const card = e.target.closest('.card');
  if (card) onCardClick(Number(card.dataset.i));
});
els.newGame.addEventListener('click', newGame);
els.levels.addEventListener('click', (e) => {
  const button = e.target.closest('[data-level]');
  if (!button) return;
  settings.level = button.dataset.level;
  persist();
  newGame();
});
els.voices.addEventListener('click', (e) => {
  const button = e.target.closest('[data-voice]');
  if (!button || button.dataset.voice === settings.voice) return;
  settings.voice = button.dataset.voice;
  persist();
  renderControls();
  // Let the parent hear the difference right away.
  const found = game.cards.filter((card) => card.matched).map((card) => card.animal.id);
  const name = pick(found.length ? found : [...ANIMAL_IDS]);
  audio();
  preload();
  if (settings.voice === 'real') decode(name).then(() => play(name));
  else play(name);
});
els.sound.addEventListener('click', () => {
  settings.muted = !settings.muted;
  if (master) master.gain.value = settings.muted ? 0 : 0.9;
  persist();
  renderControls();
});
els.again.addEventListener('click', () => {
  els.win.close();
  newGame();
});
window.addEventListener('resize', layout);

newGame();
preload();
