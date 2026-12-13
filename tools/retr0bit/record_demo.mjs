// Records machine 2's guided demo from the app's own home-screen bench, so the page shows what
// the phone draws without shipping a line of the app's code.
//   node tools/retr0bit/record_demo.mjs ../../retro-launcher/demo/homescreen.html retr0bit/media/demo
// Opens the bench in headless Chrome, hides its controls, sets its state `S` and its animation
// clock `motionT` directly (both are globals of the bench's script), and screenshots #phone
// (360 x 780). Frames go to tools/retr0bit/build/frames/; demo_frames.py and ffmpeg assemble:
//   weather-<kind>.mp4  2.4 s loops at 15 fps     time.webp   36 frames, a strip 6 across
//   palette-<p>-<t>.webp stills                   limit.webp  24 frames, the app's 3.0.3 dimming
//   home.webp           the default home screen
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { launch, sleep, until } from './cdp.mjs';

const [bench, outArg] = process.argv.slice(2);
if (!bench || !outArg) { console.error('usage: record_demo.mjs <homescreen.html> <outDir>'); process.exit(2); }
const OUT = resolve(outArg);
const HERE = fileURLToPath(new URL('.', import.meta.url));
const FRAMES = resolve(HERE, 'build/frames');
const PY = ['python3', resolve(HERE, 'demo_frames.py')];
rmSync(FRAMES, { recursive: true, force: true });
mkdirSync(FRAMES, { recursive: true });
mkdirSync(OUT, { recursive: true });

const b = await launch(null, { width: 420, height: 840, args: ['--allow-file-access-from-files'] });
await b.goto(pathToFileURL(resolve(bench)).href);
await until(() => b.evaluate("typeof S === 'object' && !!document.getElementById('phone')"), 20000);
// a fixed, quiet day: noon on the summer solstice, motion driven by us alone
await b.evaluate(`(() => {
  document.getElementById('panel').style.display = 'none';
  document.documentElement.style.setProperty('--k', '1');
  window.fit = () => {};
  Object.assign(S, { minutes: 720, date: '2026-06-21', playing: false, pauseMotion: true, palChoice: 'auto', theme: 'time',
    cloud: 0.25, precip: 0, snow: false, thunder: 0, used: 95, limit: 240, lockOn: false });
  applyState();
})()`);
await sleep(500);

const rect = await b.evaluate(`(() => { const r = document.getElementById('phone').getBoundingClientRect(); return {x: r.x, y: r.y, w: r.width, h: r.height}; })()`);
if (Math.round(rect.w) !== 360 || Math.round(rect.h) !== 780) throw new Error('phone is ' + JSON.stringify(rect));
const raf2 = 'new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))';
async function capture(file, { t } = {}) {
  await b.evaluate(`(() => { ${t === undefined ? '' : `motionT = ${t};`} dirty = true; })()`);
  await b.evaluate(raf2);
  const { data } = await b.send('Page.captureScreenshot', { format: 'png', clip: { x: rect.x, y: rect.y, width: 360, height: 780, scale: 1 } });
  writeFileSync(file, Buffer.from(data, 'base64'));
}
const set = s => b.evaluate(`(() => { Object.assign(S, ${JSON.stringify(s)}); applyState(); })()`);
const py = (...a) => execFileSync(PY[0], [PY[1], ...a], { stdio: 'inherit' });
const ffmpeg = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { stdio: 'inherit' });

// weather: 2.4 s at 15 fps, plus 6 frames that demo_frames.py cross-fades into the start (a seamless loop)
// V0.0.1: six of the seven are the app's own renderer, pre-rendered into the bench's sheets (bench-<kind>.webp);
// the storm stays the bench's own renderer.
const sheet = name => ({ frames: { name, n: 42, fps: 15, t0: 10 } });
const WEATHER = {
  sunny: { ...sheet('sunny'), label: 'FAIR', cloud: 0.4, tempC: 24 },
  windy: { ...sheet('windy'), label: 'PARTLY CLOUDY', cloud: 0.55, tempC: 16 },
  fog: { ...sheet('fog'), label: 'FOG', cloud: 0.3, tempC: 6 },
  rain: { ...sheet('rain'), label: 'RAIN', cloud: 0.85, precip: 0.6, tempC: 14 },
  thunder: { precip: 0.8, thunder: 1, tempC: 18 },
  snow: { ...sheet('snow'), label: 'SNOW', cloud: 0.8, precip: 0.6, snow: true, tempC: -6 },
  smog: { ...sheet('smog'), label: 'SMOG', cloud: 0.15, tempC: 12 },
};
for (const [name, s] of Object.entries(WEATHER)) {
  await set({ cloud: 0.25, precip: 0, snow: false, thunder: 0, frames: null, label: null, tempC: 22, ...s });
  if (s.frames) await b.evaluate(`skySheet(${JSON.stringify(s.frames.name)}).decode().then(() => true)`);
  const dir = `${FRAMES}/weather-${name}`;
  mkdirSync(dir);
  for (let i = 0; i < 42; i++) await capture(`${dir}/${String(i).padStart(3, '0')}.png`, { t: 10 + i / 15 });
  py('loop', dir, '36', '6');
  ffmpeg('-framerate', '15', '-i', `${dir}/loop/%03d.png`, '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '24',
    '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart', `${OUT}/weather-${name}.mp4`);
  console.log('weather', name);
}
await set({ cloud: 0.25, precip: 0, snow: false, thunder: 0, frames: null, label: null, tempC: 22 });

// time of day: minutes 0 ... 1400, every 40
mkdirSync(`${FRAMES}/time`);
for (let i = 0; i < 36; i++) { await set({ minutes: i * 40 }); await capture(`${FRAMES}/time/${String(i).padStart(3, '0')}.png`, { t: 10 }); }
py('strip', `${FRAMES}/time`, `${OUT}/time.webp`, '6');
await set({ minutes: 720 });

// palettes, light and dark
for (const p of ['gb', 'amber', 'c64', 'mono', 'plasma'])
  for (const theme of ['light', 'dark']) {
    await set({ palChoice: p, theme });
    await capture(`${FRAMES}/palette-${p}-${theme}.png`, { t: 10 });
    py('still', `${FRAMES}/palette-${p}-${theme}.png`, `${OUT}/palette-${p}-${theme}.webp`);
  }
await set({ palChoice: 'auto', theme: 'time' });

// the default home screen, and the screen-time ramp drawn over it
await capture(`${FRAMES}/home.png`, { t: 10 });
py('still', `${FRAMES}/home.png`, `${OUT}/home.webp`);
py('limit', `${FRAMES}/home.png`, `${OUT}/limit.webp`, '240');
console.log(b.log.length ? b.log.join('\n') : 'recorded without errors');
b.close();
