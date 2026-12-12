// The arcade's machines, in walk order. Adding an app = adding an entry here
// (plus its cabinet in the Blender scene and its section in index.html).
export const PLAY_LAUNCHER = 'https://play.google.com/store/apps/details?id=com.retr0bit.minretrolauncher';

export const MACHINES = [
  { id: 'retr0bit', slug: null, title: 'Retr0Bit', kind: 'rpg', stop: 'm1',
    screens: ['home', 'workshop', 'hall', 'gate'] },
  { id: 'minimal-retro-launcher', slug: 'minimal-retro-launcher', title: 'Minimal Retro Launcher', kind: 'launcher',
    stop: 'm2', screens: ['video', 'weather', 'time', 'palette', 'drawer', 'limit', 'play'], play: PLAY_LAUNCHER },
  { id: 'coming-soon', slug: null, title: 'Coming soon', kind: 'dark', stop: 'm3', screens: ['note'] },
];
