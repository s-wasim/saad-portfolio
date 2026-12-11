// Addresses: /retr0bit/ is the street; /retr0bit/<app-slug>/ opens on that app's machine.
import { stepIdFor } from './steps.js';

export function startFromPath(pathname, machines) {
  const slug = pathname.replace(/index\.html$/, '').split('/').filter(Boolean)[1];
  const m = slug && machines.find(x => x.slug === slug);
  return m ? { stepId: stepIdFor(m, m.screens[0]), deepLink: true } : { stepId: 'street', deepLink: false };
}

export function pathForStep(step, machines) {
  const m = machines.find(x => x.id === step.machine);
  return m && m.slug ? `/retr0bit/${m.slug}/` : '/retr0bit/';
}
