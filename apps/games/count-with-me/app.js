import { setupGame, sfx, tone, NOTES, speak, celebrate, shuffle, pick, random, wait } from '../shared/kit.js';

const THINGS = [
  { emoji: '🍎', one: 'apple', many: 'apples' },
  { emoji: '🦆', one: 'duck', many: 'ducks' },
  { emoji: '⭐', one: 'star', many: 'stars' },
  { emoji: '🐟', one: 'fish', many: 'fish' },
  { emoji: '🎈', one: 'balloon', many: 'balloons' },
  { emoji: '🚗', one: 'car', many: 'cars' },
  { emoji: '🌸', one: 'flower', many: 'flowers' },
  { emoji: '🐞', one: 'ladybug', many: 'ladybugs' },
  { emoji: '🍓', one: 'strawberry', many: 'strawberries' },
  { emoji: '🐢', one: 'turtle', many: 'turtles' },
  { emoji: '🦋', one: 'butterfly', many: 'butterflies' },
  { emoji: '🧁', one: 'cupcake', many: 'cupcakes' },
  { emoji: '🐸', one: 'frog', many: 'frogs' },
  { emoji: '🍌', one: 'banana', many: 'bananas' },
  { emoji: '🐥', one: 'chick', many: 'chicks' },
  { emoji: '🚀', one: 'rocket', many: 'rockets' },
];
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const SCALE = [NOTES.C5, NOTES.D5, NOTES.E5, NOTES.F5, NOTES.G5, NOTES.A5, NOTES.B5, NOTES.C6, NOTES.D5 * 2, NOTES.E5 * 2];
const STAR_COUNT = 5;
const STREAK_TO_LEVEL_UP = 5;
const START_MAX = 5;
const TOP_MAX = 10;
const MAX_CELL = 210;
const FIELD_PAD = 10;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const field = document.querySelector('.field');
const answers = document.querySelector('.answers');
const promptButton = document.querySelector('.prompt');
const promptEmoji = document.querySelector('.prompt-emoji');
const stars = [...document.querySelectorAll('.star')];

const state = {
  max: START_MAX,
  streak: 0,
  stars: 0,
  count: 0,
  thing: null,
  counted: 0,
  busy: true,
  round: 0,
  items: [],
};

const capitalize = (text) => text[0].toUpperCase() + text.slice(1);
const nounFor = (n) => (n === 1 ? state.thing.one : state.thing.many);
const amount = (n) => `${capitalize(WORDS[n])} ${nounFor(n)}`;
const question = () => `How many ${state.thing.many}?`;

function pickCount() {
  const low = Math.max(1, state.max - 6);
  let n;
  do n = Math.floor(random(low, state.max + 1));
  while (n === state.count);
  return n;
}

function pickThing() {
  return pick(THINGS.filter((t) => t !== state.thing));
}

// Two wrong choices close to the right one, shown in counting order.
function choicesFor(count) {
  const others = shuffle(Array.from({ length: state.max }, (_, i) => i + 1).filter((n) => n !== count));
  const nearest = others.sort((a, b) => Math.abs(a - count) - Math.abs(b - count)).slice(0, 4);
  return [count, ...shuffle(nearest).slice(0, 2)].sort((a, b) => a - b);
}

function newRound() {
  state.round += 1;
  state.busy = false;
  state.counted = 0;
  state.count = pickCount();
  state.thing = pickThing();
  promptEmoji.textContent = state.thing.emoji;
  renderThings();
  renderAnswers();
}

function nextRound() {
  newRound();
  speak(question());
}

function renderThings() {
  field.replaceChildren();
  state.items = Array.from({ length: state.count }, (_, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'thing';
    button.setAttribute('aria-label', state.thing.one);
    button.style.setProperty('--i', i);
    button.innerHTML = '<span class="spot"><span class="glow"></span><span class="emoji"></span><span class="badge"></span></span>';
    const spot = button.firstChild;
    spot.style.setProperty('--dx', `${random(-7, 7)}%`);
    spot.style.setProperty('--dy', `${random(-7, 7)}%`);
    spot.style.setProperty('--rot', `${random(-12, 12)}deg`);
    spot.querySelector('.emoji').textContent = state.thing.emoji;
    button.addEventListener('click', () => tapThing(button));
    field.append(button);
    return button;
  });
  layout();
}

// Fit the objects in centered rows, as big as the field allows, using as few rows as possible.
function layout() {
  const box = field.getBoundingClientRect();
  const width = box.width - FIELD_PAD * 2;
  const height = box.height - FIELD_PAD * 2;
  const n = state.items.length;
  if (!n || width <= 0 || height <= 0) return;
  let best = { rows: 1, cell: 0 };
  for (let rows = 1; rows <= n; rows++) {
    const cell = Math.min(width / Math.ceil(n / rows), height / rows, MAX_CELL);
    if (cell > best.cell * 1.15) best = { rows, cell };
  }
  const { cell } = best;
  const perRow = Array.from({ length: best.rows }, (_, r) => Math.floor(n / best.rows) + (r < n % best.rows ? 1 : 0));
  const top = FIELD_PAD + (height - cell * best.rows) / 2;
  field.style.setProperty('--cell', `${cell}px`);
  let i = 0;
  perRow.forEach((count, row) => {
    const left = FIELD_PAD + (width - cell * count) / 2;
    for (let col = 0; col < count; col++, i++) {
      const style = state.items[i].style;
      style.left = `${left + col * cell}px`;
      style.top = `${top + row * cell}px`;
      style.width = style.height = `${cell}px`;
    }
  });
}

function renderAnswers() {
  answers.replaceChildren(
    ...choicesFor(state.count).map((n) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'answer';
      button.setAttribute('aria-label', String(n));
      const numeral = document.createElement('span');
      numeral.className = 'numeral';
      numeral.textContent = n;
      const dots = document.createElement('span');
      dots.className = 'dots';
      dots.style.setProperty('--cols', Math.min(n, 5));
      dots.append(...Array.from({ length: n }, () => document.createElement('i')));
      button.append(numeral, dots);
      button.dataset.n = n;
      button.addEventListener('click', () => choose(button, n));
      return button;
    }),
  );
}

function bounce(item) {
  if (calm.matches) return;
  item.querySelector('.emoji').animate(
    [{ transform: 'none' }, { transform: 'translateY(-14%) scale(1.25)' }, { transform: 'none' }],
    { duration: 380, easing: 'ease-out' },
  );
}

function markCounted(item, n, { sound = true } = {}) {
  item.classList.add('counted');
  item.dataset.n = n;
  item.querySelector('.badge').textContent = n;
  bounce(item);
  if (sound) tone(SCALE[n - 1], { duration: 0.3, volume: 0.35 });
}

function tapThing(item) {
  if (state.busy) return;
  if (!item.dataset.n) {
    state.counted += 1;
    markCounted(item, state.counted);
  } else {
    bounce(item);
    tone(SCALE[item.dataset.n - 1], { duration: 0.3, volume: 0.35 });
  }
  speak(WORDS[item.dataset.n], { rate: 1 });
}

function clearCounted() {
  state.counted = 0;
  for (const item of state.items) {
    item.classList.remove('counted');
    delete item.dataset.n;
  }
}

function renderStars() {
  stars.forEach((star, i) => star.classList.toggle('on', i < state.stars));
}

function wiggle(el) {
  el.animate(
    [{ transform: 'none' }, { transform: 'rotate(-7deg)' }, { transform: 'rotate(7deg)' }, { transform: 'rotate(-4deg)' }, { transform: 'none' }],
    { duration: 450, easing: 'ease-in-out' },
  );
}

function cheer() {
  state.items.forEach((item, i) => {
    if (!item.dataset.n) markCounted(item, ++state.counted, { sound: false });
    if (calm.matches) return;
    item.animate(
      [{ transform: 'none' }, { transform: 'translateY(-18%)' }, { transform: 'none' }, { transform: 'translateY(-8%)' }, { transform: 'none' }],
      { duration: 700, delay: i * 60, easing: 'ease-out' },
    );
  });
}

async function choose(button, n) {
  if (state.busy || button.classList.contains('tried')) return;
  const round = state.round;
  state.busy = true;
  if (n !== state.count) {
    sfx.oops();
    wiggle(button);
    button.classList.add('tried');
    state.streak = 0;
    await countTogether(round);
    return;
  }

  sfx.ding();
  button.classList.remove('hint');
  button.classList.add('right');
  cheer();
  state.stars += 1;
  state.streak += 1;
  if (state.streak >= STREAK_TO_LEVEL_UP && state.max < TOP_MAX) {
    state.max += 1;
    state.streak = 0;
  }
  renderStars();
  await Promise.all([speak(`${amount(state.count)}! Well done!`), wait(1800)]);
  if (round !== state.round) return;

  if (state.stars >= STAR_COUNT) {
    celebrate();
    await Promise.all([speak('Hooray! You got all the stars!'), wait(2800)]);
    if (round !== state.round) return;
    state.stars = 0;
    renderStars();
  }
  nextRound();
}

async function countTogether(round) {
  await speak("Let's count them together!");
  if (round !== state.round) return;
  clearCounted();
  for (const [i, item] of state.items.entries()) {
    markCounted(item, i + 1);
    await Promise.all([speak(WORDS[i + 1], { rate: 1 }), wait(750)]);
    if (round !== state.round) return;
  }
  state.counted = state.items.length;
  answers.querySelector(`[data-n="${state.count}"]`).classList.add('hint');
  await speak(`${amount(state.count)}!`);
  if (round !== state.round) return;
  state.busy = false;
}

function restart() {
  state.max = START_MAX;
  state.streak = 0;
  state.stars = 0;
  renderStars();
  nextRound();
}

promptButton.addEventListener('click', () => {
  if (!state.busy) speak(question());
});
new ResizeObserver(layout).observe(field);

// The first round waits behind the start screen; the intro is spoken with its question so neither cuts the other off.
newRound();
state.busy = true;
setupGame({
  title: 'Count With Me',
  emoji: '🍎',
  onStart() {
    state.busy = false;
    speak(`Let's count! ${question()}`);
  },
  onRestart: restart,
});
