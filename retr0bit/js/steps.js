// The walk as a list of steps, and a cursor over it that moves one step at a time.
const PREFIX = { rpg: 'rpg', launcher: 'launcher', dark: 'soon' };

export const stepIdFor = (machine, screen) => `${PREFIX[machine.kind]}-${screen}`;

/** street, then every screen of every machine in order. */
export function buildSteps(machines) {
  const steps = [{ id: 'street', machine: null, screen: null, stop: 'street' }];
  for (const m of machines)
    for (const screen of m.screens) steps.push({ id: stepIdFor(m, screen), machine: m.id, screen, stop: m.stop });
  return steps;
}

/** A cursor over `steps`. It stays locked at the street until the doors are opened, and
 *  refuses new moves while one is in flight (busy until settle()). */
export function createWalk(steps, startId = 'street') {
  let i = Math.max(0, steps.findIndex(s => s.id === startId));
  let open = i > 0;
  let busy = false;
  return {
    current: () => steps[i],
    unlock() { open = true; },
    unlocked: () => open,
    request(delta) {
      if (busy) return { blocked: 'busy' };
      const j = i + delta;
      if (j < 0) return { blocked: 'start' };
      if (j >= steps.length) return { blocked: 'end' };
      if (!open) return { blocked: 'doors' };
      i = j;
      busy = true;
      return { step: steps[i] };
    },
    settle() { busy = false; },
    jump(id) {
      const j = steps.findIndex(s => s.id === id);
      if (j < 0) throw new Error('no step ' + id);
      i = j;
      busy = false;
      if (j > 0) open = true;
      return steps[i];
    },
  };
}
