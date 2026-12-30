import { pitchShift } from './pitch.js';

const MAX_RECORD_SECONDS = 30;
const MAX_CLIP_SECONDS = 60;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const DB_NAME = 'soundboard';
const STORE = 'sounds';
const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'];
const COLORS = [
  { name: 'Blue', value: '#2563eb' },
  { name: 'Pink', value: '#be185d' },
  { name: 'Green', value: '#15803d' },
  { name: 'Orange', value: '#c2410c' },
  { name: 'Purple', value: '#7c3aed' },
  { name: 'Teal', value: '#0e7490' },
  { name: 'Red', value: '#dc2626' },
  { name: 'Slate', value: '#475569' },
];
const PRESETS = [
  { name: 'Normal', pitch: 0, tape: false },
  { name: 'Smurf', pitch: 7, tape: false },
  { name: 'Chipmunk', pitch: 12, tape: true },
  { name: 'Deep', pitch: -6, tape: false },
];
const EDIT_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
const PLUS_ICON = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

const $ = (id) => document.getElementById(id);
const els = {
  back: $('back'),
  stopAll: $('stop-all'),
  error: $('error'),
  board: $('board'),
  editor: $('editor'),
  editorTitle: $('editor-title'),
  record: $('record'),
  recordLabel: $('record-label'),
  pickFile: $('pick-file'),
  file: $('file'),
  recTime: $('rec-time'),
  clipStatus: $('clip-status'),
  name: $('name'),
  presets: $('presets'),
  pitch: $('pitch'),
  pitchOut: $('pitch-out'),
  tape: $('tape'),
  swatches: $('swatches'),
  editorError: $('editor-error'),
  preview: $('preview'),
  del: $('delete'),
  cancel: $('cancel'),
  save: $('save'),
};

let ctx = null;
let loading = true;
// Stored sounds: { id, name, color, pitch, tape, type, data, created }, data being the original audio bytes.
const sounds = [];
// Decoded audio per sound id: { original, key, buffer }, buffer being the original with its effect applied.
const clips = new Map();
const playing = new Map();

// The sound being created or edited, with its own clip so edits only apply on save.
let draft = null;
let previewSource = null;
let deleteTimer = 0;
const rec = { starting: false, discard: false, recorder: null, stream: null, chunks: [], startedAt: 0, timer: 0 };

// Audio

function audio() {
  if (!ctx) ctx = new AudioContext();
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

const decode = (data) => audio().decodeAudioData(data);
const playbackRate = (pitch, tape) => (tape ? 2 ** (pitch / 12) : 1);

function effectBuffer(clip, pitch, tape) {
  const key = tape ? 0 : pitch;
  if (clip.key !== key) {
    clip.buffer = key ? shiftBuffer(clip.original, pitch) : clip.original;
    clip.key = key;
  }
  return clip.buffer;
}

function shiftBuffer(buffer, semitones) {
  const { length, sampleRate, numberOfChannels } = buffer;
  const mono = new Float32Array(length);
  for (let c = 0; c < numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) mono[i] += data[i] / numberOfChannels;
  }
  const out = new AudioBuffer({ length, sampleRate, numberOfChannels: 1 });
  out.copyToChannel(pitchShift(mono, semitones, sampleRate), 0);
  return out;
}

function startSource(buffer, rate, onEnded) {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  src.connect(ctx.destination);
  src.onended = onEnded;
  src.start();
  return src;
}

function stopSource(src) {
  if (!src) return;
  src.onended = null;
  src.stop();
  src.disconnect();
}

// Board

async function playSound(sound) {
  const clip = clips.get(sound.id);
  if (!clip) return;
  hideError();
  await prepareOutput();
  stopSource(playing.get(sound.id));
  const rate = playbackRate(sound.pitch, sound.tape);
  const src = startSource(effectBuffer(clip, sound.pitch, sound.tape), rate, () => {
    if (playing.get(sound.id) !== src) return;
    playing.delete(sound.id);
    markPad(sound.id, 0);
  });
  playing.set(sound.id, src);
  markPad(sound.id, src.buffer.duration / rate);
}

function stopAll() {
  const ids = [...playing.keys()];
  playing.forEach(stopSource);
  playing.clear();
  ids.forEach((id) => markPad(id, 0));
}

function markPad(id, seconds) {
  const pad = els.board.querySelector(`[data-play="${CSS.escape(id)}"]`);
  if (pad) {
    pad.classList.remove('playing');
    if (seconds) {
      pad.style.setProperty('--dur', `${seconds}s`);
      void pad.offsetWidth; // Restart the progress animation.
      pad.classList.add('playing');
    }
  }
  els.stopAll.hidden = playing.size === 0;
}

function renderBoard() {
  els.board.innerHTML = `${sounds.map(tileHtml).join('')}
    <button id="add" class="add" type="button">${PLUS_ICON}<span>${sounds.length ? 'New sound' : 'Record your first sound'}</span></button>`;
}

function tileHtml(sound, index) {
  const clip = clips.get(sound.id);
  const color = COLORS.some((c) => c.value === sound.color) ? sound.color : COLORS[0].value;
  const duration = clip && clip.original.duration / playbackRate(sound.pitch, sound.tape);
  const meta = clip ? `${effectName(sound)} · ${duration.toFixed(1)} s` : loading ? 'Loading' : 'Cannot be played';
  const key = index < 9 ? `<span class="pad-key" aria-hidden="true">${index + 1}</span>` : '';
  return `<div class="tile" style="--c:${color}">
    <button class="pad" type="button" data-play="${esc(sound.id)}"${clip ? '' : ' disabled'}>
      ${key}<span class="pad-name">${esc(sound.name)}</span><span class="pad-meta">${esc(meta)}</span><span class="pad-bar"></span>
    </button>
    <button class="pad-edit" type="button" data-edit="${esc(sound.id)}" aria-label="Edit ${esc(sound.name)}">${EDIT_ICON}</button>
  </div>`;
}

const matchesPreset = (preset, { pitch, tape }) => preset.pitch === pitch && (pitch === 0 || preset.tape === tape);

function effectName(effect) {
  const preset = PRESETS.find((p) => matchesPreset(p, effect));
  if (preset) return preset.name;
  return `Pitch ${effect.pitch > 0 ? '+' : ''}${effect.pitch}${effect.tape ? ', fast' : ''}`;
}

// Editor

function openEditor(sound) {
  hideEditorError();
  draft = sound
    ? { ...sound, clip: clips.has(sound.id) ? { ...clips.get(sound.id) } : null }
    : {
      id: null,
      name: `Sound ${sounds.length + 1}`,
      color: COLORS[sounds.length % COLORS.length].value,
      pitch: 0,
      tape: false,
      type: '',
      data: null,
      clip: null,
    };
  els.name.value = draft.name;
  syncEffectInputs();
  renderEditor();
  els.editor.showModal();
}

function syncEffectInputs() {
  els.pitch.value = draft.pitch;
  els.tape.checked = draft.tape;
}

function renderEditor() {
  if (!draft) return;
  const recording = Boolean(rec.recorder);
  els.editorTitle.textContent = draft.id ? 'Edit sound' : 'New sound';
  els.record.classList.toggle('recording', recording);
  els.recordLabel.textContent = recording ? 'Stop recording' : draft.clip ? 'Record again' : 'Record';
  els.recTime.hidden = !recording;
  els.pickFile.hidden = recording;
  els.clipStatus.textContent = recording
    ? 'Recording. Make some noise.'
    : draft.clip
      ? `Recording ready (${draft.clip.original.duration.toFixed(1)} seconds).`
      : 'Record a sound, or pick an audio file.';

  [...els.presets.children].forEach((button, i) => {
    button.setAttribute('aria-pressed', String(matchesPreset(PRESETS[i], draft)));
  });
  els.pitchOut.textContent = draft.pitch ? `${draft.pitch > 0 ? '+' : ''}${draft.pitch} semitones` : 'original';
  [...els.swatches.children].forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.color === draft.color));
  });

  els.preview.disabled = recording || !draft.clip;
  els.preview.textContent = previewSource ? 'Stop' : 'Preview';
  els.del.hidden = !draft.id;
  els.del.textContent = deleteTimer ? 'Tap again to delete' : 'Delete';
  els.del.classList.toggle('armed', Boolean(deleteTimer));
  els.save.disabled = recording || !draft.clip || !draft.name.trim();
}

async function togglePreview() {
  if (previewSource) stopPreview();
  else await previewDraft();
}

async function previewDraft() {
  stopPreview();
  if (!draft?.clip) return;
  await prepareOutput();
  if (!draft?.clip) return;
  const rate = playbackRate(draft.pitch, draft.tape);
  const src = startSource(effectBuffer(draft.clip, draft.pitch, draft.tape), rate, () => {
    if (previewSource === src) previewSource = null;
    renderEditor();
  });
  previewSource = src;
  renderEditor();
}

function stopPreview() {
  stopSource(previewSource);
  previewSource = null;
  renderEditor();
}

function selectPreset(preset) {
  draft.pitch = preset.pitch;
  draft.tape = preset.tape;
  syncEffectInputs();
  renderEditor();
  previewDraft();
}

async function saveDraft() {
  if (!draft?.clip || !draft.name.trim()) return;
  stopPreview();
  const sound = {
    id: draft.id ?? newId(),
    name: draft.name.trim(),
    color: draft.color,
    pitch: draft.pitch,
    tape: draft.tape,
    type: draft.type,
    data: draft.data,
    created: draft.created ?? Date.now(),
  };
  try {
    await putSound(sound);
  } catch {
    showEditorError('This browser would not save the sound. Check that site storage is allowed and the device has free space.');
    return;
  }
  const index = sounds.findIndex((s) => s.id === sound.id);
  if (index >= 0) sounds[index] = sound;
  else sounds.push(sound);
  clips.set(sound.id, draft.clip);
  // Ask the browser not to clear the saved sounds when space runs low.
  navigator.storage?.persist?.().catch(() => {});
  els.editor.close();
  renderBoard();
}

// Two taps instead of confirm(), which sandboxed frames block.
async function onDeleteClick() {
  if (!deleteTimer) {
    deleteTimer = setTimeout(() => {
      deleteTimer = 0;
      renderEditor();
    }, 3000);
    renderEditor();
    return;
  }
  clearTimeout(deleteTimer);
  deleteTimer = 0;
  const { id } = draft;
  try {
    await removeSound(id);
  } catch {
    showEditorError('Could not delete the sound.');
    return;
  }
  stopSource(playing.get(id));
  playing.delete(id);
  clips.delete(id);
  sounds.splice(sounds.findIndex((s) => s.id === id), 1);
  els.editor.close();
  renderBoard();
  els.stopAll.hidden = playing.size === 0;
}

function onEditorClosed() {
  if (rec.recorder) {
    rec.discard = true;
    stopRecording();
  }
  stopPreview();
  clearTimeout(deleteTimer);
  deleteTimer = 0;
  draft = null;
}

// Recording

async function startRecording() {
  if (rec.starting) return;
  hideEditorError();
  stopPreview();
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    showEditorError('Recording is not available here. Open this page over HTTPS in an up-to-date browser, or use an audio file.');
    return;
  }
  rec.starting = true;
  setAudioSession('play-and-record');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    showEditorError(err.name === 'NotAllowedError'
      ? 'Microphone access is not allowed here. Allow it for this page and try again, or use an audio file instead.'
      : `Could not use the microphone (${err.message}). You can use an audio file instead.`);
    return;
  } finally {
    rec.starting = false;
  }
  if (!draft) {
    stream.getTracks().forEach((track) => track.stop());
    return;
  }

  const mimeType = MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  Object.assign(rec, { recorder, stream, chunks: [], discard: false, startedAt: performance.now() });
  recorder.ondataavailable = (e) => {
    if (e.data.size) rec.chunks.push(e.data);
  };
  recorder.onstop = finishRecording;
  recorder.start();
  rec.timer = setInterval(tickRecording, 200);
  tickRecording();
  renderEditor();
}

function tickRecording() {
  const elapsed = (performance.now() - rec.startedAt) / 1000;
  els.recTime.textContent = `${Math.floor(elapsed)} / ${MAX_RECORD_SECONDS} s`;
  if (elapsed >= MAX_RECORD_SECONDS) stopRecording();
}

function stopRecording() {
  if (rec.recorder?.state === 'recording') rec.recorder.stop();
}

async function finishRecording() {
  clearInterval(rec.timer);
  rec.stream.getTracks().forEach((track) => track.stop());
  const blob = new Blob(rec.chunks, { type: rec.recorder.mimeType });
  const { discard } = rec;
  Object.assign(rec, { recorder: null, stream: null, chunks: [], discard: false });
  if (discard || !draft) return;
  renderEditor();
  await useClip(blob, 'That recording could not be used. Try again and record for at least half a second.');
}

async function useFile() {
  const file = els.file.files[0];
  els.file.value = '';
  if (!file || !draft) return;
  hideEditorError();
  stopPreview();
  if (file.size > MAX_FILE_BYTES) {
    showEditorError('That file is too large. Pick one under 25 MB.');
    return;
  }
  await useClip(file, 'That file could not be played. Try another audio file.');
}

async function useClip(blob, failMessage) {
  const target = draft;
  const data = await blob.arrayBuffer();
  let original;
  try {
    // decodeAudioData takes ownership of its input, so decode a copy and keep the bytes for saving.
    original = await decode(data.slice(0));
  } catch {
    showEditorError(failMessage);
    return;
  }
  if (draft !== target) return;
  if (original.duration < 0.2) {
    showEditorError(failMessage);
  } else if (original.duration > MAX_CLIP_SECONDS) {
    showEditorError(`That clip is too long. Keep it under ${MAX_CLIP_SECONDS} seconds.`);
  } else {
    Object.assign(draft, { data, type: blob.type, clip: { original } });
    hideEditorError();
  }
  renderEditor();
}

// Helpers

function showError(message) {
  els.error.textContent = message;
  els.error.hidden = false;
}

function hideError() {
  els.error.hidden = true;
}

function showEditorError(message) {
  els.editorError.textContent = message;
  els.editorError.hidden = false;
}

function hideEditorError() {
  els.editorError.hidden = true;
}

const esc = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const newId = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;

// Persistence

function withStore(mode, operation) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: 'id' });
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

const getAllSounds = () => withStore('readonly', (store) => store.getAll());
const putSound = (sound) => withStore('readwrite', (store) => store.put(sound));
const removeSound = (id) => withStore('readwrite', (store) => store.delete(id));

// Setup

async function init() {
  if (window.top !== window.self) els.back.hidden = true;
  els.presets.innerHTML = PRESETS.map((p) => `<button type="button">${p.name}</button>`).join('');
  els.swatches.innerHTML = COLORS
    .map((c) => `<button type="button" data-color="${c.value}" style="--c:${c.value}" aria-label="${c.name}"></button>`)
    .join('');

  els.board.addEventListener('click', (e) => {
    const play = e.target.closest('[data-play]');
    const edit = e.target.closest('[data-edit]');
    if (play) playSound(sounds.find((s) => s.id === play.dataset.play));
    else if (edit) openEditor(sounds.find((s) => s.id === edit.dataset.edit));
    else if (e.target.closest('#add')) openEditor(null);
  });
  els.stopAll.addEventListener('click', stopAll);
  document.addEventListener('keydown', (e) => {
    if (els.editor.open || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input')) return;
    if (e.key === 'Escape') stopAll();
    const sound = /^[1-9]$/.test(e.key) && sounds[Number(e.key) - 1];
    if (sound) playSound(sound);
  });

  els.record.addEventListener('click', () => (rec.recorder ? stopRecording() : startRecording()));
  els.pickFile.addEventListener('click', () => els.file.click());
  els.file.addEventListener('change', useFile);
  els.name.addEventListener('input', () => {
    draft.name = els.name.value;
    renderEditor();
  });
  els.presets.addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (button) selectPreset(PRESETS[[...els.presets.children].indexOf(button)]);
  });
  els.pitch.addEventListener('input', () => {
    draft.pitch = Number(els.pitch.value);
    renderEditor();
  });
  els.pitch.addEventListener('change', previewDraft);
  els.tape.addEventListener('change', () => {
    draft.tape = els.tape.checked;
    renderEditor();
    previewDraft();
  });
  els.swatches.addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    draft.color = button.dataset.color;
    renderEditor();
  });
  els.preview.addEventListener('click', togglePreview);
  els.del.addEventListener('click', onDeleteClick);
  els.cancel.addEventListener('click', () => els.editor.close());
  els.save.addEventListener('click', saveDraft);
  els.editor.addEventListener('close', onEditorClosed);

  renderBoard();
  try {
    sounds.push(...(await getAllSounds()).sort((a, b) => a.created - b.created));
  } catch {
    showError('Could not open your saved sounds. This browser may be blocking site storage.');
  }
  for (const sound of sounds) {
    try {
      clips.set(sound.id, { original: await decode(sound.data.slice(0)) });
    } catch {
      // Shown on its pad as not playable.
    }
  }
  loading = false;
  renderBoard();

  // Apply effects ahead of time so the first tap on each pad plays straight away.
  for (const sound of sounds) {
    const clip = clips.get(sound.id);
    if (clip) effectBuffer(clip, sound.pitch, sound.tape);
    await new Promise((resolve) => setTimeout(resolve));
  }
}

init();
