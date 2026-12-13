// Machine 2: Minimal Retro Launcher's promo, a guided demo built from recordings of the app's
// own home screen (no app code here: every frame was recorded offline), and the Play stop.
const MEDIA = '/retr0bit/media/';
const DEMO = MEDIA + 'demo/';
const WEATHER = ['sunny', 'windy', 'fog', 'rain', 'thunder', 'snow', 'smog'];
const PALETTE_NAMES = { gb: 'GAME BOY', amber: 'CRT AMBER', c64: 'C64 BLUE', mono: 'MONO GREY', plasma: 'PLASMA RED' };
const LIMIT_MIN = 240;

const clock = minutes => {
  const h = Math.floor(minutes / 60) % 24, m = minutes % 60;
  return `${(h + 11) % 12 + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
const hm = minutes => `${Math.floor(minutes / 60)}h ${Math.round(minutes % 60)}m`;

export function createLauncher(sections, { sound, store, arcade, mode }) {
  const sec = id => sections.get(id);
  const promo = sec('launcher-video').querySelector('video');
  const startBtn = sec('launcher-video').querySelector('.start');
  const videosOf = el => [...el.querySelectorAll('video')];
  const allVideos = () => [...sections.entries()].filter(([id]) => id.startsWith('launcher-')).flatMap(([, el]) => videosOf(el));
  const promoSrc = () => MEDIA + (mode() === 'flat' ? 'promo-9x16' : 'promo-16x9');

  function setPromoSource() {
    const src = promoSrc() + '.mp4';
    if (promo.getAttribute('src') !== src) {
      promo.setAttribute('src', src);
      promo.poster = promoSrc() + '.webp';
    }
  }

  // ---- sprite strips (time of day, screen time): one frame of a W x H grid, scaled to the phone ----
  function sprite(el, frame) {
    const cols = +el.dataset.cols, rows = +el.dataset.rows;
    if (!el.style.backgroundImage) el.style.backgroundImage = `url("${el.dataset.src}")`;
    el.style.backgroundSize = `${cols * 100}% ${rows * 100}%`;
    el.style.backgroundPosition = `${(frame % cols) / (cols - 1) * 100}% ${Math.floor(frame / cols) / (rows - 1) * 100}%`;
  }
  // the shown value is also what a screen reader says for the slider (not "18")
  const say = (el, text) => { el.querySelector('output').value = text; el.querySelector('input[type=range]').setAttribute('aria-valuetext', text); };
  const sliders = {
    'launcher-time': (el, i) => { sprite(el.querySelector('.sprite'), i); say(el, clock(i * 40)); },
    'launcher-limit': (el, i) => {
      sprite(el.querySelector('.sprite'), i);
      say(el, `Used ${hm(LIMIT_MIN * (0.5 + 0.5 * i / 23))} of ${hm(LIMIT_MIN).replace(' 0m', '')}`);
    },
  };
  for (const [id, draw] of Object.entries(sliders)) {
    const el = sec(id), range = el.querySelector('input[type=range]');
    range.addEventListener('input', () => { draw(el, +range.value); sound.play('blip'); });
  }

  // ---- weather: two clips, cross-faded ----
  const weather = sec('launcher-weather');
  function showWeather(kind) {
    const clips = weather.querySelectorAll('video.clip');
    const front = weather.querySelector('video.clip.on'), back = [...clips].find(v => v !== front);
    const src = `${DEMO}weather-${kind}.mp4`;
    weather.querySelectorAll('[data-w]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.w === kind)));
    if (front.getAttribute('src') === src) return;
    back.setAttribute('src', src);
    back.play().catch(() => {});
    back.classList.add('on');
    front.classList.remove('on');
    setTimeout(() => { if (!front.classList.contains('on')) front.pause(); }, 220);
  }
  weather.querySelectorAll('[data-w]').forEach(b => b.addEventListener('click', () => { sound.play('select'); showWeather(b.dataset.w); }));

  // ---- palettes ----
  const palette = sec('launcher-palette'), still = palette.querySelector('img.still'), dark = palette.querySelector('[data-t]');
  let pal = 'gb';
  const showPalette = () => {
    const theme = dark.getAttribute('aria-pressed') === 'true' ? 'dark' : 'light';
    still.src = `${DEMO}palette-${pal}-${theme}.webp`;
    still.alt = `The home screen in the ${PALETTE_NAMES[pal]} palette, ${theme}`;
    palette.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.p === pal)));
  };
  palette.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => { pal = b.dataset.p; sound.play('select'); showPalette(); }));
  dark.addEventListener('click', () => { dark.setAttribute('aria-pressed', String(dark.getAttribute('aria-pressed') !== 'true')); sound.play('select'); showPalette(); });

  // ---- the drawer ----
  const drawer = sec('launcher-drawer'), drawerClip = drawer.querySelector('video');
  drawer.querySelector('button.act').addEventListener('click', () => {
    if (!drawerClip.getAttribute('src')) drawerClip.setAttribute('src', DEMO + 'drawer.mp4');
    drawerClip.currentTime = 0;
    sound.play('select');
    drawerClip.play().catch(() => {});
  });

  function pauseAll(except) { allVideos().forEach(v => { if (!except || !except.contains(v)) v.pause(); }); }

  return {
    /** At the town gate: warm up the next machine. */
    prefetch() {
      setPromoSource();
      promo.preload = 'auto';
      for (const url of [promoSrc() + '.webp', ...WEATHER.map(w => `${DEMO}weather-${w}.mp4`)]) {
        if (document.head.querySelector(`link[href="${url}"]`)) continue;
        const l = document.createElement('link');
        l.rel = 'prefetch';
        l.href = url;
        document.head.append(l);
      }
    },
    /** A launcher screen has come up. */
    enter(stepId) {
      const el = sec(stepId);
      pauseAll(el);
      if (stepId === 'launcher-video') {
        setPromoSource();
        promo.muted = store.muted();
        if (sound.unlocked()) {
          promo.currentTime = 0;
          promo.play().catch(() => {});
        } else if (!startBtn.hidden) {
          startBtn.focus({ preventScroll: true });
          arcade.setStartLit('m2', true);
        }
      } else if (stepId === 'launcher-weather') {
        const on = weather.querySelector('video.clip.on');
        if (!on.getAttribute('src')) on.setAttribute('src', `${DEMO}weather-sunny.mp4`);
        on.play().catch(() => {});
      } else if (sliders[stepId]) {
        const range = el.querySelector('input[type=range]');
        sliders[stepId](el, +range.value);
      }
    },
    leave() { pauseAll(); },
    /** PRESS START: sound on, and the promo from the top. play() is called inside the click, before
     *  anything is awaited; if the browser still refuses, the prompt stays for another try. */
    async start() {
      const unlocking = sound.unlock();     // the AudioContext is made here, inside the click
      setPromoSource();
      promo.muted = store.muted();
      promo.currentTime = 0;
      const playing = promo.play();
      await unlocking;
      sound.hum(true);
      sound.play('start');
      try {
        await playing;
      } catch {
        return;
      }
      startBtn.hidden = true;
      arcade.setStartLit('m2', false);
    },
  };
}
