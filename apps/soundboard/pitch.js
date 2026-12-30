// Changes pitch while keeping duration: resample, then time-stretch back to the original length.
export function pitchShift(input, semitones, sampleRate) {
  const ratio = 2 ** (semitones / 12);
  return stretch(resample(input, ratio), ratio, input.length, sampleRate);
}

function resample(x, ratio) {
  const y = new Float32Array(Math.floor((x.length - 1) / ratio));
  for (let i = 0; i < y.length; i++) {
    const p = i * ratio;
    const j = Math.floor(p);
    y[i] = x[j] + (x[j + 1] - x[j]) * (p - j);
  }
  return y;
}

// WSOLA: overlap-add 40 ms frames, nudging each one to line up with the previous frame's waveform.
function stretch(x, factor, outLength, sampleRate) {
  const hop = Math.round(0.02 * sampleRate);
  const size = 2 * hop;
  const tolerance = Math.floor(hop / 2);
  const window = Float32Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
  const y = new Float32Array(outLength + size);
  let prev = 0;

  for (let k = 0, out = 0; out < outLength; k++, out += hop) {
    const nominal = Math.round((k * hop) / factor);
    const target = prev + hop;
    let pos = nominal;
    if (k > 0 && target + hop <= x.length) {
      let best = -Infinity;
      for (let d = -tolerance; d <= tolerance; d += 2) {
        const p = nominal + d;
        if (p < 0 || p + hop > x.length) continue;
        let score = 0;
        for (let i = 0; i < hop; i += 2) score += x[p + i] * x[target + i];
        if (score > best) {
          best = score;
          pos = p;
        }
      }
    }
    for (let i = 0; i < size; i++) {
      const p = pos + i;
      if (p >= 0 && p < x.length) y[out + i] += x[p] * window[i];
    }
    prev = pos;
  }
  return y.subarray(0, outLength);
}
