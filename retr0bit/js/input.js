// Turns wheel, trackpad, keys and swipes into single steps (+1 / -1).
//
// The hard case is a macOS trackpad or Magic Mouse: after the fingers lift it keeps
// sending momentum events every ~16 ms for a second or more, so "wait for a pause"
// never ends. Momentum only ever slows down, so a delta that suddenly rises is a new
// swipe (the /services fix, commit bbcd3bc).
const KEYS = { ArrowDown: 1, PageDown: 1, ' ': 1, ArrowUp: -1, PageUp: -1 };

export function createGate({ threshold = 40, quietMs = 180, dwellMs = 250, cooldownMs = 650 } = {}) {
  let armed = false, acc = 0, prevDy = 0, lastWheelT = -Infinity, lastFireT = -Infinity;
  const fire = (dir, t) => { lastFireT = t; return dir; };
  return {
    feed(e) {
      if (e.kind === 'wheel') {
        const { dy, t } = e;
        if (t - lastWheelT > quietMs) { armed = true; acc = 0; }
        else if (t - lastFireT >= dwellMs && Math.abs(dy) >= 8 && Math.abs(dy) > 1.5 * Math.abs(prevDy)) {
          armed = true; acc = 0;
        }
        prevDy = dy;
        lastWheelT = t;
        if (!armed || t - lastFireT < cooldownMs) return 0;
        acc += dy;
        if (Math.abs(acc) < threshold) return 0;
        armed = false;
        return fire(Math.sign(acc), t);
      }
      if (e.t - lastFireT < cooldownMs) return 0;
      if (e.kind === 'key') return KEYS[e.key] ? fire(KEYS[e.key], e.t) : 0;
      if (e.kind === 'swipe') return Math.abs(e.dy) >= 50 ? fire(Math.sign(e.dy), e.t) : 0;
      return 0;
    },
  };
}

const TYPING = new Set(['INPUT', 'SELECT', 'TEXTAREA']);
const PRESSABLE = new Set(['BUTTON', 'A']);

/** Listens on `target` (normally window) and calls onStep(+1 | -1). Returns an unbind function.
 *  Keys are left alone inside form fields (sliders use the arrows), and Space is left to
 *  buttons and links (it presses them). Touches that start on a form field never step. */
export function bindInput(target, gate, onStep) {
  const now = () => performance.now();
  const step = dir => { if (dir) onStep(dir); };
  const onWheel = e => {
    e.preventDefault();
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
    step(gate.feed({ kind: 'wheel', dy, t: now() }));
  };
  const onKey = e => {
    const tag = e.target && e.target.tagName;
    if (TYPING.has(tag) || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === ' ' && PRESSABLE.has(tag)) return;
    if (!(e.key in KEYS)) return;
    e.preventDefault();
    step(gate.feed({ kind: 'key', key: e.key, t: now() }));
  };
  let start = null;
  const onTouchStart = e => {
    const tag = e.target && e.target.tagName;
    start = TYPING.has(tag) || e.touches.length > 1 ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = e => {
    if (!start) return;
    const t = e.changedTouches[0], dx = start.x - t.clientX, dy = start.y - t.clientY;
    start = null;
    if (Math.abs(dy) > Math.abs(dx)) step(gate.feed({ kind: 'swipe', dy, t: now() }));
  };
  target.addEventListener('wheel', onWheel, { passive: false });
  target.addEventListener('keydown', onKey);
  target.addEventListener('touchstart', onTouchStart, { passive: true });
  target.addEventListener('touchend', onTouchEnd, { passive: true });
  return () => {
    target.removeEventListener('wheel', onWheel);
    target.removeEventListener('keydown', onKey);
    target.removeEventListener('touchstart', onTouchStart);
    target.removeEventListener('touchend', onTouchEnd);
  };
}
