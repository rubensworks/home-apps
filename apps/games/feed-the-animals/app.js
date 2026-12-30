import { audio, celebrate, draggable, output, random, setupGame, sfx, shuffle, speak, tone, wait } from '../shared/kit.js';

const ANIMALS = [
  { id: 'rabbit', emoji: '🐰', name: 'rabbit', many: 'Rabbits', food: '🥕', foodName: 'carrot', foods: 'carrots' },
  { id: 'dog', emoji: '🐶', name: 'dog', many: 'Dogs', food: '🦴', foodName: 'bone', foods: 'bones' },
  { id: 'monkey', emoji: '🐵', name: 'monkey', many: 'Monkeys', food: '🍌', foodName: 'banana', foods: 'bananas' },
  { id: 'mouse', emoji: '🐭', name: 'mouse', many: 'Mice', food: '🧀', foodName: 'cheese', foods: 'cheese' },
  { id: 'cat', emoji: '🐱', name: 'cat', many: 'Cats', food: '🐟', foodName: 'fish', foods: 'fish' },
  { id: 'bear', emoji: '🐻', name: 'bear', many: 'Bears', food: '🍯', foodName: 'honey', foods: 'honey' },
  { id: 'panda', emoji: '🐼', name: 'panda', many: 'Pandas', food: '🎋', foodName: 'bamboo', foods: 'bamboo' },
  { id: 'squirrel', emoji: '🐿️', name: 'squirrel', many: 'Squirrels', food: '🌰', foodName: 'nut', foods: 'nuts' },
  { id: 'horse', emoji: '🐴', name: 'horse', many: 'Horses', food: '🍎', foodName: 'apple', foods: 'apples' },
  { id: 'chicken', emoji: '🐔', name: 'chicken', many: 'Chickens', food: '🌽', foodName: 'corn', foods: 'corn' },
  { id: 'koala', emoji: '🐨', name: 'koala', many: 'Koalas', food: '🌿', foodName: 'leaf', foods: 'leaves' },
  { id: 'bee', emoji: '🐝', name: 'bee', many: 'Bees', food: '🌻', foodName: 'flower', foods: 'flowers' },
];

const PER_SET = 6;
const CHOICES = 3;
const INTRO = "The animals are hungry! Let's feed them!";
const HEARTS = ['❤️', '💖', '💕', '💛', '💗'];

const fedList = document.querySelector('.fed');
const animalEl = document.querySelector('.animal');
const faceEl = document.querySelector('.face');
const nameEl = document.querySelector('.name');
const heartsEl = document.querySelector('.hearts');
const tray = document.querySelector('.tray');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

let set = [];
let index = 0;
let current = null;
let busy = true;
// Bumped on every new set so that pending steps of an old one stop.
let run = 0;
let crackle = null;

const capitalize = (text) => text[0].toUpperCase() + text.slice(1);
const question = () => `The ${current.name} is hungry! What does the ${current.name} eat?`;

setupGame({
  title: 'Feed the Animals',
  emoji: '🥕',
  onStart() {
    busy = false;
    const started = run;
    speak(INTRO).then(() => {
      if (started === run && index === 0 && !busy) speak(question());
    });
  },
  onRestart() {
    newSet();
    busy = false;
    speak(question());
  },
});

faceEl.addEventListener('animationend', () => faceEl.classList.remove('hop', 'munch', 'nope'));

animalEl.addEventListener('click', () => {
  if (busy) return;
  replay(faceEl, 'hop');
  sfx.boing();
  speak(question());
});

newSet();

function newSet() {
  run++;
  const last = set.at(-1);
  set = shuffle(ANIMALS.filter((animal) => animal !== last)).slice(0, PER_SET);
  index = 0;
  fedList.classList.remove('party');
  fedList.replaceChildren(...set.map(() => document.createElement('li')));
  showAnimal();
}

function showAnimal() {
  current = set[index];
  faceEl.textContent = current.emoji;
  nameEl.textContent = capitalize(current.name);
  animalEl.setAttribute('aria-label', `${capitalize(current.name)}. Tap to hear the question again.`);
  replay(animalEl, 'enter');
  [...fedList.children].forEach((slot, i) => slot.classList.toggle('now', i === index));

  const others = shuffle(ANIMALS.filter((animal) => animal !== current)).slice(0, CHOICES - 1);
  tray.replaceChildren(...shuffle([current, ...others]).map(makePlate));
}

function makePlate(owner, i) {
  const plate = document.createElement('div');
  plate.className = 'plate';
  plate.style.animationDelay = `${0.15 + i * 0.1}s`;
  const food = document.createElement('div');
  food.className = 'food';
  food.textContent = owner.food;
  food.setAttribute('role', 'img');
  food.setAttribute('aria-label', owner.foodName);
  plate.append(food);

  draggable(food, {
    targets: () => (busy ? [] : [animalEl]),
    onDrop: (target, el) => {
      if (owner !== current) {
        refuse();
        return false;
      }
      feed(el);
      return true;
    },
  });
  onTap(food, () => {
    replay(food, 'wiggle');
    sfx.tap();
    speak(`${capitalize(owner.foodName)}!`);
  });
  return plate;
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

function refuse() {
  replay(faceEl, 'nope');
  sfx.oops();
  speak('No thanks!');
}

async function feed(food) {
  busy = true;
  const thisRun = run;
  tray.querySelectorAll('.food').forEach((el) => (el.dataset.locked = '1'));
  swallow(food);
  replay(faceEl, 'munch');
  munchSound();
  floatHearts();

  await wait(500);
  if (thisRun !== run) return;
  await Promise.all([speak(`Yum! ${current.many} love ${current.foods}!`), wait(1600)]);
  if (thisRun !== run) return;

  const slot = fedList.children[index];
  slot.textContent = current.emoji;
  slot.classList.remove('now');
  slot.classList.add('done');
  sfx.pop();
  index++;

  if (index === set.length) {
    await finishSet(thisRun);
    return;
  }
  replay(animalEl, 'leave');
  await wait(reducedMotion.matches ? 150 : 450);
  if (thisRun !== run) return;
  showAnimal();
  busy = false;
  speak(question());
}

async function finishSet(thisRun) {
  replay(faceEl, 'hop');
  fedList.classList.add('party');
  celebrate();
  await wait(700);
  if (thisRun !== run) return;
  await Promise.all([speak('Hooray! All the animals are full!'), wait(2600)]);
  if (thisRun !== run) return;
  newSet();
  busy = false;
  speak(question());
}

// Flies a copy of the food into the animal's mouth and shrinks it bite by bite.
function swallow(food) {
  const from = food.getBoundingClientRect();
  const to = animalEl.getBoundingClientRect();
  const ghost = document.createElement('div');
  ghost.className = 'ghost';
  ghost.textContent = food.textContent;
  ghost.style.fontSize = getComputedStyle(food).fontSize;
  ghost.style.width = `${food.offsetWidth}px`;
  ghost.style.height = `${food.offsetHeight}px`;
  ghost.style.left = `${from.left + from.width / 2 - food.offsetWidth / 2}px`;
  ghost.style.top = `${from.top + from.height / 2 - food.offsetHeight / 2}px`;
  document.body.append(ghost);
  food.style.visibility = 'hidden';

  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height * 0.62 - (from.top + from.height / 2);
  const at = `translate(${dx}px, ${dy}px)`;
  const frames = reducedMotion.matches
    ? [{ opacity: 1 }, { opacity: 0 }]
    : [
        { transform: 'scale(1.12)' },
        { transform: `${at} scale(0.75)`, offset: 0.3 },
        { transform: `${at} scale(0.55) rotate(-12deg)`, offset: 0.5 },
        { transform: `${at} scale(0.35) rotate(10deg)`, offset: 0.7 },
        { transform: `${at} scale(0.15)`, opacity: 0.8, offset: 0.88 },
        { transform: `${at} scale(0)`, opacity: 0 },
      ];
  ghost.animate(frames, { duration: 1100, easing: 'ease-out', fill: 'forwards' }).finished.then(() => ghost.remove());
}

function floatHearts() {
  if (reducedMotion.matches) return;
  for (let i = 0; i < 7; i++) {
    const heart = document.createElement('span');
    heart.textContent = HEARTS[i % HEARTS.length];
    heart.style.setProperty('--x', `${random(25, 75)}%`);
    heart.style.setProperty('--drift', `${random(-40, 40)}px`);
    heart.style.setProperty('--delay', `${0.3 + i * 0.12}s`);
    heart.style.setProperty('--size', `${random(0.8, 1.3)}`);
    heartsEl.append(heart);
    setTimeout(() => heart.remove(), 2600);
  }
}

// Crunchy bites: a few sharp crackles of noise plus a soft low chomp.
function munchSound() {
  for (let bite = 0; bite < 4; bite++) {
    const delay = 0.3 + bite * 0.2 + random(0, 0.03);
    crunch(delay);
    tone(random(140, 170), { delay, duration: 0.09, slide: 60, wave: 'sine', volume: 0.35 });
  }
}

function crunch(delay) {
  const ac = audio();
  crackle ??= makeCrackle(ac);
  const t = ac.currentTime + delay;
  const src = ac.createBufferSource();
  src.buffer = crackle;
  src.playbackRate.value = random(0.85, 1.2);
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = random(1800, 3200);
  filter.Q.value = 0.7;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(1.4, t);
  gain.gain.exponentialRampToValueAtTime(0.01, t + 0.14);
  src.connect(filter).connect(gain).connect(output());
  src.start(t, random(0, 0.3), 0.14);
}

// Noise made of short random grains, which sounds more like crunching than plain hiss.
function makeCrackle(ac) {
  const length = Math.floor(ac.sampleRate * 0.5);
  const buffer = new AudioBuffer({ length, sampleRate: ac.sampleRate });
  const data = buffer.getChannelData(0);
  let i = 0;
  while (i < length) {
    const grain = Math.floor(ac.sampleRate * random(0.002, 0.01));
    const gap = Math.floor(ac.sampleRate * random(0.001, 0.012));
    const loud = random(0.3, 1);
    for (let j = 0; j < grain && i + j < length; j++) {
      data[i + j] = (Math.random() * 2 - 1) * loud * (1 - j / grain);
    }
    i += grain + gap;
  }
  return buffer;
}

// Restarts a CSS animation class even if it is already set.
function replay(el, name) {
  el.classList.remove('enter', 'leave', 'hop', 'munch', 'nope', 'wiggle');
  void el.offsetWidth;
  el.classList.add(name);
}
