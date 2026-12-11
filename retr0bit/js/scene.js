// The arcade in 3D: loads the Blender-built GLBs (lighting baked into lightmaps), turns their
// materials into cheap unlit-plus-lightmap ones, and moves the camera between stops.
// The contract with the GLBs is documented in tools/retr0bit/blender/build_arcade.py.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const DRACO = 'https://cdn.jsdelivr.net/npm/three@0.158.0/examples/jsm/libs/draco/gltf/';
const LM_GAIN = 1.0;          // overall brightness of the baked light (tuned against mockup v3)
const DOOR_OPEN = 1.45;       // radians, inward
const LOGO = { zero: '#ff3d8b' };
const FOV = 55;

const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const bezier = (a, c, b, t) => a.clone().multiplyScalar((1 - t) ** 2).add(c.clone().multiplyScalar(2 * (1 - t) * t)).add(b.clone().multiplyScalar(t * t));

function webglOK(canvas) {
  try { return !!(canvas.getContext('webgl2') || canvas.getContext('webgl')); } catch { return false; }
}

export async function createArcade(canvas, { base = '/retr0bit/assets/', phone = false, reducedMotion = false, timeoutMs = 12000,
  interiorTimeoutMs = 30000 } = {}) {
  if (!window.WebGLRenderingContext || !webglOK(document.createElement('canvas'))) throw new Error('no WebGL');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0a0716');
  scene.fog = new THREE.FogExp2('#120a1c', 0.045);
  // mockup v3's fill light. A bake can't reproduce it (it reaches through walls), and on the
  // lightmapped Lambert materials it costs a couple of instructions per pixel.
  scene.add(new THREE.HemisphereLight('#4a3c70', '#1c120a', 0.8));
  const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.05, 80);

  let composer = null, bloom = null;
  if (!phone) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.3, 1.15);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }
  const size = () => {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    const pr = Math.min(devicePixelRatio || 1, phone ? 1 : 1.5);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    if (composer) { composer.setPixelRatio(pr); composer.setSize(w, h); }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  size();
  addEventListener('resize', size);

  // ---- textures and materials ----
  const texLoader = new THREE.TextureLoader();
  const texCache = new Map();
  // GLB meshes use glTF UVs (flipY false); the logo planes are three PlaneGeometry (flipY true)
  const tex = (name, flipY = false) => {
    const key = name + (flipY ? ':f' : '');
    if (!texCache.has(key)) {
      const t = texLoader.load(base + 'tex/' + name + '.png');
      t.colorSpace = THREE.SRGBColorSpace;
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.flipY = flipY;
      texCache.set(key, t);
    }
    return texCache.get(key);
  };
  const lmCache = new Map();
  const lightmap = path => {
    if (!lmCache.has(path)) {
      const t = texLoader.load(base + path);
      t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = false;
      t.channel = 1;
      lmCache.set(path, t);
    }
    return lmCache.get(path);
  };
  const glows = new Map();          // material name -> {mat, base colour}
  const convert = (mesh, lm, lmScale) => {
    const swap = m => {
      const n = m.name || '';
      const x = m.userData || {};
      if (n.startsWith('glow_')) {
        const c = new THREE.Color(x.color || '#ffffff');
        const mat = new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(x.boost ?? 1), map: x.tex ? tex(x.tex) : null });
        mat.name = n;
        glows.set(n, { mat, color: c, boost: x.boost ?? 1 });
        return mat;
      }
      if (n.startsWith('glass')) {
        // the door has a pane facing each way, so one side each is enough. Lit glass at night is
        // nearly clear, so it is drawn dim (unlit at full colour it reads as frosted)
        return new THREE.MeshBasicMaterial({ color: new THREE.Color('#cfe6ff').multiplyScalar(0.2), transparent: true,
          opacity: 0.14, depthWrite: false });
      }
      const map = n.startsWith('px_') ? tex(n.slice(3)) : null;
      // only the doors are unbaked (they move): lit, roughly, by the street lamp's warm light
      if (!lm) return new THREE.MeshBasicMaterial({ color: m.color.clone().multiply(new THREE.Color('#ffcf8a')).multiplyScalar(0.6), map, name: n });
      const mat = new THREE.MeshLambertMaterial({ color: map ? 0xffffff : m.color, map, lightMap: lm,
        lightMapIntensity: lmScale * Math.PI * LM_GAIN, name: n });
      if (n === 'px_facade') {
        mat.emissiveMap = tex('facade-glow');
        mat.emissive = new THREE.Color('#ffffff');
        mat.emissiveIntensity = 0.9;
      }
      return mat;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  };
  const prepare = root => {
    root.traverse(o => {
      if (!o.isMesh) return;
      let lm = null, scale = 1, p = o;
      while (p && !lm) { if (p.userData?.lightmap) { lm = lightmap(p.userData.lightmap); scale = p.userData.lightmap_scale ?? 1; } p = p.parent; }
      convert(o, lm, scale);
    });
  };

  // ---- loading ----
  const draco = new DRACOLoader().setDecoderPath(DRACO);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const load = url => new Promise((res, rej) => loader.load(url, res, undefined, rej));
  const timeout = ms => new Promise((_, rej) => setTimeout(() => rej(new Error('3D load timed out')), ms));
  const street = (await Promise.race([load(base + 'arcade-street.glb'), timeout(timeoutMs)])).scene;
  prepare(street);
  scene.add(street);
  // the room loads behind the street; if it fails or stalls, the page falls back (main.js listens on `interior`)
  const interiorP = Promise.race([load(base + 'arcade-interior.glb'), timeout(interiorTimeoutMs)])
    .then(g => { prepare(g.scene); scene.add(g.scene); onInterior(g.scene); return g.scene; });
  interiorP.catch(() => {});

  const node = name => scene.getObjectByName(name);
  const wpos = name => node(name).getWorldPosition(new THREE.Vector3());
  const stops = {};
  const addStop = (key, cam) => { stops[key] = { pos: wpos(cam), look: wpos(cam + '_look') }; };
  addStop('street', 'Cam_street');
  addStop('inside', 'Cam_inside');

  // the Retr0Bit logo, laid out as in mockup v3: three pixel planes, the 0 a little larger and
  // pulsing, with a halo ring behind it. `size` (the anchor's scale) is the height of the
  // mockup's 14 px text box; our textures are the 16 px cut, hence the 12/16.
  const logos = [];
  const logoSign = (anchorName) => {
    const anchor = node(anchorName);
    if (!anchor) return;
    const size = anchor.getWorldScale(new THREE.Vector3()).y;
    const g = new THREE.Group();
    anchor.getWorldPosition(g.position);
    scene.add(g);
    const parts = ['logo-retr', 'logo-0', 'logo-bit'].map(n => {
      const t = tex(n, true);
      const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.5, fog: false });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
      g.add(mesh);
      return { mesh, m, t };
    });
    const halo = new THREE.Mesh(new THREE.RingGeometry(size * 0.42, size * 0.62, 40),
      new THREE.MeshBasicMaterial({ color: LOGO.zero, transparent: true, opacity: 0.2, depthWrite: false, fog: false }));
    g.add(halo);
    const layout = () => {
      if (!parts.every(p => p.t.image)) return false;
      const unit = size / 14 * 12 / 16;
      const adv = parts.map(p => p.t.image.width * 1.12 * unit);
      let x = -adv.reduce((a, b) => a + b, 0) / 2;
      parts.forEach((p, i) => {
        const sc = i === 1 ? 1.18 : 1;
        p.mesh.scale.set(p.t.image.width * unit * sc, p.t.image.height * unit * sc, 1);
        p.mesh.position.set(x + adv[i] / 2, i === 1 ? -0.02 * size : 0, 0.002);
        x += adv[i];
      });
      halo.position.set(parts[1].mesh.position.x, parts[1].mesh.position.y, -0.001);
      return true;
    };
    logos.push({ parts, halo, layout, ready: false, phase: logos.length ? 0 : 1.7 });
  };
  logoSign('Logo_Front');

  // ---- doors ----
  const doorNodes = [['Door_L', 1], ['Door_R', -1]].map(([n, s]) => ({ node: node(n), s, base: node(n).quaternion.clone() }));
  let doorT = 0, doorFrom = 0, doorTo = 0, doorStart = 0, doorDur = 1200, doorDone = null;
  const applyDoors = () => doorNodes.forEach(d => {
    d.node.quaternion.copy(d.base).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), d.s * DOOR_OPEN * ease(doorT)));
  });

  // ---- interior bits, once loaded ----
  const screens = {};
  function onInterior() {
    for (const n of [1, 2, 3]) {
      addStop('m' + n, 'Cam_m' + n);
      screens['m' + n] = node('Screen_' + n);
    }
    addStop('mid', 'Cam_mid');
    logoSign('Logo_Back');
    for (const n of [1, 2, 3]) setPower('m' + n, false);
    if (!phone && !reducedMotion) addDust();
  }

  // ---- desktop extras: dust drifting in the lamp light, and the string lights twinkling ----
  const DUST = 140, ROOM = { x: 3.6, y0: 0.3, y1: 2.8, z0: -12.2, z1: -1.4 };
  let dust = null;
  function addDust() {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const g = c.getContext('2d'), r = g.createRadialGradient(8, 8, 0, 8, 8, 8);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.5, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 16, 16);
    const pos = new Float32Array(DUST * 3), seed = new Float32Array(DUST);
    for (let i = 0; i < DUST; i++) {
      pos[i * 3] = (Math.random() * 2 - 1) * ROOM.x;
      pos[i * 3 + 1] = ROOM.y0 + Math.random() * (ROOM.y1 - ROOM.y0);
      pos[i * 3 + 2] = ROOM.z0 + Math.random() * (ROOM.z1 - ROOM.z0);
      seed[i] = Math.random() * 100;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ size: 0.022, map: new THREE.CanvasTexture(c), color: '#ffd9a8', transparent: true,
      opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
    dust = new THREE.Points(geo, mat);
    dust.name = 'dust';
    dust.userData.seed = seed;
    scene.add(dust);
  }
  function drift(dt, t) {
    if (!dust) return;
    const p = dust.geometry.attributes.position, a = p.array, seed = dust.userData.seed;
    for (let i = 0; i < DUST; i++) {
      const k = seed[i];
      a[i * 3] += Math.sin(t * 0.21 + k) * 0.018 * dt;
      a[i * 3 + 1] += (Math.sin(t * 0.17 + k * 1.3) * 0.012 - 0.004) * dt;
      a[i * 3 + 2] += Math.cos(t * 0.19 + k * 0.7) * 0.018 * dt;
      if (a[i * 3 + 1] < ROOM.y0) a[i * 3 + 1] = ROOM.y1;        // settles, and is stirred up again
    }
    p.needsUpdate = true;
    for (let i = 0; i < 5; i++) {                                  // string lights: each colour on its own slow breath
      const g = glows.get('glow_bulb_' + i);
      if (g) g.mat.color.copy(g.color).multiplyScalar(g.boost * (0.88 + 0.12 * Math.sin(t * 0.8 + i * 1.7)));
    }
  }

  // ---- the camera ----
  const cam = { pos: stops.street.pos.clone(), look: stops.street.look.clone() };
  let at = 'street', flight = null, fading = false, sway = { x: 0, y: 0, tx: 0, ty: 0 };
  const interiorStops = new Set(['inside', 'm1', 'm2', 'm3', 'mid']);
  const controlFor = (from, to) => {
    if (from === to) return null;
    if (from === 'street' || to === 'street') {
      const other = from === 'street' ? to : from;
      return other === 'inside' || other === 'm1' ? null : stops.inside;
    }
    return stops.mid;   // machine to machine, machine to inside: round through the middle of the room
  };
  async function goTo(stop, { instant = false, duration = 2.2 } = {}) {
    if (interiorStops.has(stop)) await interiorP;
    const target = stops[stop];
    if (!target) throw new Error('no stop ' + stop);
    if (flight) flight.resolve();
    if (instant) {
      cam.pos.copy(target.pos); cam.look.copy(target.look); at = stop; flight = null;
      return;
    }
    if (reducedMotion) {
      fading = true;
      canvas.style.transition = 'opacity 140ms';
      canvas.style.opacity = '0';
      await new Promise(r => setTimeout(r, 150));
      cam.pos.copy(target.pos); cam.look.copy(target.look); at = stop;
      canvas.style.opacity = '1';
      await new Promise(r => setTimeout(r, 150));
      fading = false;
      return;
    }
    return new Promise(resolve => {
      flight = { from: { pos: cam.pos.clone(), look: cam.look.clone() }, to: target, ctrl: controlFor(at, stop),
        start: performance.now(), dur: duration * 1000, stop, resolve };
    });
  }

  // ---- powers and lights on the machines ----
  const powered = {};
  function setPower(stop, on) {
    powered[stop] = on;
    const g = glows.get('glow_screen_' + stop.slice(1));
    if (g) g.mat.color.copy(g.color).multiplyScalar(on ? g.boost : 0.15);
  }
  const startLit = {};
  const setStartLit = (stop, on) => { startLit[stop] = on; };

  function screenQuad(stop) {
    const s = screens[stop];
    if (!s) return null;
    s.updateWorldMatrix(true, false);
    const bb = s.geometry.boundingBox || (s.geometry.computeBoundingBox(), s.geometry.boundingBox);
    const { min, max } = bb;
    // the screen leans back: its top edge is the far one (smaller z)
    const corners = [[min.x, max.y, min.z], [max.x, max.y, min.z], [max.x, min.y, max.z], [min.x, min.y, max.z]];
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    return corners.map(c => {
      const v = new THREE.Vector3(...c).applyMatrix4(s.matrixWorld).project(camera);
      return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h];
    });
  }

  // ---- the loop ----
  let paused = false, last = performance.now();
  const frameFns = [];
  const lookAt = new THREE.Vector3();
  function tick(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (flight) {
      const t = Math.min(1, (now - flight.start) / flight.dur), e = ease(t);
      if (flight.ctrl) {
        cam.pos.copy(bezier(flight.from.pos, flight.ctrl.pos, flight.to.pos, e));
        cam.look.copy(bezier(flight.from.look, flight.ctrl.look, flight.to.look, e));
      } else {
        cam.pos.lerpVectors(flight.from.pos, flight.to.pos, e);
        cam.look.lerpVectors(flight.from.look, flight.to.look, e);
      }
      if (t >= 1) { at = flight.stop; const r = flight.resolve; flight = null; r(); }
    }
    if (doorT !== doorTo) {
      const t = Math.min(1, (now - doorStart) / doorDur);
      doorT = doorFrom + (doorTo - doorFrom) * t;
      if (t >= 1) { doorT = doorTo; if (doorDone) { const r = doorDone; doorDone = null; r(); } }
      applyDoors();
    }
    // mouse-look: wider standing back, gentle at a machine; none on phones or with reduced motion
    const k = at.startsWith('m') && !flight ? 0.25 : 1;
    sway.x += (sway.tx * k - sway.x) * Math.min(1, dt * 4);
    sway.y += (sway.ty * k - sway.y) * Math.min(1, dt * 4);
    const idle = reducedMotion || phone ? 0 : 0.02 * Math.sin(now / 2400);
    camera.position.copy(cam.pos);
    camera.position.y += idle * 0.5;
    const dir = cam.look.clone().sub(cam.pos);
    const yaw = -sway.x * 0.11, pitch = -sway.y * 0.06;
    dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    dir.applyAxisAngle(side, pitch);
    lookAt.copy(camera.position).add(dir);
    camera.lookAt(lookAt);

    for (const l of logos) {
      if (!l.ready) l.ready = l.layout();
      // the mockup's pulse, with its rare flicker
      const p = 0.8 + 0.2 * Math.sin(now / 1000 * 3.1 + l.phase) + (!reducedMotion && Math.random() < 0.02 ? -0.4 : 0);
      l.parts[1].m.color.setScalar(1.35 * p);
      l.halo.material.opacity = 0.18 + 0.1 * p;
    }
    for (const [stop, on] of Object.entries(startLit)) {
      const g = glows.get('glow_start_' + stop.slice(1));
      if (g) g.mat.color.copy(g.color).multiplyScalar(on ? (Math.sin(now / 1000 * 5) > 0 ? 1.3 : 0.5) : 0.6);
    }
    drift(dt, now / 1000);
    frameFns.forEach(fn => fn(now));
  }
  function renderNow() { tick(performance.now()); composer ? composer.render() : renderer.render(scene, camera); }
  renderer.setAnimationLoop(now => { if (!paused) renderNow(); else last = now; });

  return {
    goTo,
    interior: interiorP,
    setDoors(open, { instant = false } = {}) {
      doorFrom = doorT; doorTo = open ? 1 : 0;
      if (instant) { doorT = doorTo; applyDoors(); return Promise.resolve(); }
      doorStart = performance.now();
      doorDur = reducedMotion ? 200 : 1200 * Math.abs(doorTo - doorFrom) || 1;
      return new Promise(r => { doorDone = r; if (doorT === doorTo) r(); });
    },
    doors: () => doorT,
    setPower, setStartLit, screenQuad,
    isOn: stop => !!powered[stop],
    look(nx, ny) { if (!phone && !reducedMotion) { sway.tx = nx; sway.ty = ny; } },
    pause() { paused = true; },
    resume() { paused = false; },
    paused: () => paused,
    onFrame: fn => frameFns.push(fn),
    interiorReady: () => interiorP.then(() => undefined),
    at: () => at,
    moving: () => !!flight || fading,
    renderNow,
    bloom,
    camera, scene, renderer,
  };
}
