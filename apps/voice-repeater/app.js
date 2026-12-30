'use strict';

const MAX_RECORD_SECONDS = 120;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MIN_INTERVAL_SECONDS = 1;
const SETTINGS_KEY = 'voice-repeater:settings';
const DB_NAME = 'voice-repeater';
const STORE = 'recordings';
const RECORDING_KEY = 'current';
const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'];

const $ = (id) => document.getElementById(id);
const els = {
  back: $('back'),
  record: $('record'),
  pickFile: $('pick-file'),
  file: $('file'),
  recordLabel: $('record-label'),
  recTime: $('rec-time'),
  msgStatus: $('msg-status'),
  preview: $('preview'),
  del: $('delete'),
  interval: $('interval'),
  unit: $('unit'),
  presets: [...document.querySelectorAll('[data-seconds]')],
  playNow: $('play-now'),
  keepAwake: $('keep-awake'),
  keepAwakeRow: $('keep-awake-row'),
  keepAwakeNote: $('keep-awake-note'),
  volume: $('volume'),
  volumeOut: $('volume-out'),
  live: $('live'),
  countdown: $('countdown'),
  liveLabel: $('live-label'),
  liveDetail: $('live-detail'),
  toggle: $('toggle'),
  error: $('error'),
};

let ctx = null;
let gain = null;
let buffer = null;
let previewSource = null;
let deleteTimer = 0;

const rec = { starting: false, recorder: null, stream: null, chunks: [], startedAt: 0, timer: 0 };
const repeat = {
  running: false,
  source: null,
  // Audio-clock time of the scheduled play, and of when the current wait began (null: no wait).
  when: 0,
  anchor: null,
  interval: 0,
  plays: 0,
  uiTimer: 0,
  wakeLock: null,
};

// Audio

function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    gain = ctx.createGain();
    gain.gain.value = volume();
    gain.connect(ctx.destination);
  }
  return ctx;
}

// iOS Safari: route to the speaker and ignore the silent switch during playback.
function setAudioSession(type) {
  try {
    if (navigator.audioSession) navigator.audioSession.type = type;
  } catch {
    // Not supported in this browser.
  }
}

async function prepareOutput() {
  setAudioSession('playback');
  await audio().resume();
}

async function decode(blob) {
  const decoded = await audio().decodeAudioData(await blob.arrayBuffer());
  if (decoded.duration < 0.2) throw new Error('Recording too short');
  return decoded;
}

function play(when, onEnded) {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(gain);
  src.onended = onEnded;
  src.start(when);
  return src;
}

function stopSource(src) {
  if (!src) return;
  src.onended = null;
  src.stop();
  src.disconnect();
}

// Recording

async function startRecording() {
  if (rec.starting) return;
  hideError();
  stopRepeating();
  stopPreview();
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    showError('Recording is not available here. Open this page over HTTPS in an up-to-date browser.');
    return;
  }
  rec.starting = true;
  setAudioSession('play-and-record');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    showError(err.name === 'NotAllowedError'
      ? 'Microphone access is not allowed here. Allow it for this page and try again, or use an audio file instead.'
      : `Could not use the microphone (${err.message}). You can use an audio file instead.`);
    return;
  } finally {
    rec.starting = false;
  }

  const mimeType = MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  Object.assign(rec, { recorder, stream, chunks: [], startedAt: performance.now() });
  recorder.ondataavailable = (e) => {
    if (e.data.size) rec.chunks.push(e.data);
  };
  recorder.onstop = finishRecording;
  recorder.start();
  rec.timer = setInterval(tickRecording, 200);
  tickRecording();
  render();
}

function tickRecording() {
  const elapsed = (performance.now() - rec.startedAt) / 1000;
  els.recTime.textContent = `${clock(Math.floor(elapsed))} / ${clock(MAX_RECORD_SECONDS)}`;
  if (elapsed >= MAX_RECORD_SECONDS) stopRecording();
}

function stopRecording() {
  if (rec.recorder?.state === 'recording') rec.recorder.stop();
}

async function finishRecording() {
  clearInterval(rec.timer);
  rec.stream.getTracks().forEach((track) => track.stop());
  const blob = new Blob(rec.chunks, { type: rec.recorder.mimeType });
  Object.assign(rec, { recorder: null, stream: null, chunks: [] });
  render();
  await useMessage(blob, 'That recording could not be used. Try again and speak for at least a second.');
}

async function useFile() {
  const file = els.file.files[0];
  els.file.value = '';
  if (!file) return;
  hideError();
  stopRepeating();
  stopPreview();
  if (file.size > MAX_FILE_BYTES) {
    showError('That file is too large. Pick one under 25 MB.');
    return;
  }
  await useMessage(file, 'That file could not be played. Try another audio file.');
}

async function useMessage(blob, failMessage) {
  try {
    buffer = await decode(blob);
  } catch {
    showError(failMessage);
    return;
  } finally {
    render();
  }
  saveRecording(blob).catch(() => {
    showError('The message works, but this browser would not store it, so it will be gone when you leave the page.');
  });
}

async function togglePreview() {
  if (previewSource) {
    stopPreview();
    return;
  }
  hideError();
  await prepareOutput();
  const src = play(ctx.currentTime, () => {
    if (previewSource === src) previewSource = null;
    render();
  });
  previewSource = src;
  render();
}

function stopPreview() {
  stopSource(previewSource);
  previewSource = null;
  render();
}

// Two taps instead of confirm(), which sandboxed frames block.
function onDeleteClick() {
  if (!deleteTimer) {
    deleteTimer = setTimeout(() => {
      deleteTimer = 0;
      render();
    }, 3000);
    render();
    return;
  }
  clearTimeout(deleteTimer);
  deleteTimer = 0;
  stopPreview();
  buffer = null;
  render();
  deleteSavedRecording().catch(() => {});
}

// Repeating

async function startRepeating() {
  const interval = intervalSeconds();
  if (!buffer || !interval || repeat.running) return;
  hideError();
  stopPreview();
  Object.assign(repeat, { running: true, plays: 0, interval, anchor: null });
  render();

  await prepareOutput();
  if (!repeat.running) return;
  const now = ctx.currentTime;
  if (els.playNow.checked) {
    schedule(now + 0.05);
  } else {
    repeat.anchor = now;
    schedule(now + interval);
  }
  repeat.uiTimer = setInterval(renderLive, 250);
  acquireWakeLock();
  renderLive();
}

// Plays are scheduled on the audio clock, which keeps time even when the tab is in the background.
function schedule(when) {
  const src = play(when, () => onPlayEnded(src));
  repeat.source = src;
  repeat.when = when;
}

function onPlayEnded(src) {
  if (repeat.source !== src) return;
  repeat.plays += 1;
  repeat.anchor = repeat.when + buffer.duration;
  schedule(Math.max(repeat.anchor + repeat.interval, ctx.currentTime + 0.05));
  renderLive();
}

function stopRepeating() {
  if (!repeat.running) return;
  stopSource(repeat.source);
  Object.assign(repeat, { running: false, source: null, anchor: null });
  clearInterval(repeat.uiTimer);
  releaseWakeLock();
  document.title = 'Voice Repeater';
  render();
}

function onIntervalChanged() {
  const interval = intervalSeconds();
  els.interval.setAttribute('aria-invalid', String(!interval));
  saveSettings();
  if (interval && repeat.running) {
    repeat.interval = interval;
    // Move a play that is still waiting; one that is playing picks up the new interval when it ends.
    if (repeat.source && repeat.anchor !== null && ctx.currentTime < repeat.when) {
      stopSource(repeat.source);
      schedule(Math.max(repeat.anchor + interval, ctx.currentTime + 0.05));
    }
  }
  render();
  renderLive();
}

async function acquireWakeLock() {
  if (!('wakeLock' in navigator) || !els.keepAwake.checked || repeat.wakeLock) return;
  if (document.visibilityState !== 'visible') return;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!repeat.running || !els.keepAwake.checked) {
      lock.release();
      return;
    }
    repeat.wakeLock = lock;
    els.keepAwakeNote.hidden = true;
    lock.addEventListener('release', () => {
      if (repeat.wakeLock === lock) repeat.wakeLock = null;
    });
  } catch {
    // Refused, for example in battery saver mode or an embedding frame.
    els.keepAwakeNote.hidden = false;
  }
}

function releaseWakeLock() {
  const lock = repeat.wakeLock;
  repeat.wakeLock = null;
  lock?.release();
}

// Rendering

function render() {
  const recording = Boolean(rec.recorder);
  els.record.classList.toggle('recording', recording);
  els.recordLabel.textContent = recording ? 'Stop recording' : buffer ? 'Record again' : 'Record';
  els.recTime.hidden = !recording;
  els.pickFile.hidden = recording;
  els.msgStatus.textContent = recording
    ? 'Recording. Speak now.'
    : buffer ? `Message ready (${buffer.duration.toFixed(1)} seconds).` : 'No message yet.';

  els.preview.disabled = recording || !buffer || repeat.running;
  els.preview.textContent = previewSource ? 'Stop' : 'Play once';
  els.del.disabled = recording || !buffer || repeat.running;
  els.del.textContent = deleteTimer ? 'Tap again to delete' : 'Delete';
  els.del.classList.toggle('armed', Boolean(deleteTimer));

  els.toggle.disabled = !repeat.running && (recording || !buffer || !intervalSeconds());
  els.toggle.textContent = repeat.running ? 'Stop' : 'Start repeating';
  els.toggle.classList.toggle('stop', repeat.running);
  els.live.hidden = !repeat.running;
  if (!repeat.running) document.body.classList.remove('playing');

  const seconds = intervalSeconds();
  els.presets.forEach((button) => {
    button.setAttribute('aria-pressed', String(Number(button.dataset.seconds) === seconds));
  });
  els.volumeOut.textContent = `${els.volume.value}%`;
}

function renderLive() {
  if (!repeat.running || !repeat.source) return;
  const now = ctx.currentTime;
  const playing = now >= repeat.when;
  const remaining = clock(Math.ceil(repeat.when - now));
  document.body.classList.toggle('playing', playing);
  setText(els.countdown, playing ? 'Playing' : remaining);
  setText(els.liveLabel, playing ? `play ${repeat.plays + 1}` : 'until the next play');
  setText(els.liveDetail, ctx.state === 'running'
    ? `Played ${repeat.plays} ${repeat.plays === 1 ? 'time' : 'times'} · ${formatInterval(repeat.interval)} between plays`
    : 'The browser paused audio. Come back to this page to continue.');
  document.title = `${playing ? 'Playing' : remaining} · Voice Repeater`;
}

function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

function showError(message) {
  els.error.textContent = message;
  els.error.hidden = false;
}

function hideError() {
  els.error.hidden = true;
}

// Helpers

function intervalSeconds() {
  const seconds = parseFloat(els.interval.value) * Number(els.unit.value);
  return Number.isFinite(seconds) && seconds >= MIN_INTERVAL_SECONDS ? seconds : null;
}

function volume() {
  return Number(els.volume.value) / 100;
}

function clock(totalSeconds) {
  const s = Math.max(0, totalSeconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

function formatInterval(seconds) {
  return seconds < 60 ? `${+seconds.toFixed(1)} s` : `${+(seconds / 60).toFixed(2)} min`;
}

// Persistence

function currentSettings() {
  return {
    interval: els.interval.value,
    unit: els.unit.value,
    playNow: els.playNow.checked,
    keepAwake: els.keepAwake.checked,
    volume: els.volume.value,
  };
}

function applySettings(s) {
  if (!s?.unit) return;
  els.interval.value = s.interval;
  els.unit.value = s.unit;
  els.playNow.checked = s.playNow;
  els.keepAwake.checked = s.keepAwake;
  els.volume.value = s.volume;
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(currentSettings()));
  } catch {
    // Storage unavailable; settings just won't persist.
  }
}

function storedSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY));
  } catch {
    return null;
  }
}

function withStore(mode, operation) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const request = operation(tx.objectStore(STORE));
      tx.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

// Stored as bytes rather than a Blob, which some Safari versions fail to persist.
async function saveRecording(blob) {
  const data = await blob.arrayBuffer();
  await withStore('readwrite', (store) => store.put({ type: blob.type, data }, RECORDING_KEY));
}

const loadSavedRecording = () => withStore('readonly', (store) => store.get(RECORDING_KEY));
const deleteSavedRecording = () => withStore('readwrite', (store) => store.delete(RECORDING_KEY));

// Setup

function selectPreset(seconds) {
  const minutes = seconds % 60 === 0;
  els.interval.value = minutes ? seconds / 60 : seconds;
  els.unit.value = minutes ? '60' : '1';
  onIntervalChanged();
}

async function init() {
  applySettings(storedSettings());
  // As a claude.ai artifact, the page reloads on a new version or a permission grant.
  const hot = window.claude?.hot;
  hot?.snapshot?.(currentSettings);
  hot?.ready?.((data) => {
    applySettings(data);
    render();
  });
  if (window.top !== window.self) els.back.hidden = true;
  if (!('wakeLock' in navigator)) els.keepAwakeRow.hidden = true;

  els.record.addEventListener('click', () => (rec.recorder ? stopRecording() : startRecording()));
  els.pickFile.addEventListener('click', () => els.file.click());
  els.file.addEventListener('change', useFile);
  els.preview.addEventListener('click', togglePreview);
  els.del.addEventListener('click', onDeleteClick);
  els.toggle.addEventListener('click', () => (repeat.running ? stopRepeating() : startRepeating()));
  els.interval.addEventListener('input', onIntervalChanged);
  els.unit.addEventListener('change', onIntervalChanged);
  els.presets.forEach((button) => {
    button.addEventListener('click', () => selectPreset(Number(button.dataset.seconds)));
  });
  els.playNow.addEventListener('change', saveSettings);
  els.keepAwake.addEventListener('change', () => {
    saveSettings();
    if (!repeat.running) return;
    if (els.keepAwake.checked) acquireWakeLock();
    else releaseWakeLock();
  });
  els.volume.addEventListener('input', () => {
    if (gain) gain.gain.value = volume();
    saveSettings();
    render();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !repeat.running) return;
    if (ctx.state !== 'running') ctx.resume();
    acquireWakeLock();
    renderLive();
  });

  render();
  try {
    const saved = await loadSavedRecording();
    if (saved) buffer = await decode(new Blob([saved.data], { type: saved.type }));
  } catch {
    // No usable saved message.
  }
  render();
}

init();
