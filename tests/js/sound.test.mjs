// Sound: nothing before the first click, a remembered mute, and a master volume the mute zeroes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMuteStore, createSound } from '../../retr0bit/js/sound.js';

const memStore = () => { const s = new Map(); return { getItem: k => s.get(k) ?? null, setItem: (k, v) => s.set(k, v) }; };

// A stand-in AudioContext that records what was built. The first gain node made is the master.
const param = v => ({ value: v, setValueAtTime(x) { this.value = x; }, linearRampToValueAtTime(x) { this.value = x; },
  exponentialRampToValueAtTime(x) { this.value = x; }, setTargetAtTime(x) { this.value = x; }, cancelScheduledValues() {} });
const node = extra => ({ connect() { return this; }, disconnect() {}, start() {}, stop() {}, ...extra });
class FakeCtx {
  static instances = [];
  constructor() { this.oscillators = 0; this.master = null; this.currentTime = 0; this.sampleRate = 8000;
    this.destination = node(); this.state = 'suspended'; FakeCtx.instances.push(this); }
  resume() { this.state = 'running'; return Promise.resolve(); }
  createGain() { const g = node({ gain: param(1) }); this.master ??= g; return g; }
  createOscillator() { this.oscillators++; return node({ type: 'sine', frequency: param(440) }); }
  createBiquadFilter() { return node({ type: 'lowpass', frequency: param(350), Q: param(1) }); }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
  createBufferSource() { return node({ buffer: null, loop: false, playbackRate: param(1) }); }
}

test('default unmuted, persists, toggles', () => {
  const s = new Map(), st = { getItem: k => s.get(k) ?? null, setItem: (k, v) => s.set(k, v) };
  const m = createMuteStore(st);
  assert.equal(m.muted(), false);
  assert.equal(m.toggle(), true);
  assert.equal(s.get('retr0bit.muted'), '1');
  assert.equal(createMuteStore(st).muted(), true);
});

test('storage that throws', () => {
  const st = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  const m = createMuteStore(st);
  m.set(true);
  assert.equal(m.muted(), true);
});

test('silent until unlocked', async () => {
  FakeCtx.instances = [];
  const store = createMuteStore(memStore());
  const snd = createSound({ store, AudioCtx: FakeCtx });
  snd.play('blip');
  snd.hum(true);
  assert.equal(FakeCtx.instances.length, 0);
  assert.equal(snd.unlocked(), false);
  await snd.unlock();
  assert.equal(snd.unlocked(), true);
  snd.play('blip');
  assert.ok(FakeCtx.instances[0].oscillators > 0);
  assert.equal(FakeCtx.instances[0].master.gain.value, 0.125);
});

test('mute zeroes master', async () => {
  const store = createMuteStore(memStore());
  const snd = createSound({ store, AudioCtx: FakeCtx });
  await snd.unlock();
  store.set(true);
  assert.equal(FakeCtx.instances.at(-1).master.gain.value, 0);
  store.set(false);
  assert.equal(FakeCtx.instances.at(-1).master.gain.value, 0.125);
});

test('starts muted when the visitor muted last time', async () => {
  const st = memStore();
  createMuteStore(st).set(true);
  const snd = createSound({ store: createMuteStore(st), AudioCtx: FakeCtx });
  await snd.unlock();
  assert.equal(FakeCtx.instances.at(-1).master.gain.value, 0);
});

test('every named sound plays', async () => {
  const snd = createSound({ store: createMuteStore(memStore()), AudioCtx: FakeCtx });
  await snd.unlock();
  for (const n of ['door', 'crt-on', 'power-down', 'step', 'blip', 'select', 'start', 'bell']) snd.play(n);
  assert.throws(() => snd.play('nope'));
  snd.hum(true); snd.hum(false);
});

test('music makes nothing before unlock', () => {
  FakeCtx.instances = [];
  const snd = createSound({ store: createMuteStore(memStore()), AudioCtx: FakeCtx });
  snd.music(true);
  snd.music(false);
  assert.equal(FakeCtx.instances.length, 0);
});

test('music schedules notes on the audio clock, follows the mute, and stops', async () => {
  const store = createMuteStore(memStore());
  const snd = createSound({ store, AudioCtx: FakeCtx });
  await snd.unlock();
  const ctx = FakeCtx.instances.at(-1), before = ctx.oscillators;
  snd.music(true);
  assert.equal(snd.musicOn(), true);
  assert.ok(ctx.oscillators > before, 'the first notes are scheduled at once');
  store.set(true);
  assert.equal(ctx.master.gain.value, 0, 'muted: the master is 0, the music with it');
  snd.music(true);                       // already on: nothing doubles up
  snd.music(false);
  assert.equal(snd.musicOn(), false);
  const after = ctx.oscillators;
  ctx.currentTime += 5;                  // the clock moves on; nothing more is scheduled
  await new Promise(r => setTimeout(r, 60));
  assert.equal(ctx.oscillators, after);
});
