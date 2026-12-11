// Sound for the arcade, all of it synthesised here with Web Audio (no audio files, nothing
// borrowed from existing games). Nothing is created until unlock(), which is only ever called
// from a click, tap or Enter: browsers refuse sound before one, and so does the design.
const VOLUME = 0.125;
const KEY = 'retr0bit.muted';

/** The visitor's mute choice, remembered across visits. Private modes that refuse storage
 *  still work: the choice is kept in memory for the visit. */
export function createMuteStore(storage, key = KEY) {
  if (storage === undefined) { try { storage = globalThis.localStorage; } catch { storage = null; } }
  let muted = false;
  try { muted = storage?.getItem(key) === '1'; } catch { /* no storage */ }
  const listeners = [];
  const set = value => {
    muted = !!value;
    try { storage?.setItem(key, muted ? '1' : '0'); } catch { /* no storage */ }
    listeners.forEach(fn => fn(muted));
  };
  return { muted: () => muted, set, toggle: () => { set(!muted); return muted; }, onChange: fn => listeners.push(fn) };
}

export function createSound({ store, AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext }) {
  let ctx = null, master = null, noiseBuf = null, humNodes = null;

  const env = (at, dur, peak) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + Math.min(0.006, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    g.connect(master);
    return g;
  };
  const tone = (type, f0, f1, dur, peak, delay = 0) => {
    const at = ctx.currentTime + delay, o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + dur);
    o.connect(env(at, dur, peak));
    o.start(at);
    o.stop(at + dur + 0.02);
  };
  const noise = () => {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    return s;
  };
  const hiss = (filterType, f0, f1, dur, peak, delay = 0) => {
    const at = ctx.currentTime + delay, s = noise(), f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(f0, at);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, at + dur);
    s.connect(f).connect(env(at, dur, peak));
    s.start(at);
    s.stop(at + dur + 0.02);
  };

  const SOUNDS = {
    door: () => { hiss('bandpass', 380, 1400, 0.9, 0.35); tone('sine', 85, 40, 0.3, 0.7, 0.8); },
    'crt-on': () => { tone('sine', 70, 35, 0.18, 0.6); tone('sine', 8000, 8000, 0.3, 0.025); hiss('highpass', 2500, 2500, 0.25, 0.22, 0.05); },
    'power-down': () => tone('sine', 400, 60, 0.25, 0.4),
    step: () => tone('square', 220, 220, 0.03, 0.18),
    blip: () => tone('square', 880, 880, 0.015, 0.12),
    select: () => tone('square', 660, 990, 0.06, 0.2),
    start: () => [523, 659, 784, 1047].forEach((f, i) => tone('square', f, f, 0.04, 0.2, i * 0.045)),
  };

  return {
    async unlock() {
      if (!ctx) {
        ctx = new AudioCtx();
        master = ctx.createGain();
        master.gain.value = store.muted() ? 0 : VOLUME;
        master.connect(ctx.destination);
        store.onChange(m => { master.gain.value = m ? 0 : VOLUME; });
      }
      if (ctx.resume) await ctx.resume();
    },
    unlocked: () => !!ctx,
    play(name) {
      if (!SOUNDS[name]) throw new Error('no sound ' + name);
      if (ctx) SOUNDS[name]();
    },
    /** The room's soft hum: mains 60 + 120 Hz and a little low noise, about -36 dB. */
    hum(on) {
      if (!ctx || !!humNodes === on) return;
      if (on) {
        const g = ctx.createGain();
        g.gain.value = 0.126;
        g.connect(master);
        const a = ctx.createOscillator(), b = ctx.createOscillator(), n = noise(), f = ctx.createBiquadFilter();
        a.frequency.value = 60; b.frequency.value = 120;
        const bg = ctx.createGain(); bg.gain.value = 0.4;
        f.type = 'lowpass'; f.frequency.value = 220;
        n.loop = true;
        a.connect(g); b.connect(bg).connect(g); n.connect(f).connect(g);
        [a, b, n].forEach(x => x.start());
        humNodes = { g, sources: [a, b, n] };
      } else {
        humNodes.sources.forEach(x => x.stop());
        humNodes.g.disconnect();
        humNodes = null;
      }
    },
  };
}

const TYPING = new Set(['INPUT', 'SELECT', 'TEXTAREA']);

/** The SOUND ON / SOUND OFF button: label, aria-pressed (= muted), the M key, and every
 *  video on the page follows it. */
export function bindMuteButton(button, store, { videos = () => [] } = {}) {
  const label = [...button.childNodes].reverse().find(n => n.nodeType === 3);
  const show = m => {
    button.setAttribute('aria-pressed', String(m));
    if (label) label.nodeValue = m ? 'SOUND OFF' : 'SOUND ON';
    videos().forEach(v => { v.muted = m; });
  };
  store.onChange(show);
  show(store.muted());
  button.addEventListener('click', () => store.toggle());
  document.addEventListener('keydown', e => {
    if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !e.altKey && !TYPING.has(e.target.tagName))
      store.toggle();
  });
}
