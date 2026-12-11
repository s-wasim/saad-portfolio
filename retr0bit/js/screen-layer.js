// A machine's screen is real HTML (sharp text, real video), laid over the 3D screen: the section
// is an 800 x 600 box, and a projective CSS transform puts its corners on the screen's corners.
// On phones (flat mode) the same section simply fills the viewport.

/** CSS matrix3d mapping the box (0,0)-(w,h) onto quad [top-left, top-right, bottom-right,
 *  bottom-left] (CSS px), with transform-origin 0 0. */
export function quadToMatrix3d(w, h, quad) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = quad;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let g = 0, k = 0;
  if (Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) {
    const det = dx1 * dy2 - dx2 * dy1;
    g = (dx3 * dy2 - dx2 * dy3) / det;
    k = (dx1 * dy3 - dx3 * dy1) / det;
  }
  // unit square -> quad: X = (a u + b v + c) / (g u + k v + 1), the same for Y; then u = x / w, v = y / h
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, c = x0;
  const d = y1 - y0 + g * y1, e = y3 - y0 + k * y3, f = y0;
  const m = [a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, c, f, 0, 1];
  return `matrix3d(${m.map(v => +v.toPrecision(12)).join(', ')})`;
}

/** Shows one section at a time. Every other section is hidden and inert, so Tab never lands
 *  in a screen you can't see. */
export function createScreenLayer(sections, { quad, mode }) {
  let active = null, stop = null;
  const off = el => { el.hidden = true; el.inert = true; el.classList.remove('crt-on'); };
  sections.forEach(off);
  const update = () => {
    if (!active) return;
    if (mode() === 'flat') { active.style.transform = ''; return; }
    const q = quad(stop);
    if (q) active.style.transform = quadToMatrix3d(800, 600, q);
  };
  return {
    show(stepId, s) {
      const el = sections.get(stepId) || null;
      if (active && active !== el) off(active);
      active = el;
      stop = s;
      if (el) { el.hidden = false; el.inert = false; }
      update();
    },
    hide() { if (active) off(active); active = null; },
    /** Every screen back in the page, as the stacked fallback reads it. */
    release() {
      sections.forEach(el => { el.hidden = false; el.inert = false; el.style.transform = ''; el.classList.remove('crt-on'); });
      active = null;
    },
    update,
    active: () => active,
  };
}
