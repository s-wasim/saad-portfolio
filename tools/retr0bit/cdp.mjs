// Headless Chrome over the DevTools protocol, with no npm dependency (adapted from ../build/cdp.mjs).
// WebGL runs on SwiftShader, so 3D renders the same on any machine, just slowly.
import { spawn } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';

export const findChrome = () => [
  process.env.CHROME,
  process.env.HOME + '/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
].find(p => p && existsSync(p));

export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function until(fn, ms = 10000, gap = 100) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const v = await fn(); if (v) return v; } catch { /* not yet */ }
    await sleep(gap);
  }
  return false;
}

let nextPort = 9400 + (process.pid % 300);

/** Opens `url`. opts: { width, height, mobile, args: [extra chrome flags], reducedMotion } */
export async function launch(url, { width = 1280, height = 800, mobile = false, args = [], reducedMotion = false } = {}) {
  const bin = findChrome();
  if (!bin) throw new Error('no Chrome found (set CHROME=/path/to/chrome)');
  const port = nextPort++;
  const dir = `/tmp/r0b-cdp-${process.pid}-${port}`;
  const chrome = spawn(bin, ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--mute-audio',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
    '--autoplay-policy=no-user-gesture-required', `--window-size=${width},${height}`,
    `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, ...args, 'about:blank'], { stdio: 'ignore' });
  let target = null;
  await until(async () => {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    return (target = list.find(t => t.type === 'page'));
  }, 20000);
  if (!target) { chrome.kill('SIGKILL'); throw new Error('Chrome never came up'); }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  const log = [], pending = new Map(), handlers = new Map();
  let id = 0;
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error')
      log.push('console: ' + m.params.args.map(a => a.value ?? a.description ?? '').join(' '));
    if (m.method === 'Runtime.exceptionThrown')
      log.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    if (m.method === 'Network.loadingFailed' && !m.params.canceled) log.push('network: ' + m.params.errorText);
    if (m.method && handlers.has(m.method)) handlers.get(m.method)(m.params);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      m.error ? p.rej(new Error(m.error.message)) : p.res(m.result);
    }
  });
  await new Promise(r => ws.addEventListener('open', r, { once: true }));
  const send = (method, params = {}) => new Promise((res, rej) => {
    const n = ++id;
    pending.set(n, { res, rej });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  const evaluate = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const resize = async (w, h, mob = w < 768) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: mob });
    if (mob) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    else await send('Emulation.setTouchEmulationEnabled', { enabled: false });
  };
  const screenshot = async () => Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
  const on = (method, fn) => handlers.set(method, fn);
  const close = () => {
    try { ws.close(); } catch { /* gone */ }
    chrome.kill('SIGKILL');
    setTimeout(() => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* busy */ } }, 500);
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');
  await resize(width, height, mobile);
  if (reducedMotion) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const goto = async u => {
    const loaded = new Promise(r => handlers.set('Page.loadEventFired', r));
    await send('Page.navigate', { url: u });
    await Promise.race([loaded, sleep(30000)]);
  };
  if (url) await goto(url);
  return { send, evaluate, resize, screenshot, on, close, log, goto };
}
