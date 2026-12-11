// Captures one stop of the arcade, with no page UI, as a still: the home page's door preview
// and the share card come from here.
//   node tools/retr0bit/capture.mjs <out.png> <width> <height> [stop=street]
// Runs the scene bench (tools/retr0bit/dev/scene.html) in headless Chrome at the given size.
import { writeFileSync } from 'node:fs';
import { launch, sleep, until } from './cdp.mjs';
import { serve } from './serve.mjs';

const [out, w, h, stop = 'street'] = process.argv.slice(2);
if (!out || !w || !h) { console.error('usage: capture.mjs <out.png> <width> <height> [stop]'); process.exit(2); }
const { server, port } = await serve(0);
const b = await launch(null, { width: +w, height: +h });
try {
  await b.goto(`http://127.0.0.1:${port}/tools/retr0bit/dev/scene.html?stop=${stop}`);
  if (!await until(() => b.evaluate('!!window.__arcade'), 90000)) throw new Error('the scene did not load');
  await until(() => b.evaluate(`window.__arcade.at() === '${stop}'`), 30000);
  await sleep(2500);                         // textures decoded, a few frames drawn
  const { data } = await b.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(out, Buffer.from(data, 'base64'));
  console.log('wrote', out, w + 'x' + h, b.log.length ? '\n' + b.log.join('\n') : '');
} finally { b.close(); server.close(); }
