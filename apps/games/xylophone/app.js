import { setupGame, audio, output, celebrate, speak, NOTES } from '../shared/kit.js';

const BARS = [
  { note: 'C', freq: NOTES.C5, color: '#ff4b4b' },
  { note: 'D', freq: NOTES.D5, color: '#ff9124' },
  { note: 'E', freq: NOTES.E5, color: '#ffd426' },
  { note: 'F', freq: NOTES.F5, color: '#4cc94f' },
  { note: 'G', freq: NOTES.G5, color: '#1fc4c1' },
  { note: 'A', freq: NOTES.A5, color: '#2f86ff' },
  { note: 'B', freq: NOTES.B5, color: '#6c5cff' },
  { note: 'c', freq: NOTES.C6, color: '#c252f0' },
];

// Bar names as on the xylophone: C D E F G A B, and lowercase c is the high C. Bars separate phrases.
const SONGS = [
  {
    emoji: '⭐',
    name: 'Twinkle Twinkle Little Star',
    notes: 'C C G G A A G | F F E E D D C | G G F F E E D | G G F F E E D | C C G G A A G | F F E E D D C',
  },
  {
    emoji: '🐑',
    name: 'Mary Had a Little Lamb',
    notes: 'E D C D E E E | D D D | E G G | E D C D E E E | E D D E D C',
  },
  {
    emoji: '🚣',
    name: 'Row Row Row Your Boat',
    notes: 'C C C D E | E D E F G | c c c G G G E E E C C C | G F E D C',
  },
  {
    // In F major so the whole tune fits the bars without any black notes.
    emoji: '🐮',
    name: 'Old MacDonald',
    notes: 'F F F C D D C | A A G G F | C F F F C D D C | A A G G F | C C F F F | C C F F F | F F F F F F | F F F F F F | F F F C D D C | A A G G F',
  },
].map((song) => ({ ...song, steps: parseNotes(song.notes) }));

const KEYBOARD = ['12345678', 'asdfghjk'];
const LONGEST = 0.95;
const SHORTEST = 0.58;
const NAIL_AT = 0.22;
// Half the rail thickness, in percent of the frame.
const RAIL_HALF = 2.5;
// How long a song button must be held to switch songs.
const HOLD_MS = 700;
// A short tap this long after the last bar was played counts as deliberate and gets a spoken hint.
const QUIET_MS = 2000;
const HINT_EVERY_MS = 10000;

// Mallet tone: [frequency ratio, volume, decay seconds]. A sine body plus a woody and a metallic overtone.
const PARTIALS = [
  [1, 0.42, 1.15],
  [4, 0.08, 0.38],
  [2.76, 0.04, 0.22],
];

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const xylo = document.querySelector('.xylo');
const frame = xylo.querySelector('.frame');
const keysLayer = xylo.querySelector('.keys');
const rails = [...xylo.querySelectorAll('.rail')];
const gradient = xylo.querySelector('#wood');
const songsNav = document.querySelector('.songs');

const lengthOf = (i) => LONGEST - (i * (LONGEST - SHORTEST)) / (BARS.length - 1);
const pressed = new Map();
let keys = [];
let songButtons = [];
let song = null;
let step = 0;
let roundTimer = 0;
let knockBuffer = null;
let lastPlayed = -Infinity;
let lastHint = -Infinity;

function parseNotes(text) {
  const order = BARS.map((bar) => bar.note);
  return text.split(/[\s|]+/).filter(Boolean).map((name) => {
    const index = order.indexOf(name);
    if (index < 0) throw new Error(`Unknown note ${name}`);
    return index;
  });
}

// Sound

function mallet(freq) {
  const ac = audio();
  const t = ac.currentTime + 0.005;
  for (const [ratio, volume, decay] of PARTIALS) ring(ac, freq * ratio, volume, decay, t);
  knock(ac, freq, t);
}

function ring(ac, freq, volume, decay, t) {
  const osc = new OscillatorNode(ac, { type: 'sine', frequency: freq });
  const gain = new GainNode(ac, { gain: 0 });
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  osc.connect(gain).connect(output());
  osc.start(t);
  osc.stop(t + decay + 0.05);
}

// The soft "tock" of the mallet hitting the wood.
function knock(ac, freq, t) {
  if (!knockBuffer) {
    knockBuffer = new AudioBuffer({ length: Math.round(ac.sampleRate * 0.05), sampleRate: ac.sampleRate });
    const data = knockBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const source = new AudioBufferSourceNode(ac, { buffer: knockBuffer });
  const filter = new BiquadFilterNode(ac, { type: 'bandpass', frequency: Math.min(freq * 3, 5000), Q: 3 });
  const gain = new GainNode(ac, { gain: 0.3 });
  gain.gain.setValueAtTime(0.3, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
  source.connect(filter).connect(gain).connect(output());
  source.start(t);
  source.stop(t + 0.05);
}

// Building the xylophone

function buildKeys() {
  keys = BARS.map((bar, i) => {
    const key = document.createElement('div');
    key.className = 'key';
    key.dataset.index = i;
    key.setAttribute('role', 'button');
    key.setAttribute('aria-label', bar.note.toUpperCase());
    key.style.setProperty('--c', bar.color);
    key.style.setProperty('--len', lengthOf(i));
    key.innerHTML = '<div class="bar"><i class="nail"></i><i class="nail"></i></div>';
    return key;
  });
  keysLayer.append(...keys);
}

function buildSongButtons() {
  const icon = `<span class="mini" aria-hidden="true">${'<i></i>'.repeat(6)}</span>`;
  const free = songButton('free', 'Free play', icon, () => chooseSong(null));
  const songs = SONGS.map((item) => songButton('', item.name, item.emoji, () => chooseSong(item)));
  songButtons = [free, ...songs];
  songsNav.append(...songButtons);
}

function songButton(className, label, content, onTap) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `song ${className}`.trim();
  button.setAttribute('aria-label', label);
  button.innerHTML = `<span class="song-face">${content}</span>
    <svg class="hold" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" pathLength="1"/></svg>`;
  holdToChoose(button, onTap);
  return button;
}

// Songs only change after a press and hold, so quick taps near the bars never switch the song by accident.
function holdToChoose(button, onChoose) {
  let timer = 0;
  const cancel = () => {
    clearTimeout(timer);
    timer = 0;
    button.classList.remove('holding');
  };
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (event.button > 0 || button.getAttribute('aria-pressed') === 'true') return;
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
    hintHold(button);
  });
  button.addEventListener('pointerleave', cancel);
  button.addEventListener('pointercancel', cancel);
  button.addEventListener('contextmenu', (event) => event.preventDefault());
  // Enter and Space still choose right away.
  button.addEventListener('click', (event) => {
    if (event.detail === 0 && button.getAttribute('aria-pressed') !== 'true') onChoose();
  });
}

function hintHold(button) {
  button.classList.remove('nudge');
  void button.offsetWidth;
  button.classList.add('nudge');
  const now = performance.now();
  if (now - lastPlayed > QUIET_MS && now - lastHint > HINT_EVERY_MS) {
    lastHint = now;
    speak('Hold the button to pick a song!');
  }
}

// Lays the bars out standing up in wide spaces and lying down in tall ones, whichever gives bigger bars.
function layout() {
  const { width, height } = xylo.getBoundingClientRect();
  const standing = width >= height;
  xylo.dataset.layout = standing ? 'columns' : 'rows';
  const frameWidth = standing ? Math.min(width, height * 2.2) : width;
  const frameHeight = standing ? height : Math.min(height, width * 2);
  frame.style.width = `${frameWidth}px`;
  frame.style.height = `${frameHeight}px`;
  drawRails(standing);
}

// Two wooden rails run under the nails, closing in as the bars get shorter.
function drawRails(standing) {
  const slot = 100 / BARS.length;
  const lengthAt = (along) => {
    const share = (along - slot / 2) / (100 - slot);
    return lengthOf(0) + share * (lengthOf(BARS.length - 1) - lengthOf(0));
  };
  rails.forEach((rail, i) => {
    const side = i === 0 ? -1 : 1;
    const nailLine = (along) => 50 + side * (50 - NAIL_AT * 100) * lengthAt(along);
    const points = [[1, nailLine(1) - RAIL_HALF], [99, nailLine(99) - RAIL_HALF], [99, nailLine(99) + RAIL_HALF], [1, nailLine(1) + RAIL_HALF]];
    rail.setAttribute('points', points.map(([along, across]) => (standing ? `${along},${across}` : `${across},${along}`)).join(' '));
  });
  gradient.setAttribute('x2', standing ? '0' : '1');
  gradient.setAttribute('y2', standing ? '1' : '0');
}

// Playing: every finger plays the bar it lands on, then each bar it slides onto.

function keyAt(x, y) {
  const key = document.elementFromPoint(x, y)?.closest('.key');
  return key && keysLayer.contains(key) ? key : null;
}

keysLayer.addEventListener('pointerdown', (event) => {
  if (event.button > 0) return;
  event.preventDefault();
  keysLayer.setPointerCapture(event.pointerId);
  const key = keyAt(event.clientX, event.clientY);
  pressed.set(event.pointerId, key);
  if (key) hit(Number(key.dataset.index), event);
});

keysLayer.addEventListener('pointermove', (event) => {
  if (!pressed.has(event.pointerId)) return;
  const key = keyAt(event.clientX, event.clientY);
  if (key === pressed.get(event.pointerId)) return;
  pressed.set(event.pointerId, key);
  if (key) hit(Number(key.dataset.index), event);
});

for (const type of ['pointerup', 'pointercancel']) {
  keysLayer.addEventListener(type, (event) => pressed.delete(event.pointerId));
}

window.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('.kit-start')) return;
  const key = event.key.toLowerCase();
  const index = KEYBOARD.map((row) => row.indexOf(key)).find((i) => i >= 0);
  if (index !== undefined) hit(index);
});

function hit(index, point) {
  lastPlayed = performance.now();
  mallet(BARS[index].freq);
  bounce(keys[index], point);
  if (song) followSong(index);
}

function bounce(key, point) {
  const bar = key.querySelector('.bar');
  const squash = reducedMotion.matches ? 'none' : 'scale(0.94)';
  const spring = reducedMotion.matches ? 'none' : 'scale(1.04)';
  bar.animate([
    { transform: 'none', filter: 'brightness(1)' },
    { transform: squash, filter: 'brightness(1.4)', offset: 0.15 },
    { transform: spring, filter: 'brightness(1.15)', offset: 0.5 },
    { transform: 'none', filter: 'brightness(1)' },
  ], { duration: 450, easing: 'ease-out' });
  if (!reducedMotion.matches) floatNote(key, point);
}

function floatNote(key, point) {
  const box = frame.getBoundingClientRect();
  const keyBox = key.getBoundingClientRect();
  const x = point ? point.clientX : keyBox.left + keyBox.width / 2;
  const y = point ? point.clientY : keyBox.top + keyBox.height / 2;
  const note = document.createElement('span');
  note.className = 'float-note';
  note.textContent = Math.random() < 0.5 ? '♪' : '♫';
  note.style.left = `${x - box.left}px`;
  note.style.top = `${y - box.top}px`;
  note.style.setProperty('--c', key.style.getPropertyValue('--c'));
  note.style.setProperty('--drift', `${(Math.random() - 0.5) * 60}px`);
  note.addEventListener('animationend', () => note.remove());
  frame.append(note);
}

// Song mode: the next bar to play sparkles; any other bar still plays, there is no wrong note.

function chooseSong(item) {
  setSong(item);
  speak(item ? `${item.name}! Tap the sparkly bar.` : 'Play anything you like!');
}

function setSong(item) {
  clearTimeout(roundTimer);
  song = item;
  songButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === SONGS.indexOf(item) + 1)));
  if (item) startSong();
  else showNext(null);
}

function startSong() {
  step = 0;
  showProgress();
  showNext(song.steps[0]);
}

function followSong(index) {
  if (step >= song.steps.length || song.steps[step] !== index) return;
  step += 1;
  showProgress();
  if (step < song.steps.length) {
    showNext(song.steps[step]);
    return;
  }
  showNext(null);
  const finished = song;
  roundTimer = setTimeout(() => {
    celebrate();
    speak('Hooray! You played the whole song!');
    roundTimer = setTimeout(() => song === finished && startSong(), 4500);
  }, 500);
}

function showNext(index) {
  keys.forEach((key, i) => key.classList.toggle('next', i === index));
}

function showProgress() {
  const button = songButtons[SONGS.indexOf(song) + 1];
  button?.style.setProperty('--progress', step / song.steps.length);
}

// Restart: the current song from the top, or a quick run up the bars in free play.
function restart() {
  if (song) {
    clearTimeout(roundTimer);
    startSong();
    return;
  }
  BARS.forEach((bar, i) => setTimeout(() => {
    mallet(bar.freq);
    bounce(keys[i]);
  }, 300 + i * 90));
}

buildKeys();
buildSongButtons();
songsNav.style.setProperty('--hold', `${HOLD_MS}ms`);
setSong(null);
new ResizeObserver(layout).observe(xylo);
layout();

setupGame({ title: 'Rainbow Xylophone', emoji: '🎵', intro: "Let's make music!", onRestart: restart });
