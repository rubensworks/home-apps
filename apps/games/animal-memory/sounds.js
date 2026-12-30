// Synthesized sounds. Each takes (ctx, out, t), schedules itself at time t into out, and returns its length.
// Voices are a buzzing source shaped by band-pass "formant" filters, the way vowels are formed in speech.

const curves = new Map();
let noiseBuffer = null;

// Moves a parameter through [time, value] points relative to t, ramping linearly between them.
function curve(param, t, points) {
  const list = typeof points === 'number' ? [[0, points]] : points;
  list.forEach(([dt, value], i) => {
    if (i) param.linearRampToValueAtTime(value, t + dt);
    else param.setValueAtTime(value, t + dt);
  });
}

function lfo(ctx, param, [rate, depth], t, end) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = rate;
  gain.gain.value = depth;
  osc.connect(gain).connect(param);
  osc.start(t);
  osc.stop(end);
}

function distortion(amount) {
  if (!curves.has(amount)) {
    const c = new Float32Array(1024);
    for (let i = 0; i < c.length; i++) {
      const x = (i * 2) / c.length - 1;
      c[i] = ((1 + amount) * x) / (1 + amount * Math.abs(x));
    }
    curves.set(amount, c);
  }
  return curves.get(amount);
}

function noise(ctx) {
  if (!noiseBuffer) {
    noiseBuffer = new AudioBuffer({ length: 2 * 44100, sampleRate: 44100 });
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

// formants: [[frequency or points, Q, level], ...]; vibrato and tremolo: [rate, depth]; lowpass softens the buzz.
function tone(ctx, out, t, { wave = 'sawtooth', pitch, amp, formants, vibrato, tremolo, shape, lowpass }) {
  const end = t + amp.at(-1)[0] + 0.05;
  const osc = ctx.createOscillator();
  osc.type = wave;
  curve(osc.frequency, t, pitch);
  if (vibrato) lfo(ctx, osc.frequency, vibrato, t, end);

  let src = osc;
  if (shape) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = distortion(shape);
    src = src.connect(shaper);
  }
  if (tremolo) {
    const trem = ctx.createGain();
    trem.gain.value = 1 - tremolo[1];
    lfo(ctx, trem.gain, tremolo, t, end);
    src = src.connect(trem);
  }

  const gain = ctx.createGain();
  gain.gain.value = 0;
  curve(gain.gain, t, amp);
  let sink = gain;
  if (lowpass) {
    sink = ctx.createBiquadFilter();
    sink.frequency.value = lowpass;
    sink.connect(gain);
  }
  if (formants) {
    for (const [freq, q, level] of formants) {
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.value = q;
      curve(band.frequency, t, freq);
      const g = ctx.createGain();
      g.gain.value = level;
      src.connect(band).connect(g).connect(sink);
    }
  } else {
    src.connect(sink);
  }
  gain.connect(out);
  osc.start(t);
  osc.stop(end);
}

function hiss(ctx, out, t, { amp, type = 'bandpass', freq, q = 1 }) {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  curve(filter.frequency, t, freq);
  const gain = ctx.createGain();
  gain.gain.value = 0;
  curve(gain.gain, t, amp);
  src.connect(filter).connect(gain).connect(out);
  src.start(t, Math.random());
  src.stop(t + amp.at(-1)[0] + 0.05);
}

// Scales a sound so all of them play at a similar loudness.
function leveled(level, sound) {
  return (ctx, out, t) => {
    const gain = ctx.createGain();
    gain.gain.value = level;
    gain.connect(out);
    return sound(ctx, gain, t);
  };
}

const sounds = {
  cow(ctx, out, t) {
    tone(ctx, out, t, {
      pitch: [[0, 105], [0.25, 128], [0.9, 122], [1.4, 92]],
      vibrato: [5, 2],
      lowpass: 1400,
      formants: [
        [[[0, 260], [0.3, 380], [1, 480], [1.4, 420]], 5, 1],
        [[[0, 700], [0.3, 850], [1.4, 950]], 7, 0.5],
        [2500, 10, 0.06],
      ],
      amp: [[0, 0], [0.15, 0.9], [1, 0.8], [1.4, 0]],
    });
    return 1.4;
  },

  dog(ctx, out, t) {
    for (const s of [0, 0.3]) {
      tone(ctx, out, t + s, {
        pitch: [[0, 380], [0.05, 460], [0.16, 260]],
        shape: 3,
        formants: [
          [[[0, 600], [0.05, 900], [0.16, 500]], 3, 1],
          [[[0, 1200], [0.16, 900]], 4, 0.6],
          [2600, 6, 0.2],
        ],
        amp: [[0, 0], [0.01, 1], [0.06, 0.8], [0.18, 0]],
      });
      hiss(ctx, out, t + s, { freq: 1200, q: 0.8, amp: [[0, 0], [0.01, 0.35], [0.1, 0]] });
    }
    return 0.5;
  },

  cat(ctx, out, t) {
    tone(ctx, out, t, {
      pitch: [[0, 480], [0.3, 780], [0.65, 640], [0.95, 430]],
      vibrato: [7, 10],
      formants: [
        [[[0, 350], [0.3, 900], [0.95, 450]], 4, 1],
        [[[0, 2200], [0.3, 1500], [0.95, 900]], 6, 0.7],
        [3200, 8, 0.2],
      ],
      amp: [[0, 0], [0.06, 0.4], [0.3, 0.9], [0.7, 0.7], [0.95, 0]],
    });
    return 0.95;
  },

  pig(ctx, out, t) {
    for (const s of [0, 0.38]) {
      tone(ctx, out, t + s, {
        wave: 'square',
        pitch: [[0, 170], [0.08, 260], [0.24, 190]],
        tremolo: [28, 0.6],
        lowpass: 2500,
        formants: [[[[0, 400], [0.24, 600]], 4, 1], [1100, 6, 0.6], [2400, 8, 0.15]],
        amp: [[0, 0], [0.03, 1], [0.15, 0.8], [0.26, 0]],
      });
      hiss(ctx, out, t + s, { type: 'lowpass', freq: 700, amp: [[0, 0], [0.03, 0.25], [0.2, 0]] });
    }
    return 0.66;
  },

  sheep(ctx, out, t) {
    tone(ctx, out, t, {
      pitch: [[0, 300], [0.1, 345], [1, 290]],
      vibrato: [8, 22],
      tremolo: [8, 0.45],
      formants: [
        [[[0, 350], [0.1, 800], [1, 700]], 4, 1],
        [[[0, 1100], [0.1, 1700], [1, 1400]], 6, 0.6],
        [2800, 8, 0.2],
      ],
      amp: [[0, 0], [0.06, 0.9], [0.7, 0.8], [1.05, 0]],
    });
    return 1.05;
  },

  duck(ctx, out, t) {
    for (const s of [0, 0.32]) {
      tone(ctx, out, t + s, {
        pitch: [[0, 260], [0.05, 300], [0.2, 230]],
        shape: 6,
        tremolo: [55, 0.5],
        formants: [
          [[[0, 400], [0.05, 900], [0.2, 750]], 5, 1],
          [[[0, 1000], [0.05, 1700], [0.2, 1500]], 7, 0.8],
          [3000, 8, 0.3],
        ],
        amp: [[0, 0], [0.02, 1], [0.12, 0.8], [0.22, 0]],
      });
    }
    return 0.56;
  },

  rooster(ctx, out, t) {
    tone(ctx, out, t, {
      pitch: [[0, 500], [0.15, 540], [0.3, 620], [0.5, 680], [0.56, 760], [0.8, 830], [1.3, 760], [1.55, 620]],
      vibrato: [11, 12],
      shape: 4,
      formants: [[700, 4, 1], [1300, 5, 0.6], [2700, 7, 0.25]],
      amp: [
        [0, 0], [0.02, 0.8], [0.11, 0.7], [0.14, 0.05], [0.17, 0.7], [0.27, 0.7], [0.3, 0.05],
        [0.33, 0.85], [0.48, 0.8], [0.52, 0.05], [0.56, 0.9], [1.3, 0.8], [1.55, 0],
      ],
    });
    return 1.55;
  },

  horse(ctx, out, t) {
    tone(ctx, out, t, {
      pitch: [[0, 700], [0.12, 1050], [0.5, 900], [1.1, 520]],
      vibrato: [16, 70],
      shape: 3,
      formants: [[[[0, 700], [1.1, 600]], 3, 1], [1600, 5, 0.6], [3000, 6, 0.2]],
      amp: [[0, 0], [0.05, 0.8], [0.8, 0.7], [1.1, 0]],
    });
    tone(ctx, out, t + 1.05, {
      pitch: [[0, 160], [0.4, 120]],
      tremolo: [11, 0.9],
      formants: [[500, 3, 1], [1100, 4, 0.5]],
      amp: [[0, 0], [0.04, 0.7], [0.3, 0.5], [0.45, 0]],
    });
    return 1.5;
  },

  lion(ctx, out, t) {
    for (const detune of [1, 1.013]) {
      tone(ctx, out, t, {
        pitch: [[0, 85 * detune], [0.4, 145 * detune], [1.1, 115 * detune], [1.6, 70 * detune]],
        shape: 8,
        vibrato: [7, 4],
        formants: [
          [[[0, 400], [0.4, 900], [1.6, 450]], 1.5, 1],
          [[[0, 1100], [0.4, 1600], [1.6, 900]], 3, 0.4],
        ],
        amp: [[0, 0], [0.3, 1], [1, 0.8], [1.6, 0]],
      });
    }
    hiss(ctx, out, t, { type: 'lowpass', freq: [[0, 500], [0.4, 1400], [1.6, 500]], amp: [[0, 0], [0.3, 0.5], [1.6, 0]] });
    return 1.6;
  },

  elephant(ctx, out, t) {
    tone(ctx, out, t, {
      pitch: [[0, 280], [0.12, 720], [0.7, 680], [1, 520]],
      vibrato: [13, 25],
      shape: 15,
      formants: [[1400, 1.5, 1], [2600, 3, 0.6], [700, 2, 0.5]],
      amp: [[0, 0], [0.08, 0.9], [0.75, 0.85], [1.05, 0]],
    });
    return 1.05;
  },

  frog(ctx, out, t) {
    for (const [s, f] of [[0, 190], [0.17, 250], [0.5, 190], [0.67, 250]]) {
      tone(ctx, out, t + s, {
        wave: 'square',
        pitch: [[0, f], [0.12, f * 0.9]],
        tremolo: [45, 0.9],
        formants: [[600, 4, 1], [1400, 6, 0.5]],
        amp: [[0, 0], [0.01, 1], [0.08, 0.7], [0.12, 0]],
      });
    }
    return 0.8;
  },

  owl(ctx, out, t) {
    for (const [s, d] of [[0, 0.35], [0.55, 0.15], [0.75, 0.15], [1, 0.55]]) {
      tone(ctx, out, t + s, {
        wave: 'triangle',
        pitch: [[0, 390], [d * 0.3, 410], [d, 370]],
        amp: [[0, 0], [Math.min(0.08, d / 3), 0.9], [d * 0.7, 0.8], [d, 0]],
      });
    }
    return 1.55;
  },

  bee(ctx, out, t) {
    const pan = ctx.createStereoPanner();
    pan.connect(out);
    lfo(ctx, pan.pan, [1.3, 0.8], t, t + 1.4);
    for (const f of [210, 214]) {
      tone(ctx, pan, t, {
        pitch: [[0, f], [0.6, f * 1.08], [1.3, f * 0.95]],
        vibrato: [9, 6],
        formants: [[800, 1, 1], [1800, 2, 0.5]],
        amp: [[0, 0], [0.2, 0.6], [1, 0.6], [1.35, 0]],
      });
    }
    return 1.35;
  },

  snake(ctx, out, t) {
    hiss(ctx, out, t, { type: 'highpass', freq: 3500, q: 0.7, amp: [[0, 0], [0.15, 0.7], [1, 0.6], [1.3, 0]] });
    hiss(ctx, out, t, { freq: 6500, q: 2, amp: [[0, 0], [0.15, 0.4], [1, 0.35], [1.3, 0]] });
    return 1.3;
  },

  bird(ctx, out, t) {
    const chirps = [[0, 2600, 4200], [0.13, 2800, 4400], [0.26, 3000, 4600], [0.48, 4200, 2800], [0.6, 4400, 3000]];
    for (const [s, from, to] of chirps) {
      tone(ctx, out, t + s, { wave: 'sine', pitch: [[0, from], [0.08, to]], amp: [[0, 0], [0.01, 0.7], [0.06, 0.5], [0.09, 0]] });
    }
    tone(ctx, out, t + 0.78, {
      wave: 'sine',
      pitch: [[0, 3800], [0.35, 3300]],
      vibrato: [30, 500],
      amp: [[0, 0], [0.02, 0.5], [0.3, 0.4], [0.36, 0]],
    });
    return 1.15;
  },

  mouse(ctx, out, t) {
    for (const s of [0, 0.16, 0.32]) {
      tone(ctx, out, t + s, {
        wave: 'sine',
        pitch: [[0, 3600], [0.04, 4600], [0.1, 3900]],
        vibrato: [40, 150],
        amp: [[0, 0], [0.01, 0.5], [0.08, 0.4], [0.11, 0]],
      });
    }
    return 0.45;
  },

  wolf(ctx, out, t) {
    tone(ctx, out, t, {
      pitch: [[0, 330], [0.5, 620], [1.3, 680], [2, 420]],
      vibrato: [5, 6],
      formants: [
        [[[0, 350], [0.5, 600], [2, 450]], 6, 1],
        [[[0, 800], [0.5, 1000], [2, 850]], 8, 0.4],
      ],
      amp: [[0, 0], [0.35, 0.9], [1.5, 0.8], [2, 0]],
    });
    return 2;
  },

  monkey(ctx, out, t) {
    const calls = [[0, 480, 600, 350, 800], [0.22, 520, 650, 350, 800], [0.44, 650, 900, 900, 1400], [0.72, 700, 950, 900, 1400]];
    for (const [s, from, peak, f1, f2] of calls) {
      tone(ctx, out, t + s, {
        pitch: [[0, from], [0.08, peak], [0.2, from]],
        formants: [[f1, 4, 1], [f2, 6, 0.6], [2800, 8, 0.15]],
        amp: [[0, 0], [0.02, 0.9], [0.15, 0.8], [0.22, 0]],
      });
    }
    return 0.95;
  },

  // Random every time: a wobbling low buzz with an irregular flutter.
  fart(ctx, out, t) {
    const dur = 0.55 + Math.random() * 0.6;
    const base = 70 + Math.random() * 50;
    const drift = Math.random() < 0.5 ? 0.3 : -0.25;
    const pitch = [[0, base * 1.3]];
    for (let x = 0.03; x < dur; x += 0.03) {
      pitch.push([x, base * (0.85 + Math.random() * 0.35) * (1 + drift * (x / dur))]);
    }
    const amp = [[0, 0], [0.02, 1]];
    for (let x = 0.04; x < dur - 0.05; x += 0.02 + Math.random() * 0.03) amp.push([x, 0.45 + Math.random() * 0.55]);
    amp.push([dur, 0]);
    tone(ctx, out, t, {
      pitch,
      shape: 4,
      tremolo: [25 + Math.random() * 15, 0.5],
      formants: [[220, 2, 1], [450, 3, 0.5]],
      amp,
    });
    hiss(ctx, out, t, { type: 'lowpass', freq: 350, amp: [[0, 0], [0.02, 0.3], [dur, 0]] });
    return dur;
  },

  flip(ctx, out, t) {
    hiss(ctx, out, t, { freq: [[0, 800], [0.08, 2500]], q: 1.2, amp: [[0, 0], [0.02, 0.5], [0.09, 0]] });
    return 0.1;
  },

  fanfare(ctx, out, t) {
    const notes = [[0, 523.25, 0.14], [0.13, 659.25, 0.14], [0.26, 783.99, 0.14], [0.39, 1046.5, 0.6]];
    for (const [s, f, d] of notes) {
      for (const wave of ['triangle', 'square']) {
        tone(ctx, out, t + s, {
          wave,
          pitch: f,
          amp: [[0, 0], [0.01, wave === 'square' ? 0.12 : 0.6], [d * 0.6, wave === 'square' ? 0.1 : 0.5], [d, 0]],
        });
      }
    }
    return 1;
  },
};

// Levels measured so every sound peaks at about the same loudness.
const LEVELS = {
  cow: 2.25, dog: 1.3, cat: 0.91, pig: 2.03, sheep: 2.39, duck: 2.04, rooster: 0.6, horse: 1.1, lion: 0.55,
  elephant: 0.43, frog: 2.16, owl: 0.6, bee: 1.13, snake: 0.66, bird: 0.78, mouse: 0.98, wolf: 1.18, monkey: 1.27,
  fart: 1.25, flip: 1.58, fanfare: 0.58,
};

export const SOUNDS = Object.fromEntries(
  Object.entries(sounds).map(([name, sound]) => [name, leveled(LEVELS[name] ?? 1, sound)]),
);
