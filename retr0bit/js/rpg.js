// Machine 1: a little pixel town. The hero walks to a door for each stop of the tour and a
// dialogue box types that stop's text. The text itself lives in the page (the section's <p>),
// so screen readers and search engines get it whole; the typing is decoration.

// ---- the town: 40 x 15 tiles, one character each ----------------------------------------
//   ',' grass  '.' road  'f' flowers  '#' fence  'T' tree  '~' water  'w' water's edge  'b' bush
//   H house  W workshop  A arcade hall  G town gate (buildings fill their whole block)
// The road runs across the upper half: the dialogue box covers the bottom third of the screen.
const BUILDINGS = { H: [3, 5, 3], W: [12, 5, 3], A: [22, 5, 4], G: [34, 5, 3] };   // x, y, width (3 tall)
function buildTown() {
  const w = 40, h = 15, rows = Array.from({ length: h }, () => Array(w).fill(','));
  const put = (x, y, ch, cw = 1, ch2 = 1) => { for (let j = 0; j < ch2; j++) for (let i = 0; i < cw; i++) rows[y + j][x + i] = ch; };
  put(0, 0, 'T', w); put(0, h - 1, 'T', w); put(0, 0, 'T', 1, h); put(w - 1, 0, 'T', 1, h);
  put(1, 8, '.', w - 2);                                               // the road
  for (const [ch, [x, y, bw]] of Object.entries(BUILDINGS)) put(x, y, ch, bw, 3);
  put(29, 11, 'w', 5); put(29, 12, '~', 5, 2);                         // the pond
  put(30, 7, '#', 4); put(37, 7, '#', 2); put(2, 9, '#', 6);           // fences
  [[8, 2], [17, 1], [19, 3], [36, 2], [9, 11], [20, 12], [26, 11], [14, 3], [3, 2], [24, 2]].forEach(([x, y]) => put(x, y, 'T'));
  [[7, 6], [16, 6], [27, 6], [11, 9], [33, 10]].forEach(([x, y]) => put(x, y, 'b'));
  [[5, 3], [6, 4], [11, 2], [23, 3], [28, 1], [12, 10], [13, 12], [22, 10], [35, 12], [17, 4]].forEach(([x, y]) => put(x, y, 'f'));
  return { w, h, tiles: rows.map(r => r.join('')) };
}
export const TOWN = { ...buildTown(), doors: { home: [4, 8], workshop: [13, 8], hall: [24, 8], gate: [35, 8] } };

const WALKABLE = new Set(['.', ',']);

/** Breadth-first over walkable tiles, 4 neighbours; both ends included. [] when unreachable. */
export function pathBetween(town, from, to) {
  const key = ([x, y]) => y * town.w + x;
  const prev = new Map([[key(from), null]]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift();
    if (cur[0] === to[0] && cur[1] === to[1]) {
      const path = [];
      for (let c = cur; c; c = prev.get(key(c))) path.unshift(c);
      return path;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = [cur[0] + dx, cur[1] + dy];
      if (n[0] < 0 || n[1] < 0 || n[0] >= town.w || n[1] >= town.h || prev.has(key(n))) continue;
      if (!WALKABLE.has(town.tiles[n[1]][n[0]])) continue;
      prev.set(key(n), cur);
      queue.push(n);
    }
  }
  return [];
}

/** Word-wraps `text` to `cols` and groups the lines into pages of `rows` ('\n' between lines).
 *  A word is split only when it is longer than a whole line. */
export function paginate(text, cols, rows) {
  const lines = [];
  let line = '';
  for (let word of text.split(/\s+/).filter(Boolean)) {
    while (word.length > cols) {
      if (line) { lines.push(line); line = ''; }
      lines.push(word.slice(0, cols));
      word = word.slice(cols);
    }
    if (!word) continue;
    if (!line) line = word;
    else if (line.length + 1 + word.length <= cols) line += ' ' + word;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  const pages = [];
  for (let i = 0; i < lines.length; i += rows) pages.push(lines.slice(i, i + rows).join('\n'));
  return pages;
}

// ---- drawing --------------------------------------------------------------------------
const T = 16, VIEW_W = 320, VIEW_H = 240;
const TILE = { ',': 0, f: 2, '.': 3, '#': 4, T: 5, '~': 6, w: 7, b: 8 };
const SPRITE = { H: [0, 16, 48, 48], W: [48, 16, 48, 48], A: [96, 16, 64, 48], G: [160, 16, 48, 48] };
const DIR = { down: 0, left: 1, right: 2, up: 3 };
const TILES_PER_S = 8, CHARS_PER_S = 45, PAGE_PAUSE_MS = 1400;

/** Where the hero is `t` tiles into `path`. rAF can stamp a frame a moment before the walk began,
 *  so t below 0 stands at the start. */
export function walkPose(path, t) {
  t = Math.max(0, t);
  const i = Math.min(path.length - 1, Math.floor(t));
  const a = path[i], b = path[Math.min(path.length - 1, i + 1)], f = Math.min(1, t - i);
  const dir = b[0] > a[0] ? 'right' : b[0] < a[0] ? 'left' : b[1] > a[1] ? 'down' : b[1] < a[1] ? 'up' : null;
  return { pos: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], tile: [...a], dir,
    frame: [1, 0, 2, 0][Math.floor(t * 2) % 4], done: i >= path.length - 1 };
}

export function createRpg(canvas, { town = TOWN, art, dialog, sound, reducedMotion = false }) {
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;

  // the map never changes: draw it once into its own canvas
  const map = document.createElement('canvas');
  map.width = town.w * T;
  map.height = town.h * T;
  const m = map.getContext('2d');
  town.tiles.forEach((row, y) => [...row].forEach((ch, x) => {
    const t = ch === ',' ? ((x * 7 + y * 13) % 5 === 0 ? 1 : 0) : TILE[ch] ?? 0;
    if (SPRITE[ch] || ch === 'f' || ch === '#' || ch === 'T' || ch === 'b') m.drawImage(art.tiles, 0, 0, T, T, x * T, y * T, T, T);
    if (!SPRITE[ch]) m.drawImage(art.tiles, t * T, 0, T, T, x * T, y * T, T, T);
  }));
  for (const [ch, [x, y]] of Object.entries(BUILDINGS)) {
    const [sx, sy, sw, sh] = SPRITE[ch];
    m.drawImage(art.tiles, sx, sy, sw, sh, x * T, y * T, sw, sh);
  }

  // the dialogue box: the typed copy is decoration; the whole text is in a polite live region
  dialog.classList.add('rpg-dialog');
  dialog.innerHTML = '<span class="typed" aria-hidden="true"></span><span class="vh" aria-live="polite"></span>';
  const typed = dialog.querySelector('.typed'), live = dialog.querySelector('.vh');

  let stop = 'home', tile = [...town.doors.home], pos = [...tile], dir = 'down', frame = 0;
  let path = [], seg = 0, walkStart = 0, raf = 0, done = Promise.resolve(), cancel = () => {};

  function draw() {
    const camX = Math.max(0, Math.min(town.w * T - VIEW_W, Math.round(pos[0] * T + T / 2 - VIEW_W / 2)));
    g.drawImage(map, camX, 0, VIEW_W, VIEW_H, 0, 0, VIEW_W, VIEW_H);
    const hx = Math.round(pos[0] * T) - camX, hy = Math.round(pos[1] * T) - 8;
    g.fillStyle = 'rgba(0,0,0,.25)';
    g.fillRect(hx + 3, hy + 21, 10, 3);
    g.drawImage(art.hero, frame * 16, DIR[dir] * 24, 16, 24, hx, hy, 16, 24);
  }

  function walk(to) {
    path = pathBetween(town, tile, to);
    if (path.length < 2 || reducedMotion) {
      tile = [...to]; pos = [...to]; frame = 0; draw();
      return Promise.resolve();
    }
    return new Promise(resolve => {
      walkStart = performance.now();
      let stepped = 0;
      const tick = now => {
        const t = Math.max(0, (now - walkStart) / 1000 * TILES_PER_S);
        const p = walkPose(path, t);
        pos = p.pos; tile = p.tile; frame = p.frame;
        if (p.dir) dir = p.dir;
        if (Math.floor(t / 2) > stepped) { stepped = Math.floor(t / 2); sound?.play('step'); }
        if (p.done) {
          tile = [...path.at(-1)]; pos = [...tile]; frame = 0; dir = 'up'; draw(); raf = 0; resolve();
          return;
        }
        draw();
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      cancel = () => { cancelAnimationFrame(raf); raf = 0; resolve(); };
    });
  }

  function measure(text) {
    // the text's own average letter width (Silkscreen's letters vary: M and W are wide)
    const probe = document.createElement('span');
    probe.textContent = text;
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre';
    typed.append(probe);
    const cw = probe.offsetWidth / text.length || 14;   // layout px: the screen itself may be transformed
    probe.remove();
    const cs = getComputedStyle(dialog);
    const lh = parseFloat(cs.lineHeight) || 30;
    const w = dialog.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const h = parseFloat(cs.minHeight) || dialog.clientHeight;
    return { cols: Math.max(12, Math.floor(w / cw)), rows: Math.max(2, Math.floor((h - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / lh)) };
  }

  function say(text, token) {
    live.textContent = text;
    if (reducedMotion) { typed.textContent = text; return Promise.resolve(); }
    const { cols, rows } = measure(text);
    const pages = paginate(text, cols, rows);
    return new Promise(resolve => {
      let p = 0, n = 0, last = performance.now(), wait = 0;
      const tick = now => {
        if (token !== sayToken) return resolve();
        if (wait) { if (now < wait) return void requestAnimationFrame(tick); wait = 0; p++; n = 0; }
        const page = pages[p];
        n = Math.min(page.length, n + Math.max(0, now - last) / 1000 * CHARS_PER_S);
        last = now;
        const shown = page.slice(0, Math.floor(n));
        if (shown.length !== typed.textContent.length) {
          if (shown.length % 2 === 0 && /\S/.test(shown.at(-1) || '')) sound?.play('blip');
          typed.textContent = shown;
        }
        if (n >= page.length) {
          if (p === pages.length - 1) { typed.textContent = page; return resolve(); }
          wait = now + PAGE_PAUSE_MS;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  let sayToken = 0;
  draw();
  return {
    /** Walks the hero to `next`'s door (or puts him there, with instant), then types its text. */
    show(next, { instant = false } = {}) {
      cancel();
      stop = next;
      const token = ++sayToken;
      typed.textContent = '';
      const text = (dialog.closest('section')?.querySelector('p')?.textContent || '').trim().replace(/\s+/g, ' ');
      const to = town.doors[next];
      const arrived = instant ? (tile = [...to], pos = [...to], frame = 0, dir = 'up', draw(), Promise.resolve()) : walk(to);
      done = arrived.then(() => (token === sayToken ? say(text, token) : undefined));
      return done;
    },
    current: () => stop,
    dispose() { cancel(); sayToken++; },
  };
}
