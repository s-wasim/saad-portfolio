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
    bell: () => { tone('sine', 1318, 1318, 0.9, 0.22); tone('sine', 988, 988, 1.1, 0.2, 0.16); },
  };

  // ---- machine 1's loop: an original 8-bar tune (lead, bass, a soft tick), 132 bpm, eighth notes.
  // '-' holds the note before, '.' rests. Scheduled a little ahead on the audio clock.
  const SONG = {
    lead: 'E5 . G5 . A5 - G5 E5 | D5 . E5 - C5 - . . | E5 . G5 . A5 - C6 A5 | G5 - - - . . . . | '
        + 'A5 . G5 E5 D5 . E5 G5 | E5 - D5 C5 D5 - . . | C5 . D5 E5 G5 . E5 D5 | C5 - - - . . . .',
    bass: 'A2 . A3 . A2 . A3 . | C3 . C4 . C3 . C4 . | A2 . A3 . A2 . A3 . | G2 . G3 . G2 . G3 . | '
        + 'F2 . F3 . F2 . F3 . | C3 . C4 . C3 . C4 . | F2 . F3 . G2 . G3 . | C3 . C4 . C3 - - .',
  };
  const STEP = 60 / 132 / 2;
  const hz = n => {
    const m = /^([A-G])(#?)(\d)$/.exec(n);
    return 440 * 2 ** (({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] ? 1 : 0) + 12 * (+m[3] + 1) - 69) / 12);
  };
  /** 'E5 - . G5' -> [{at: 0, len: 2, f}, {at: 3, len: 1, f}] in steps */
  const parse = text => {
    const out = [];
    text.split(/\s+/).filter(t => t && t !== '|').forEach((t, i) => {
      if (t === '-') { if (out.length) out[out.length - 1].len++; }
      else if (t !== '.') out.push({ at: i, len: 1, f: hz(t) });
    });
    return out;
  };
  const TRACKS = [
    { notes: parse(SONG.lead), type: 'square', peak: 0.05, cut: 0.85 },
    { notes: parse(SONG.bass), type: 'triangle', peak: 0.11, cut: 0.9 },
  ];
  const LOOP = 64;
  let song = null;
  function schedule() {
    while (song.next < ctx.currentTime + 0.2) {
      const step = song.step % LOOP, at = song.next;
      for (const tr of TRACKS)
        for (const n of tr.notes) if (n.at === step) {
          const o = ctx.createOscillator(), g = ctx.createGain(), dur = n.len * STEP * tr.cut;
          o.type = tr.type;
          o.frequency.setValueAtTime(n.f, at);
          g.gain.setValueAtTime(0.0001, at);
          g.gain.exponentialRampToValueAtTime(tr.peak, at + 0.008);
          g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
          o.connect(g).connect(song.gain);
          o.start(at);
          o.stop(at + dur + 0.02);
        }
      if (step % 2 === 1) {                     // the tick, on the off-beat
        const s = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        f.type = 'highpass'; f.frequency.setValueAtTime(6000, at);
        g.gain.setValueAtTime(0.025, at);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.04);
        s.connect(f).connect(g).connect(song.gain);
        s.start(at);
        s.stop(at + 0.05);
      }
      song.step++;
      song.next += STEP;
    }
  }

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
    musicOn: () => !!song,
    /** Machine 1's tune, looped while on. Follows the mute through the master volume; nothing
     *  before unlock(). */
    music(on) {
      if (!ctx || !!song === on) return;
      if (on) {
        const gain = ctx.createGain();
        gain.gain.value = 0.55;
        gain.connect(master);
        song = { gain, step: 0, next: ctx.currentTime + 0.08, timer: null };
        schedule();
        song.timer = setInterval(schedule, 40);
      } else {
        clearInterval(song.timer);
        const g = song.gain;
        g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
        setTimeout(() => g.disconnect(), 400);
        song = null;
      }
    },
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
