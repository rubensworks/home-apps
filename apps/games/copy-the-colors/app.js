import { setupGame, sfx, tone, NOTES, speak, celebrate, pick, wait } from '../shared/kit.js';

const PADS = [
  { color: 'red', name: 'Red', note: NOTES.C5 },
  { color: 'blue', name: 'Blue', note: NOTES.E5 },
  { color: 'yellow', name: 'Yellow', note: NOTES.G5 },
  { color: 'green', name: 'Green', note: NOTES.C6 },
];
const MODES = {
  watch: { icon: '👀', text: 'Watch' },
  play: { icon: '✋', text: 'Your turn' },
  yay: { icon: '⭐', text: 'Yes!' },
  again: { icon: '🙂', text: 'Again' },
};
const STEP_ON = 650;
const STEP_GAP = 320;
const TAP_ON = 380;
const MILESTONES = [3, 5, 7];
const PRAISE = ['Yes!', 'Great!', 'You did it!', 'Super!', 'Well done!'];
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
const BEST_KEY = 'games:copy-the-colors:best';
const FACE = `
  <svg class="face" viewBox="0 0 100 100" aria-hidden="true">
    <g class="eyes-open">
      <circle cx="34" cy="42" r="8"/><circle cx="66" cy="42" r="8"/>
      <circle class="shine" cx="37" cy="39" r="2.8"/><circle class="shine" cx="69" cy="39" r="2.8"/>
    </g>
    <path class="eyes-happy" d="M26 45q8-11 16 0M58 45q8-11 16 0"/>
    <ellipse class="cheek" cx="21" cy="58" rx="7" ry="4.5"/><ellipse class="cheek" cx="79" cy="58" rx="7" ry="4.5"/>
    <path class="smile" d="M38 60q12 13 24 0"/>
    <ellipse class="sing" cx="50" cy="65" rx="8" ry="10"/>
  </svg>`;

const stage = document.querySelector('.kit-stage');
const board = document.querySelector('.board');
const hub = document.querySelector('.hub');
const statusIcon = document.querySelector('.status-icon');
const statusText = document.querySelector('.status-text');
const bestChip = document.querySelector('.best');
const bestValue = document.querySelector('.best-value');
const progress = document.querySelector('.progress');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// recordToBeat is the best score when this game began; passing it is celebrated once per game.
const state = { seq: [], input: 0, mode: 'watch', round: 0, best: readBest(), recordToBeat: 0 };
const lightTimers = [];

const pads = PADS.map((pad, i) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `pad ${pad.color}`;
  button.setAttribute('aria-label', pad.name);
  button.innerHTML = FACE;
  button.addEventListener('pointerdown', (e) => e.button === 0 && press(i));
  // Keyboard activation (Enter or Space) arrives as a click without a pointer.
  button.addEventListener('click', (e) => e.detail === 0 && press(i));
  board.insertBefore(button, hub);
  return button;
});

function readBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  state.best = value;
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage unavailable.
  }
  renderBest();
}

function renderBest() {
  bestValue.textContent = state.best;
  bestChip.hidden = state.best === 0;
}

function setMode(mode) {
  state.mode = mode;
  stage.dataset.mode = mode;
  statusIcon.textContent = MODES[mode].icon;
  hub.textContent = MODES[mode].icon;
  statusText.textContent = MODES[mode].text;
}

function sing(i, ms) {
  const { note } = PADS[i];
  tone(note, { duration: ms / 1000 + 0.2, volume: 0.45 });
  tone(note * 2, { duration: ms / 1000, wave: 'sine', volume: 0.08 });
  pads[i].classList.add('lit');
  clearTimeout(lightTimers[i]);
  lightTimers[i] = setTimeout(() => pads[i].classList.remove('lit'), ms);
  return wait(ms);
}

function renderProgress() {
  progress.replaceChildren(
    ...state.seq.map((_, i) => {
      const star = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      star.innerHTML = '<use href="#star"/>';
      if (i === state.seq.length - 1) star.classList.add('new');
      return star;
    }),
  );
}

function fillStars(count) {
  [...progress.children].forEach((star, i) => star.classList.toggle('on', i < count));
}

// Each new step is a different pad from the one before, so repeats are never hard to see.
function addStep() {
  const last = state.seq.at(-1);
  state.seq.push(pick(PADS.map((_, i) => i).filter((i) => i !== last)));
  renderProgress();
}

async function playSequence({ cue = true } = {}) {
  const round = state.round;
  setMode('watch');
  state.input = 0;
  fillStars(0);
  await (cue ? Promise.all([speak('Watch!'), wait(700)]) : wait(400));
  for (const [step, i] of state.seq.entries()) {
    if (round !== state.round) return;
    const star = progress.children[step];
    star.classList.add('now');
    await sing(i, STEP_ON);
    star.classList.remove('now');
    await wait(STEP_GAP);
  }
  if (round !== state.round) return;
  setMode('play');
  speak('Your turn!');
}

function press(i) {
  if (state.mode !== 'play') return;
  if (i !== state.seq[state.input]) {
    mistake(i);
    return;
  }
  sing(i, TAP_ON);
  state.input += 1;
  fillStars(state.input);
  if (state.input === state.seq.length) success();
}

async function success() {
  const round = state.round;
  const length = state.seq.length;
  setMode('yay');
  await wait(TAP_ON + 100);
  if (round !== state.round) return;
  sfx.ding();
  if (length > state.best) saveBest(length);
  const milestone = MILESTONES.includes(length);
  const newRecord = state.recordToBeat > 0 && length === state.recordToBeat + 1;
  if (milestone || newRecord) {
    if (newRecord && !calm.matches) bestChip.animate([{ transform: 'scale(1.5) rotate(-8deg)' }, { transform: 'none' }], { duration: 600, easing: 'ease-out' });
    await wait(250);
    celebrate();
    const words = newRecord ? 'A new record! Hooray!' : `Hooray! ${WORDS[length]} colors!`;
    await Promise.all([speak(words), wait(2600)]);
  } else {
    await Promise.all([speak(pick(PRAISE)), wait(1000)]);
  }
  if (round !== state.round) return;
  addStep();
  playSequence();
}

async function mistake(i) {
  const round = state.round;
  setMode('again');
  sfx.oops();
  if (!calm.matches) {
    pads[i].animate(
      [{ transform: 'none' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(5deg)' }, { transform: 'rotate(-3deg)' }, { transform: 'none' }],
      { duration: 450, easing: 'ease-in-out' },
    );
  }
  await Promise.all([speak("Let's try again!"), wait(1300)]);
  if (round !== state.round) return;
  playSequence();
}

function newGame() {
  state.round += 1;
  state.recordToBeat = state.best;
  state.seq = [];
  addStep();
  setMode('watch');
}

newGame();
renderBest();
setupGame({
  title: 'Copy the Colors',
  emoji: '🔴',
  // The intro is spoken here, not by setupGame, so the first "Watch!" waits for it instead of cutting it off.
  async onStart() {
    const round = state.round;
    await speak('Watch the colors, then copy me!');
    if (round !== state.round) return;
    playSequence({ cue: false });
  },
  onRestart() {
    newGame();
    playSequence();
  },
});
