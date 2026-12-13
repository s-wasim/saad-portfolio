// The scroll helper. Visitors didn't know the arcade moves on as you scroll, so after landing on any
// section it waits HINT_MS, then shows a prompt where CLICK TO ENTER sat, dressed the same, saying
// how to go on. It goes the moment the visitor moves, and comes back HINT_MS after the next landing.
export const HINT_MS = 500;

/** The words: a finger swipes the walk on, a mouse or trackpad scrolls it. */
export const hintText = touch => (touch ? 'SWIPE UP' : 'SCROLL ON');

/** Shows `el` (class `on`) HINT_MS after arm(); hide() takes it away and cancels a pending show. */
export function createHint(el, { delay = HINT_MS, timers = globalThis, onChange = () => {} } = {}) {
  let t = 0;
  const off = () => { timers.clearTimeout(t); t = 0; el.classList.remove('on'); };
  return {
    arm() {
      off();
      onChange('arm');
      t = timers.setTimeout(() => { t = 0; el.classList.add('on'); onChange('show'); }, delay);
    },
    hide() { off(); onChange('hide'); },
    shown: () => el.classList.contains('on'),
  };
}
