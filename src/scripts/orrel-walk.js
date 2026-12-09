// ORREL walk-through. A building in real materials, five rooms in a row, one project
// photo framed on the back wall of each. It draws itself in ink, then builds up from the
// ground in daylight. Scroll walks room to room, the sun moves through the day, drag looks
// around, and a click flies the camera into the photo before the project sheet opens.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { plaster, tiles, leafCluster, rug, worldUV } from './orrel-tex.js';
const TEX = '/work/orrel/tex/';

const W = 9, H = 4.2, H2 = 6.4, L = 11, N = 5, T = 0.25;
const DOOR = [1.3, 3.5, 2.6];
const PHOTO = { x: -2.1, y: 1.85, w: 3.6, h: 2.025 };
const PAPER = 0xe7e6e2, INK = 0x121212, RED = 0xb8321f;

export function startWalk({ canvas, projects, labels, onStop, onOpen, onHover }) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { return null; }
  if (!renderer.getContext()) return null;

  const mobile = matchMedia('(max-width: 760px)').matches;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.6 : 1.75));
  renderer.setClearColor(PAPER, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.localClippingEnabled = true;
  renderer.debug.checkShaderErrors = false; // the checks wait for each shader to finish compiling, which froze the page

  const scene = new THREE.Scene();
  const HAZE = 0xffffff;
  scene.fog = new THREE.Fog(HAZE, 40, 170);
  const camera = new THREE.PerspectiveCamera(mobile ? 60 : 46, 1, 0.1, 520);
  const sky = new Sky(); sky.scale.setScalar(560); scene.add(sky);
  const su = sky.material.uniforms; su.turbidity.value = 3.2; su.rayleigh.value = 0.9; su.mieCoefficient.value = 0.004; su.mieDirectionalG.value = 0.8;
  scene.environmentIntensity = 0.5; // the sky photo below lights the scene; the studio room is only a fallback
  // everything the first view needs loads under one manager; the intro waits for it, then for the shaders
  const ready = new THREE.LoadingManager();
  new HDRLoader(ready).load(TEX + 'sky.hdr', (hdr) => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(hdr).texture; pm.dispose();
    scene.background = hdr; scene.backgroundIntensity = 0.85; scene.backgroundRotation.set(0, 1.9, 0); scene.environmentRotation.set(0, 1.9, 0);
    sky.visible = false;
  }, undefined, () => { const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); });

  // ---------- the model builds up from the ground: one clipping plane for every surface ----------
  const build = new THREE.Plane(new THREE.Vector3(0, -1, 0), -0.3);
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, clippingPlanes: [build], clipShadows: true, ...o });
  // photos decode off the main thread (ImageBitmap); a plain <img> texture decodes during upload and stalls the page
  const bl = [true, false].map((flip) => new THREE.ImageBitmapLoader(ready).setOptions({ imageOrientation: flip ? 'flipY' : 'from-image', premultiplyAlpha: 'none' }));
  const tl = { load(url, flip = true) {
    const t = new THREE.Texture(); t.flipY = false;
    bl[flip ? 0 : 1].load(url, (bmp) => { t.image = bmp; t.needsUpdate = true; });
    return t;
  } };
  const ph = (id, color = true) => {
    const one = (k, srgb) => { const t = tl.load(TEX + id + '_' + k + '.webp'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    const o = { normalMap: one('nor'), roughnessMap: one('rough') }; if (color) o.map = one('diff', true); return o;
  };
  const PL = plaster();
  const TX = {
    plaster: { map: PL.map, ...ph('white_plaster_02', false) }, conc: ph('concrete_wall_008'), cfloor: ph('concrete_floor_02'), planks: ph('wood_floor'), oak: ph('oak_veneer_01'),
    stone: ph('stone_tiles_02'), bark: ph('bark_brown_02', false), basin: tiles(0xb9d2cf, 512, 6, 0x95aaa6),
  };
  const ns = (v) => new THREE.Vector2(v, v);
  const tm = (t, o = {}) => mat(0xffffff, { roughness: 1, ...t, ...o });
  const M = {
    plaster: tm(TX.plaster, { normalScale: ns(0.6), color: 0xfff4e6 }), concrete: tm(TX.conc, { side: THREE.DoubleSide, color: 0xf3f1f6 }), cellar: tm(TX.cfloor, { color: 0xfff8ee }), floor: tm(TX.planks), timber: tm(TX.oak, { color: 0xf6ead8 }), bark: tm({ ...TX.bark, map: TX.conc.map }, { color: 0xd9d3bd, normalScale: new THREE.Vector2(1.4, 1.4) }),
    oak: tm(TX.oak), dark: mat(0x262523, { roughness: 0.42, metalness: 0.65, side: THREE.DoubleSide }), stone: tm(TX.stone, { color: 0xffffff }), tile: tm({ normalMap: TX.cfloor.normalMap, roughnessMap: TX.cfloor.roughnessMap }, { color: 0xbfbbb3, roughness: 0.7, normalScale: new THREE.Vector2(1, 1) }),
    basin: tm(TX.basin), mat: mat(0xe4ddd0, { roughness: 1 }), cushion: mat(0xcfc3ad, { roughness: 1 }), pot: mat(0xb0694a, { roughness: 0.85 }), barrel: tm(TX.oak, { color: 0xd6b08a }),
    glass: new THREE.MeshStandardMaterial({ color: 0xbfd0d3, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.18, depthWrite: false, envMapIntensity: 1.4, clippingPlanes: [build] }),
  };
  const UVS = { pot: 1, cushion: 1, bark: 1, plaster: 1, concrete: 1 / 2.71, cellar: 1 / 2, floor: 1 / 1.7, timber: 1 / 1.83, oak: 1 / 1.83, stone: 1 / 2, tile: 1 / 2.4, basin: 1 / 1.5 };

  // geometry collected per material and merged at the end; ink edges collected in build order
  const parts = {}; const edges = []; const red = [];
  const push = (key, g) => { (parts[key] ||= []).push(g.index ? g.toNonIndexed() : g); };
  const seg = (a, p, q) => a.push(p[0], p[1], p[2], q[0], q[1], q[2]);
  const box = (key, x0, y0, z0, x1, y1, z1, edge = true) => {
    const [ax, bx] = x0 < x1 ? [x0, x1] : [x1, x0], [ay, by] = y0 < y1 ? [y0, y1] : [y1, y0], [az, bz] = z0 < z1 ? [z0, z1] : [z1, z0];
    if (bx - ax < 1e-4 || by - ay < 1e-4 || bz - az < 1e-4) return;
    const g = new THREE.BoxGeometry(bx - ax, by - ay, bz - az); g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); push(key, g);
    if (edge) {
      const c = [[ax, ay, az], [bx, ay, az], [bx, ay, bz], [ax, ay, bz], [ax, by, az], [bx, by, az], [bx, by, bz], [ax, by, bz]];
      [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(([i, j]) => seg(edges, c[i], c[j]));
    }
  };
  const rbx = (key, x0, y0, z0, x1, y1, z1, rad = 0.012) => {
    const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0), d = Math.abs(z1 - z0); if (w < 1e-4 || h < 1e-4 || d < 1e-4) return;
    const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(rad, w / 2.01, h / 2.01, d / 2.01)); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); push(key, g);
  };
  const leg = (key, x, z, y0, y1, r0, r1) => { const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, 10); g.translate(x, (y0 + y1) / 2, z); push(key, g); };
  const geo = (key, g, edgeAngle = 0) => {
    push(key, g);
    if (edgeAngle) { const e = new THREE.EdgesGeometry(g, edgeAngle).attributes.position.array; for (let i = 0; i < e.length; i++) edges.push(e[i]); }
  };
  const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _z = new THREE.Vector3(0, 0, 1), _one = new THREE.Vector3(1, 1, 1);
  const beam = (key, p, q, w, h, edge = true) => {
    const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), d = b.clone().sub(a), len = d.length();
    const g = new THREE.BoxGeometry(w, h, len);
    _q.setFromUnitVectors(_z, d.normalize()); _m.compose(a.clone().add(b).multiplyScalar(0.5), _q, _one); g.applyMatrix4(_m);
    geo(key, g, edge ? 30 : 0);
  };
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const wz = (k) => -k * L;
  const xl = -W / 2, xr = W / 2;

  // ---------- shell: floors, walls with real thickness and openings ----------
  const openings = {
    right: [{ z0: -2, z1: -9.5, y0: 0.9, y1: 2.1 }, { z0: wz(3) - 3.6, z1: wz(3) - 5.6, y0: 0.6, y1: 3.4 }],
    left: [{ z0: wz(1) - 2, z1: wz(1) - 3.6, y0: 0.9, y1: 3.3 }, { z0: wz(1) - 5.2, z1: wz(1) - 6.8, y0: 0.9, y1: 3.3 }, { z0: wz(1) - 8.4, z1: wz(1) - 10, y0: 0.9, y1: 3.3 }],
  };
  const wallX = (xc, za, zb, h, ops) => {
    let cur = za; const x0 = xc - T / 2, x1 = xc + T / 2;
    ops.filter((o) => o.z0 <= za && o.z1 >= zb).sort((a, b) => b.z0 - a.z0).forEach((o) => {
      box('plaster', x0, 0, cur, x1, h, o.z0); box('plaster', x0, 0, o.z0, x1, o.y0, o.z1); box('plaster', x0, o.y1, o.z0, x1, h, o.z1); cur = o.z1;
    });
    box('plaster', x0, 0, cur, x1, h, zb);
  };
  const wallZ = (zc, h, door) => {
    const z0 = zc + T / 2, z1 = zc - T / 2, [d0, d1, dh] = DOOR;
    if (!door) { box('plaster', xl, 0, z0, xr, h, z1); return; }
    box('plaster', xl, 0, z0, d0, h, z1); box('plaster', d1, 0, z0, xr, h, z1); box('plaster', d0, dh, z0, d1, h, z1);
    // deep timber door lining
    box('oak', d0, 0, z0 + 0.02, d0 + 0.05, dh, z1 - 0.02, false); box('oak', d1 - 0.05, 0, z0 + 0.02, d1, dh, z1 - 0.02, false); box('oak', d0, dh - 0.05, z0 + 0.02, d1, dh, z1 - 0.02, false);
    if (zc < 0) { const lw = (d1 - d0) / 2 - 0.02; rbx('oak', d0 + 0.06, 0.01, z1, d0 + 0.11, dh - 0.03, z1 - lw, 0.01); rbx('oak', d1 - 0.11, 0.01, z1, d1 - 0.06, dh - 0.03, z1 - lw, 0.01);
      for (const x of [d0 + 0.13, d1 - 0.13]) box('dark', x - 0.012, 1.02, z1 - lw + 0.08, x + 0.012, 1.05, z1 - lw + 0.2, false); }
  };
  const pool = { x0: -4.0, x1: -0.6, z0: wz(3) - 1.5, z1: wz(3) - 7.4 };
  for (let r = 0; r < N; r++) {
    const za = wz(r), zb = wz(r + 1), key = ['floor', 'floor', 'cellar', 'tile', 'stone'][r];
    if (r === 3) {
      box(key, xl, -0.25, za, xr, 0, pool.z0); box(key, xl, -0.25, pool.z1, xr, 0, zb);
      box(key, xl, -0.25, pool.z0, pool.x0, 0, pool.z1); box(key, pool.x1, -0.25, pool.z0, xr, 0, pool.z1);
    } else box(key, xl, -0.25, za, xr, 0, zb);
  }
  for (let r = 0; r < N; r++) {
    const za = wz(r) - T / 2, zb = wz(r + 1) + T / 2, h = r === 4 ? H2 : H;
    wallX(xl + T / 2, za, zb, h, openings.left); wallX(xr - T / 2, za, zb, h, openings.right);
  }
  for (let k = 0; k <= N; k++) wallZ(wz(k), k >= 4 ? H2 : H, k < N);
  // window mullions and sills
  for (let z = -3.5; z > -9.5; z -= 1.5) box('dark', xr - 0.16, 0.9, z + 0.025, xr - 0.1, 2.1, z - 0.025, false);
  box('dark', xr - 0.16, 2.08, -2, xr - 0.1, 2.1, -9.5, false); box('dark', xr - 0.16, 0.9, -2, xr - 0.1, 0.92, -9.5, false);
  box('dark', xr - 0.16, 0.6, wz(3) - 4.6 + 0.02, xr - 0.1, 3.4, wz(3) - 4.6 - 0.02, false);
  for (const o of openings.left) box('dark', xl + 0.1, o.y0, (o.z0 + o.z1) / 2 + 0.02, xl + 0.16, o.y1, (o.z0 + o.z1) / 2 - 0.02, false);

  for (const o of openings.right) rbx('stone', xr - T - 0.06, o.y0 - 0.05, o.z0, xr - T / 2, o.y0, o.z1, 0.01);
  for (const o of openings.left) rbx('stone', xl + T / 2, o.y0 - 0.05, o.z0, xl + T + 0.06, o.y0, o.z1, 0.01);
  for (const r0 of [0, 1, 3]) { const za = wz(r0) - T / 2, zb = wz(r0 + 1) + T / 2; box('plaster', xl + T, 0, za, xl + T + 0.015, 0.11, zb, false); box('plaster', xr - T - 0.015, 0, za, xr - T, 0.11, zb, false); }
  function chair(x, z, face) {
    const tw = (rnd() - 0.5) * 0.05; x += tw; z += (rnd() - 0.5) * 0.06; // chairs are never perfectly in line
    rbx('oak', x - 0.21, 0.42, z - 0.2, x + 0.21, 0.46, z + 0.2, 0.015);
    for (const [dx, dz] of [[-0.17, -0.17], [0.17, -0.17], [0.17, 0.17], [-0.17, 0.17]]) {
      const back = Math.sign(dx) === -face; leg('oak', x + dx, z + dz, 0, back ? 0.84 : 0.42, 0.015, back ? 0.013 : 0.017);
    }
    const bx = x - face * 0.17; rbx('oak', bx - 0.018, 0.7, z - 0.19, bx + 0.018, 0.82, z + 0.19, 0.012); rbx('oak', bx - 0.012, 0.56, z - 0.17, bx + 0.012, 0.6, z + 0.17, 0.008);
    for (const dz of [-0.17, 0.17]) box('oak', x - 0.17, 0.2, z + dz - 0.009, x + 0.17, 0.225, z + dz + 0.009, false);
  }
  function table(x0, z0, x1, z1) {
    rbx('oak', x0, 0.72, z0, x1, 0.765, z1, 0.012);
    const ix0 = x0 + 0.07, ix1 = x1 - 0.07, iz0 = z0 - 0.07, iz1 = z1 + 0.07;
    box('oak', ix0, 0.62, iz0, ix0 + 0.025, 0.72, iz1, false); box('oak', ix1 - 0.025, 0.62, iz0, ix1, 0.72, iz1, false);
    box('oak', ix0, 0.62, iz0, ix1, 0.72, iz0 - 0.025, false); box('oak', ix0, 0.62, iz1 + 0.025, ix1, 0.72, iz1, false);
    for (const [x, z] of [[ix0 + 0.03, iz0 - 0.03], [ix1 - 0.03, iz0 - 0.03], [ix1 - 0.03, iz1 + 0.03], [ix0 + 0.03, iz1 + 0.03]]) rbx('oak', x - 0.03, 0, z - 0.03, x + 0.03, 0.72, z + 0.03, 0.008);
  }
  const rugs = [], plants = [], books = [];
  // ---------- room 0: Casa Ribeira, a stair to the roof and a window seat over the river ----------
  {
    const a = wz(0), steps = 12, run = 0.5, rise = H / steps, sx0 = xl + T, sx1 = xl + T + 1.2, zs = a - 9.6;
    for (let k = 0; k < steps; k++) box('concrete', sx0, 0, zs + k * run, sx1, (k + 1) * rise, zs + (k + 1) * run);
    box('concrete', xr - T - 0.8, 0, a - 2.6, xr - T, 0.45, a - 8.9);
    rbx('mat', xr - T - 0.78, 0.45, a - 3, xr - T - 0.02, 0.58, a - 8.5, 0.05);
    for (const z of [a - 3.4, a - 4.1, a - 7.6]) rbx('cushion', xr - T - 0.22, 0.56, z, xr - T - 0.06, 0.98, z - 0.5, 0.07);
    const tz0 = a - 4.6, tz1 = a - 7.2, tx0 = -1.9, tx1 = -0.4;
    table(tx0, tz0, tx1, tz1);
    rugs.push([tx0 - 1.1, tz0 + 0.5, tx1 + 1.1, tz1 - 0.6]);
    books.push([-1.5, 0.765, a - 6.4, -1.22, 0.79, a - 6.6], [-1.48, 0.79, a - 6.42, -1.26, 0.81, a - 6.62]);
    for (let i = 0; i < 3; i++) { chair(tx0 - 0.45, tz0 - 0.4 - i * 0.85, 1); chair(tx1 + 0.45, tz0 - 0.4 - i * 0.85, -1); }
  }

  // ---------- room 1: the Salt Store, timber trusses, shelves of books, long tables ----------
  {
    const a = wz(1), b = wz(2), R = 1.9, t = 0.18;
    for (let z = a - 1; z > b + 0.5; z -= 1.8) {
      beam('timber', [xl + 0.1, H, z], [0, H + R, z], t, 0.24); beam('timber', [0, H + R, z], [xr - 0.1, H, z], t, 0.24);
      beam('timber', [xl + 0.1, H, z], [xr - 0.1, H, z], t, 0.2);
      beam('timber', [0, H, z], [0, H + R, z], t, t); beam('timber', [0, H + 0.1, z], [-2.1, H + R * 0.53, z], 0.12, 0.12); beam('timber', [0, H + 0.1, z], [2.1, H + R * 0.53, z], 0.12, 0.12);
    }
    beam('timber', [0, H + R + 0.1, a - 0.3], [0, H + R + 0.1, b + 0.3], t, 0.22);
    for (const s of [-1, 1]) beam('timber', [s * 2.3, H + R * 0.5, a - 0.3], [s * 2.3, H + R * 0.5, b + 0.3], 0.14, 0.18);
    const sx0 = xr - T - 0.42, sx1 = xr - T - 0.02, za = a - 1.2, zb = b + 1.4, sh = 3;
    for (let z = za; z >= zb - 0.01; z -= 1.05) box('timber', sx0, 0, z + 0.02, sx1, sh, z - 0.02);
    for (let y = 0; y <= sh + 0.01; y += 0.6) box('timber', sx0, y, za, sx1, y + 0.03, zb, y === 0 || y > sh - 0.1);
    for (let y = 0.03; y < sh - 0.3; y += 0.6) for (let z = za - 0.04; z > zb + 0.04;) { const w = 0.03 + rnd() * 0.04, h = 0.32 + rnd() * 0.18; if (rnd() > 0.08) books.push([sx0 + 0.05 + rnd() * 0.05, y, z - w, sx1 - 0.02, y + h, z]); z -= w + 0.004; }
    for (const [z0, z1] of [[a - 2.4, a - 5.2], [a - 6, a - 8.8]]) {
      const x0 = -3.3, x1 = -1.7;
      table(x0, z0, x1, z1);
      for (let i = 0; i < 3; i++) { chair(x0 - 0.42, z0 - 0.5 - i * 0.9, 1); chair(x1 + 0.42, z0 - 0.5 - i * 0.9, -1); }
      for (let i = 0; i < 4; i++) { const bz = z0 - 0.4 - rnd() * (z0 - z1 - 0.8), bx2 = x0 + 0.25 + rnd() * 0.9, n = 1 + Math.floor(rnd() * 3); for (let k = 0; k < n; k++) books.push([bx2, 0.765 + k * 0.03, bz, bx2 + 0.22 + rnd() * 0.05, 0.765 + (k + 1) * 0.03 - 0.002, bz - 0.3]); }
    }
  }

  // ---------- room 2: Socalco cellar, a concrete barrel vault with one slot of daylight ----------
  {
    const a = wz(2), b = wz(3), rise = 1.8, R = (4.5 * 4.5 + rise * rise) / (2 * rise), cy = H + rise - R;
    const half = Math.asin(4.5 / R), slot = Math.asin(0.28 / R), len = L - T;
    // CylinderGeometry theta is measured from +z toward +x; after rotateX(-90deg) +z becomes +y, so 0 = top
    for (const [s, l] of [[-half, half - slot], [slot, half - slot]]) {
      const g = new THREE.CylinderGeometry(R, R, len, 28, 1, true, s, l); g.rotateX(-Math.PI / 2); g.translate(0, cy, (a + b) / 2); geo('concrete', g, 25);
    }
    for (const zc of [a, b]) {
      const sh = new THREE.Shape(); const a0 = Math.atan2(H - cy, 4.5), a1 = Math.PI - a0;
      sh.moveTo(xr, H); sh.absarc(0, cy, R, a0, a1, false); sh.lineTo(xr, H);
      const g = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false, curveSegments: 24 }); g.translate(0, 0, zc - T / 2); geo('plaster', g, 30);
    }
    const prof = []; for (let i = 0; i <= 10; i++) { const t = i / 10; prof.push(new THREE.Vector2(0.36 + 0.07 * Math.sin(Math.PI * t), (t - 0.5) * 0.95)); }
    const barrel = new THREE.LatheGeometry(prof, 18); barrel.rotateZ(Math.PI / 2);
    const hoop = new THREE.CylinderGeometry(0.405, 0.405, 0.04, 18, 1, true); hoop.rotateZ(Math.PI / 2);
    const cap = new THREE.CircleGeometry(0.37, 18); cap.rotateY(Math.PI / 2);
    for (const side of [-1, 1]) {
      const xc = side * (4.5 - T - 0.62);
      beam('oak', [xc - 0.3, 0.08, a - 1.2], [xc - 0.3, 0.08, b + 1.2], 0.1, 0.16); beam('oak', [xc + 0.3, 0.08, a - 1.2], [xc + 0.3, 0.08, b + 1.2], 0.1, 0.16);
      for (const y of [0.6, 1.5]) for (let z = a - 1.6; z >= b + 1.6; z -= 0.98) {
        push('barrel', barrel.clone().applyMatrix4(new THREE.Matrix4().makeTranslation(xc, y, z)));
        for (const dx of [-0.32, -0.12, 0.12, 0.32]) push('dark', hoop.clone().applyMatrix4(new THREE.Matrix4().makeTranslation(xc + dx, y, z)));
        const ex = xc - side * 0.476; push('timber', cap.clone().applyMatrix4(new THREE.Matrix4().makeTranslation(ex, y, z).multiply(new THREE.Matrix4().makeRotationY(side > 0 ? Math.PI : 0))));
      }
    }
  }

  // ---------- room 3: Pedra Alta sea baths, a sunken pool, cabins and a tall sea window ----------
  let water;
  {
    const a = wz(3), b = wz(4), { x0, x1, z0, z1 } = pool, d = -1.2;
    box('basin', x0, d - 0.06, z0, x1, d, z1, false);
    box('concrete', x0, d, z0, x0 + 0.08, 0, z1); box('concrete', x1 - 0.08, d, z0, x1, 0, z1); box('concrete', x0, d, z0, x1, 0, z0 - 0.08); box('concrete', x0, d, z1 + 0.08, x1, 0, z1);
    for (const x of [x1 - 0.5, x1 - 0.2]) { box('dark', x - 0.015, -0.6, z0 - 0.18, x + 0.015, 0.75, z0 - 0.15, false); box('dark', x - 0.015, 0.72, z0 - 0.18, x + 0.015, 0.75, z0 + 0.08, false); }
    const cx0 = xr - T - 1.25, cx1 = xr - T;
    for (let c = 0; c < 3; c++) {
      const za = b + T / 2 + 0.2 + c * 1.2, zb = za + 1.15;
      box('timber', cx0, 0.12, za, cx1, 2.3, za + 0.04);
      for (let z = za + 0.08; z < zb - 0.04; z += 0.11) box('timber', cx0, 0.12, z, cx0 + 0.05, 2.3, z + 0.06, false);
      box('timber', cx0, 2.25, za, cx0 + 0.05, 2.3, zb);
    }
    box('concrete', 1.9, 0, a - 1.6, 2.5, 0.45, a - 5.6);
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) { const r = 4 + rnd() * 18, v = rnd() > 0.5 ? 255 : 0; x.fillStyle = `rgba(${v},${v},${v},.06)`; x.beginPath(); x.ellipse(rnd() * 256, rnd() * 256, r * 2, r, 0, 0, Math.PI * 2); x.fill(); }
    const bump = new THREE.CanvasTexture(c); bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(2, 3);
    const wm = new THREE.MeshStandardMaterial({ color: 0x6f9c9b, roughness: 0.04, metalness: 0.05, transparent: true, opacity: 0.82, bumpMap: bump, bumpScale: 1.6, envMapIntensity: 1.5, clippingPlanes: [build] });
    water = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - 0.16, z0 - z1 - 0.16), wm);
    water.rotation.x = -Math.PI / 2; water.position.set((x0 + x1) / 2, -0.22, (z0 + z1) / 2); water.receiveShadow = true; scene.add(water);
  }

  // ---------- room 4: Rua Nova flats, galleries round a courtyard and a plane tree ----------
  const leaves = [];
  {
    const a = wz(4), b = wz(5);
    for (const s of [-1, 1]) {
      const xw = s * (4.5 - T), xe = s * 3.0;
      for (const y of [1.6, 3.2, 4.8]) {
        box('concrete', xw, y - 0.2, a - T / 2, xe, y, b + T / 2);
        box('dark', xe - s * 0.03, y + 0.92, a - T / 2, xe, y + 0.95, b + T / 2, false);
        for (let z = a - 0.45; z > b + 0.3; z -= 0.32) box('dark', xe - s * 0.025, y, z, xe, y + 0.92, z - 0.02, false);
      }
      for (const y of [0, 1.6, 3.2, 4.8]) for (let z = a - 1.4; z > b + 1; z -= 2.6) box('oak', xw, y, z, xw - s * 0.06, y + 2.05, z - 0.9, false);
    }
    const tree = (p, dir, len, r, d) => {
      const q = p.clone().addScaledVector(dir, len);
      const g = new THREE.CylinderGeometry(r * 0.72, r, len, 12); g.translate(0, len / 2, 0);
      _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); g.applyQuaternion(_q); g.translate(p.x, p.y, p.z); push('bark', g);
      if (d >= 3 && d < 5) for (let i = 0; i < 5; i++) leaves.push(q.clone().add(new THREE.Vector3((rnd() - 0.5) * 1.3, (rnd() - 0.4) * 0.8, (rnd() - 0.5) * 1.3)));
      if (d >= 5) { for (let i = 0; i < 14; i++) leaves.push(q.clone().add(new THREE.Vector3((rnd() - 0.5) * 1.5, (rnd() - 0.3) * 1.0, (rnd() - 0.5) * 1.5))); return; }
      const n = d < 1 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const v = new THREE.Vector3(dir.x + (rnd() - 0.5) * 1.5, dir.y * 0.8 + 0.08 + rnd() * 0.25, dir.z + (rnd() - 0.5) * 1.5).normalize();
        tree(q, v, len * (0.66 + rnd() * 0.12), r * 0.66, d + 1);
      }
    };
    tree(new THREE.Vector3(2.3, 0, a - 7.6), new THREE.Vector3(0, 1, 0), 1.9, 0.22, 0);
    box('concrete', -0.4, 0, a - 5.4, 1.6, 0.42, a - 5.9);
  }

  // ---------- roofs and ceilings: shown once you are inside, so the outside view stays a cutaway ----------
  const roofParts = {}; const pushRoof = (key, g) => { (roofParts[key] ||= []).push(g.index ? g.toNonIndexed() : g); };
  const rbox = (key, x0, y0, z0, x1, y1, z1) => { const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); pushRoof(key, g); };
  {
    // Casa Ribeira: flat slab with a rooflight over the stair
    const a = wz(0), b = wz(1), t = 0.3, ox0 = xl, ox1 = xl + T + 1.35, oz0 = a - 3.4, oz1 = a - 9.7;
    rbox('plaster', ox1, H, a, xr, H + t, b); rbox('plaster', ox0, H, a, ox1, H + t, oz0); rbox('plaster', ox0, H, oz1, ox1, H + t, b);
    // the Salt Store: boarded pitched roof on the trusses, gables in plaster
    const R = 1.9, c = wz(1), d = wz(2);
    for (const sgn of [-1, 1]) {
      const p0 = new THREE.Vector3(sgn * (4.5 + 0.25), H - 0.12, 0), p1 = new THREE.Vector3(0, H + R + 0.22, 0), dir = p1.clone().sub(p0), len = dir.length();
      const g = new THREE.BoxGeometry(len, 0.1, L + 0.1); g.rotateZ(Math.atan2(dir.y, dir.x)); g.translate((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (c + d) / 2); pushRoof('timber', g);
    }
    // the sea baths: slab with a long rooflight over the pool
    const e = wz(3), f2 = wz(4), px0 = pool.x0 + 0.3, px1 = pool.x1 - 0.3, pz0 = pool.z0 - 0.5, pz1 = pool.z1 + 0.5;
    rbox('plaster', px1, H, e, xr, H + t, f2); rbox('plaster', xl, H, e, px1, H + t, pz0); rbox('plaster', xl, H, pz1, px1, H + t, f2); rbox('plaster', xl, H, pz0, px0, H + t, pz1);
  }
  for (const zc of [wz(1), wz(2)]) { // gable ends of the Salt Store, always there
    const sh = new THREE.Shape(); sh.moveTo(xl, H); sh.lineTo(xr, H); sh.lineTo(0, H + 1.9 + 0.12); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false }); g.translate(0, 0, zc - T / 2); geo('plaster', g, 30);
  }
  const roof = new THREE.Group(); scene.add(roof);
  RectAreaLightUniformsLib.init();
  const areas = [];
  const area = (x, y, z, w, h, toX) => { const l = new THREE.RectAreaLight(0xf4f1ea, 0, w, h); l.position.set(x, y, z); l.lookAt(toX, y - 0.6, z); scene.add(l); areas.push(l); };
  for (const o of openings.right) area(xr - T - 0.02, (o.y0 + o.y1) / 2, (o.z0 + o.z1) / 2, Math.abs(o.z1 - o.z0), o.y1 - o.y0, 0);
  for (const o of openings.left) area(xl + T + 0.02, (o.y0 + o.y1) / 2, (o.z0 + o.z1) / 2, Math.abs(o.z1 - o.z0), o.y1 - o.y0, 0);
  { const sk = new THREE.RectAreaLight(0xf6f8fa, 0, pool.x1 - pool.x0 - 0.6, pool.z0 - pool.z1 - 1); sk.position.set((pool.x0 + pool.x1) / 2, H - 0.02, (pool.z0 + pool.z1) / 2); sk.lookAt(sk.position.x, 0, sk.position.z); scene.add(sk); areas.push(sk); }
  // glass in every window
  const pane = (x, z0, z1, y0, y1) => { const g = new THREE.BoxGeometry(0.012, y1 - y0, Math.abs(z1 - z0)); g.translate(x, (y0 + y1) / 2, (z0 + z1) / 2); (parts.glass ||= []).push(g.toNonIndexed()); };
  for (const o of openings.right) pane(xr - T / 2, o.z0, o.z1, o.y0, o.y1);
  for (const o of openings.left) pane(xl + T / 2, o.z0, o.z1, o.y0, o.y1);
  // pendant lamps with warm bulbs: the light you can see in each room
  const lamps = [];
  const pendant = (x, y, z, top) => {
    box('dark', x - 0.006, y + 0.2, z - 0.006, x + 0.006, top, z + 0.006, false);
    const shade = new THREE.CylinderGeometry(0.05, 0.24, 0.24, 24, 1, true); shade.translate(x, y + 0.1, z); push('dark', shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd9a0, emissiveIntensity: 7, clippingPlanes: [build] }));
    bulb.position.set(x, y + 0.02, z); scene.add(bulb);
    const l = new THREE.PointLight(0xffc98a, 0, 7, 2); l.position.set(x, y - 0.05, z); scene.add(l); lamps.push(l);
  };
  pendant(-0.55, 1.65, wz(0) - 6.6, H);
  pendant(-2.5, 2.3, wz(1) - 3.6, H + 0.1);
  pendant(0, 2.7, wz(2) - 5.5, H + 1.75);

  // ---------- merge and add ----------
  const proc = [];
  Object.entries(parts).forEach(([k, list]) => { const g = mergeGeometries(list); if (UVS[k]) worldUV(g, UVS[k]); const m = new THREE.Mesh(g, M[k]); m.name = k; proc.push(m); m.castShadow = !['floor', 'stone', 'tile', 'cellar', 'glass'].includes(k); m.receiveShadow = k !== 'glass'; if (k === 'glass') m.renderOrder = 4; scene.add(m); });
  Object.entries(roofParts).forEach(([k, list]) => { const g = mergeGeometries(list); if (UVS[k]) worldUV(g, UVS[k]); const m = new THREE.Mesh(g, M[k]); m.name = 'roof_' + k; proc.push(m); m.castShadow = m.receiveShadow = true; roof.add(m); });
  roof.visible = false;

  // ---------- baked light: Blender adds the furniture and works out how daylight bounces round each room ----------
  // ?bakeexport hands the bare rooms to tools/orrel-bake; otherwise the baked set replaces the procedural meshes
  const ALB = { plaster: 0xdcd6cb, concrete: 0xa9a7a4, cellar: 0x9d978e, floor: 0x8c6446, timber: 0xa98560, oak: 0x9c7452, dark: 0x2a2826, stone: 0xb9b7b1, tile: 0xb3afa8, basin: 0x9fb8b5, mat: 0xe4ddd0, cushion: 0xcfc3ad, pot: 0xb0694a, barrel: 0x8e6644, bark: 0x8f897d };
  let baked = null, lmGain = 0, loadBaked = null;
  if (location.search.includes('bakeexport')) {
    import('three/addons/exporters/GLTFExporter.js').then(({ GLTFExporter }) => {
      const ex = new THREE.Scene();
      proc.forEach((m) => { const k = m.name.replace(/^roof_/, ''); if (k === 'glass') return; const c = new THREE.Mesh(m.geometry, new THREE.MeshStandardMaterial({ color: ALB[k] ?? 0xbbbbbb, roughness: 1, name: k })); c.name = m.name; ex.add(c); });
      new GLTFExporter().parse(ex, (buf) => { const u = new Uint8Array(buf); let t = ''; for (let i = 0; i < u.length; i += 0x8000) t += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); window.__glb = btoa(t); }, (e) => { window.__glb = 'ERR ' + e; }, { binary: true });
    });
  } else {
    const BK = '/work/orrel/baked/';
    // the light map goes on every shared material now, so its shader is compiled once, before the intro
    const lm = tl.load(BK + 'light.webp', false); lm.colorSpace = THREE.SRGBColorSpace; lm.channel = 1;
    Object.values(M).forEach((m) => { m.lightMap = lm; m.lightMapIntensity = 0; });
    const info = fetch(BK + 'light.json').then((res) => (res.ok ? res.json() : null)).catch(() => null);
    const glb = fetch(BK + 'orrel.glb').then((res) => (res.ok ? res.arrayBuffer() : null)).catch(() => null);
    loadBaked = async () => {
      const [inf, buf] = await Promise.all([info, glb]); if (!inf || !buf) return;
      const draco = new DRACOLoader().setDecoderPath('/work/orrel/draco/');
      const gl = await new GLTFLoader().setDRACOLoader(draco).parseAsync(buf, BK); draco.dispose();
      const mats = new Set(), list = [];
      gl.scene.traverse((o) => { if (o.isMesh) list.push(o); });
      gl.scene.updateMatrixWorld(true);
      // see-through glass (transmission) would cost a second scene render every frame: the bottles get plain glossy glass
      list.forEach((o) => {
        let top = o; while (top.parent && top.parent !== gl.scene) top = top.parent;
        o.userData.roof = top.name.startsWith('roof_'); const key = top.name.replace(/^roof_/, '');
        if (M[key]) o.material = M[key];
        else { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { m.clippingPlanes = [build]; m.clipShadows = true; m.lightMap = lm; m.lightMapIntensity = 0; if (m.transmission) { m.transmission = 0; m.transparent = true; m.opacity = 0.82; m.roughness = Math.min(m.roughness, 0.15); } }); }
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m));
        o.castShadow = !['floor', 'stone', 'tile', 'cellar'].includes(key); o.receiveShadow = true;
      });
      // compile off the main thread where the browser allows, then upload textures a few per frame
      await precompile(gl.scene);
      const texs = new Set(); mats.forEach((m) => Object.values(m).forEach((v) => { if (v && v.isTexture) texs.add(v); }));
      let n = 0; for (const t of texs) { renderer.initTexture(t); if (++n % 3 === 0) await new Promise(requestAnimationFrame); }
      list.forEach((o) => (o.userData.roof ? roof : scene).attach(o));
      proc.forEach((m) => { if (m.name !== 'glass') m.removeFromParent(); });
      lmGain = Math.PI * inf.scale; baked = [...mats];
    };
  }
  const inst = (g, material, list, place) => { const im = new THREE.InstancedMesh(g, material, list.length); const o = new THREE.Object3D(); list.forEach((it, i) => { place(o, it); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.castShadow = im.receiveShadow = true; scene.add(im); return im; };
  {
    const bookCols = [0xe8e2d4, 0xd8cdb6, 0xc9b08a, 0x8f8473, 0x5b5852, 0xa65a43, 0xbfc3b8, 0xefece6].map((c) => new THREE.Color(c));
    const im = inst(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff), books, (o, [x0, y0, z0, x1, y1, z1]) => { o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); o.scale.set(x1 - x0, y1 - y0, Math.abs(z1 - z0)); });
    books.forEach((_, i) => im.setColorAt(i, bookCols[Math.floor(rnd() * bookCols.length)]));
    const lt = leafCluster();
    const lm = new THREE.MeshStandardMaterial({ map: lt, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, clippingPlanes: [build] });
    const li = inst(new THREE.PlaneGeometry(1, 1), lm, leaves, (o, p) => { o.position.copy(p); o.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); const s = 0.8 + rnd() * 0.6; o.scale.set(s, s, s); });
    li.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: lt, alphaTest: 0.45 });
    if (plants.length) { const pi = inst(new THREE.PlaneGeometry(1, 1), lm, plants, (o, { p, s: sc }) => { o.position.copy(p); o.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); o.scale.setScalar(sc); }); pi.customDepthMaterial = li.customDepthMaterial; }
    const RT = rug(); const rmat = new THREE.MeshStandardMaterial({ ...RT, roughness: 1, clippingPlanes: [build] });
    rugs.forEach(([x0, z0, x1, z1]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x1 - x0), 0.012, Math.abs(z1 - z0)), rmat); m.position.set((x0 + x1) / 2, 0.006, (z0 + z1) / 2); m.receiveShadow = true; scene.add(m); });
  }
  const GT = ph('gravelly_sand', false); Object.values(GT).forEach((t) => t.repeat.set(900 / 2.48, 900 / 2.48));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ ...GT, roughness: 1, color: 0xcfcbc3 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.25; ground.receiveShadow = true; scene.add(ground);

  // ---------- ink edges and red pencil ----------
  const dims = [];
  for (let r = 0; r < N; r++) {
    const z = wz(r) - 0.9, y = 0.012;
    seg(red, [xl + T, y, z], [xr - T, y, z]);
    for (const x of [xl + T, xr - T]) { seg(red, [x - 0.14, y, z + 0.14], [x + 0.14, y, z - 0.14]); seg(red, [x, y, z + 0.32], [x, y, z - 0.32]); }
    dims.push(new THREE.Vector3(0, y, z));
  }
  { const x = xr + 1.6, y = -0.24; seg(red, [x, y, 0], [x, y, wz(N)]); for (let k = 0; k <= N; k++) { const z = wz(k); seg(red, [x - 0.14, y, z + 0.14], [x + 0.14, y, z - 0.14]); seg(red, [x - 0.45, y, z], [x + 0.3, y, z]); } }
  { const z = 1.6, y = -0.24; seg(red, [xl, y, z], [xr, y, z]); for (const x of [xl, xr]) { seg(red, [x - 0.14, y, z + 0.14], [x + 0.14, y, z - 0.14]); seg(red, [x, y, z - 0.45], [x, y, z + 0.3]); } }
  const lineMesh = (arr, color, opacity) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    const l = new THREE.LineSegments(g, m); l.renderOrder = 2; l.frustumCulled = false; scene.add(l); return l;
  };
  const ink = lineMesh(edges, INK, 0.9), pencil = lineMesh(red, RED, 0.95);
  const inkCount = edges.length / 3, redCount = red.length / 3;
  // until the shaders are ready only the drawing is shown, on a paper veil that then fades to reveal the sky and ground
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ color: PAPER, transparent: true, opacity: reduce ? 0 : 1, depthTest: false, depthWrite: false, fog: false }));
  veil.position.z = -0.15; veil.renderOrder = 998; veil.frustumCulled = false; camera.add(veil); scene.add(camera);
  ink.renderOrder = pencil.renderOrder = 999;
  [ink, pencil, veil].forEach((o) => o.layers.enable(1)); camera.layers.set(1);

  // ---------- lights: soft sky and a sun that moves through the day ----------
  const hemi = new THREE.HemisphereLight(0xdde8ff, 0xb5a68e, 0.55); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.6); sun.castShadow = true;
  sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 90 });
  sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0; sun.shadow.radius = 7; sun.shadow.blurSamples = 16;
  scene.add(sun, sun.target);
  // azimuth (from +z toward +x), elevation, colour, intensity: one row per stop, morning to evening
  const day = [[62, 48, 0xfff3e2, 3.4], [70, 42, 0xfff1de, 3.6], [84, 56, 0xffefd9, 3.6], [100, 36, 0xffe7c8, 3.5], [112, 26, 0xffd6a8, 3.2], [122, 16, 0xffbd82, 2.9]];
  const c0 = new THREE.Color(), c1 = new THREE.Color();
  const setSun = (s, focusZ) => {
    const i = Math.min(N - 1, Math.floor(s)), f = s - i, A = day[i], B = day[i + 1];
    const az = THREE.MathUtils.degToRad(A[0] + (B[0] - A[0]) * f), el = THREE.MathUtils.degToRad(A[1] + (B[1] - A[1]) * f);
    sun.target.position.set(0, 0, focusZ);
    sun.position.set(Math.cos(el) * Math.sin(az) * 40, Math.sin(el) * 40, focusZ + Math.cos(el) * Math.cos(az) * 40);
    sun.color.copy(c0.set(A[2])).lerp(c1.set(B[2]), f); sun.intensity = A[3] + (B[3] - A[3]) * f;
    su.sunPosition.value.copy(sun.position).sub(sun.target.position).normalize();
  };

  // ---------- framed photos: dark frame, white mount, the print ----------
  const loader = new THREE.TextureLoader();
  const placeholder = (tint) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 288; const x = c.getContext('2d');
    x.fillStyle = tint; x.fillRect(0, 0, 512, 288); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const frames = [], prints = [], captions = [];
  const fm = mat(0x2d2b28, { roughness: 0.55 }), mm = mat(0xf8f7f3, { roughness: 1 });
  projects.forEach((p, r) => {
    const g = new THREE.Group(); const z = wz(r + 1) + T / 2; g.position.set(PHOTO.x, PHOTO.y, z);
    const fw = PHOTO.w + 0.5, fh = PHOTO.h + 0.5, d = 0.07, e = 0.06;
    for (const [x0, y0, x1, y1] of [[-fw / 2, fh / 2 - e, fw / 2, fh / 2], [-fw / 2, -fh / 2, fw / 2, -fh / 2 + e], [-fw / 2, -fh / 2, -fw / 2 + e, fh / 2], [fw / 2 - e, -fh / 2, fw / 2, fh / 2]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, d), fm); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, d / 2); m.castShadow = true; g.add(m);
    }
    const mount = new THREE.Mesh(new THREE.BoxGeometry(fw - 2 * e, fh - 2 * e, 0.03), mm); mount.position.z = 0.015; mount.receiveShadow = true; mount.castShadow = true; g.add(mount);
    const pmat = new THREE.MeshStandardMaterial({ map: placeholder(p.tint), roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.3, clippingPlanes: [build] });
    pmat.emissiveMap = pmat.map;
    if (p.img) loader.load(p.img, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; pmat.map = t; pmat.emissiveMap = t; pmat.needsUpdate = true; });
    const print = new THREE.Mesh(new THREE.PlaneGeometry(PHOTO.w, PHOTO.h), pmat); print.position.z = 0.032; print.receiveShadow = true; print.userData.r = r; g.add(print);
    g.userData = { lift: 0, z }; scene.add(g); frames.push(g); prints.push(print);
    captions.push(new THREE.Vector3(PHOTO.x - fw / 2, PHOTO.y - fh / 2 - 0.2, z + 0.02));
  });

  // ---------- post: soft corner shading, a light vignette and fine paper grain ----------
  let composer = null, bloom = null, gtao = null;
  const grain = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAmt: { value: 0.026 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uAmt; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453); }
      void main(){ vec4 c = texture2D(tDiffuse, vUv); float n = h(gl_FragCoord.xy) - 0.5; vec2 q = vUv - 0.5; float v = 1.0 - dot(q, q) * 0.2; gl_FragColor = vec4(c.rgb * v + n * uAmt, c.a); }`,
  });
  if (!mobile) {
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    gtao = new GTAOPass(scene, camera, 1, 1);
    gtao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.6, thickness: 1.2, scale: 1.1, samples: 16 });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    gtao.blendIntensity = 0.8;
    composer.addPass(gtao);
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.25, 0.45, 3.2); bloom.enabled = false; composer.addPass(bloom);
    composer.addPass(new OutputPass());
    composer.addPass(grain);
  }

  // ---------- the path: one stop outside, one per room ----------
  const stopPos = (j) => {
    if (j === 0) return mobile ? new THREE.Vector3(9, 9, 25) : new THREE.Vector3(13, 8.5, 15.5);
    const zb = wz(j);
    return mobile ? new THREE.Vector3(-1.2, 1.55, zb + 9.2) : new THREE.Vector3(1.0, 1.6, zb + 8.9);
  };
  const stopLook = (j) => {
    if (j === 0) return mobile ? new THREE.Vector3(-1, 4, -13) : new THREE.Vector3(-7, 0.2, -12);
    return new THREE.Vector3(mobile ? PHOTO.x : -0.7, mobile ? 1.55 : 1.6, wz(j));
  };
  const S = [], Tg = [];
  for (let j = 0; j <= N; j++) { S.push(stopPos(j)); Tg.push(stopLook(j)); }
  const door = (k) => new THREE.Vector3((DOOR[0] + DOOR[1]) / 2, 1.55, wz(k));
  const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const pos = new THREE.Vector3(), look = new THREE.Vector3(), ctrl = new THREE.Vector3(), fwd = new THREE.Vector3(), tmp = new THREE.Vector3();
  const place = (s) => {
    const i = Math.min(N - 1, Math.floor(s)), f = s - i;
    const e = smoother(Math.min(1, Math.max(0, (f - 0.14) / 0.72)));
    const D = door(i);
    ctrl.copy(D).multiplyScalar(2).sub(tmp.copy(S[i]).add(S[i + 1]).multiplyScalar(0.5));
    const u = 1 - e;
    pos.copy(S[i]).multiplyScalar(u * u).addScaledVector(ctrl, 2 * u * e).addScaledVector(S[i + 1], e * e);
    pos.y += Math.sin(e * Math.PI * 2) * 0.03;
    fwd.copy(D).add(tmp.set(0, 0.15, -7));
    look.copy(Tg[i]).lerp(Tg[i + 1], e).lerp(fwd, Math.sin(Math.PI * e) * 0.72);
  };

  // ---------- state ----------
  let target = 0, cur = 0, stop = -1, running = false, inside = false, hover = -1;
  let yaw = 0, pitch = 0, yawT = 0, pitchT = 0, yawV = 0, pitchV = 0, px = 0, py = 0;
  const INTRO = 4600;
  let introT = reduce ? 1 : 0, introStart = 0;
  let fly = 0, flyT = 0, flyR = -1, flyDone = null;

  const open = (r) => {
    if (r < 0) return;
    if (reduce) { onOpen?.(r); return; }
    flyR = r; flyT = 1; setHover(-1); canvas.parentElement?.classList.add('is-fly');
    flyDone = () => { onOpen?.(r); setTimeout(() => { flyT = 0; setTimeout(() => canvas.parentElement?.classList.remove('is-fly'), 700); }, 650); };
  };

  let drag = null, moved = 0;
  canvas.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || flyT > 0) return; drag = { x: e.clientX, y: e.clientY, yaw: yawT, pitch: pitchT, t: performance.now(), lx: e.clientX, ly: e.clientY }; moved = 0; yawV = pitchV = 0; canvas.setPointerCapture(e.pointerId); canvas.classList.add('is-drag'); });
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    px = ((e.clientX - r.left) / r.width) * 2 - 1; py = -(((e.clientY - r.top) / r.height) * 2 - 1); inside = e.pointerType === 'mouse';
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; moved = Math.max(moved, Math.abs(dx) + Math.abs(dy));
      const now = performance.now(), dt = Math.max(8, now - drag.t) / 1000;
      yawV = yawV * 0.5 + (((e.clientX - drag.lx) * 0.0032) / dt) * 0.5; pitchV = pitchV * 0.5 + (((e.clientY - drag.ly) * 0.0026) / dt) * 0.5;
      drag.t = now; drag.lx = e.clientX; drag.ly = e.clientY;
      yawT = Math.max(-0.75, Math.min(0.75, drag.yaw + dx * 0.0032)); pitchT = Math.max(-0.32, Math.min(0.32, drag.pitch + dy * 0.0026));
    }
  });
  const end = () => {
    if (!drag) return; canvas.classList.remove('is-drag');
    if (moved < 5) { yawV = pitchV = 0; pick(); open(hover); }
    else if (performance.now() - drag.t > 80) { yawV = pitchV = 0; }
    drag = null;
  };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', () => { drag = null; canvas.classList.remove('is-drag'); });
  canvas.addEventListener('pointerleave', () => { px = 0; py = 0; inside = false; setHover(-1); });
  canvas.addEventListener('click', (e) => {
    if (e.pointerType === 'mouse' || !e.pointerType) return;
    const r = canvas.getBoundingClientRect(); px = ((e.clientX - r.left) / r.width) * 2 - 1; py = -(((e.clientY - r.top) / r.height) * 2 - 1);
    pick(); const h = hover; setHover(-1); open(h);
  });

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function setHover(h) { if (h === hover) return; hover = h; onHover?.(h); }
  function pick() { ndc.set(px, py); ray.setFromCamera(ndc, camera); const hit = ray.intersectObjects(prints)[0]; setHover(hit && hit.distance < 16 && introT > 0.95 ? hit.object.userData.r : -1); }

  // ---------- size, visibility, loop ----------
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); composer?.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();
  let t0 = performance.now(), clock = 0, warmed = reduce;
  // send textures to the GPU two per frame, so the page never freezes while they go up
  const upload = async () => {
    const texs = new Set(); const vis = roof.visible; roof.visible = true;
    scene.traverseVisible((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => Object.values(m).forEach((v) => { if (v && v.isTexture && !v.isRenderTargetTexture) texs.add(v); })); });
    roof.visible = vis; let n = 0;
    for (const t of texs) { renderer.initTexture(t); if (++n % 2 === 0) await new Promise(requestAnimationFrame); }
  };
  // compile the variants actually drawn: the composer renders into a target (no tone mapping), and the roof is hidden until indoors
  // a few objects per frame: even the async compile translates each shader on the main thread first
  async function precompile(root) {
    const seen = new Set(), todo = [];
    root.traverse((o) => {
      if (!o.material) return;
      const key = [].concat(o.material).map((m) => m.uuid).join() + (o.isInstancedMesh ? 'i' : '') + (o.isLine ? 'l' : '') + (o.geometry?.attributes?.uv1 ? 'u' : '') + (o.receiveShadow ? 'r' : '');
      if (!seen.has(key)) { seen.add(key); todo.push(o); }
    });
    const waits = [];
    for (let i = 0; i < todo.length; i += 3) {
      const vis = roof.visible, lay = camera.layers.mask; roof.visible = true; camera.layers.enableAll();
      if (composer) renderer.setRenderTarget(composer.readBuffer);
      todo.slice(i, i + 3).forEach((o) => waits.push(renderer.compileAsync(o, camera, scene).catch(() => {})));
      renderer.setRenderTarget(null); roof.visible = vis; camera.layers.mask = lay;
      await new Promise(requestAnimationFrame);
    }
    await Promise.all(waits);
  }
  ready.onLoad = () => { if (warmed) return; upload().then(() => precompile(scene)).then(() => { warmed = true; }); };
  setTimeout(() => { warmed = true; }, 7000);
  const io = new IntersectionObserver(([en]) => {
    const was = running; running = en.isIntersecting;
    if (running && !was) { t0 = performance.now(); loop(); }
  }, { threshold: 0 });
  io.observe(canvas);

  const v = new THREE.Vector3();
  const pin = (el, p, near, far, o0 = 1) => {
    v.copy(p).project(camera);
    const d = camera.position.distanceTo(p);
    const o = (v.z > 1 || Math.abs(v.x) > 1.2 ? 0 : Math.max(0, Math.min(1, (far - d) / (far - near)))) * o0;
    el.style.opacity = o.toFixed(3);
    if (o > 0) el.style.transform = `translate3d(${((v.x + 1) / 2) * canvas.clientWidth}px, ${((1 - v.y) / 2) * canvas.clientHeight}px, 0)`;
  };
  const capEls = labels ? [...labels.querySelectorAll('[data-cap]')] : [];
  const dimEls = labels ? [...labels.querySelectorAll('[data-dim]')] : [];
  const flyPos = new THREE.Vector3(), flyLook = new THREE.Vector3();
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const ease = (x) => 1 - Math.pow(1 - x, 4);
  const inOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

  function loop() {
    if (!running) return;
    requestAnimationFrame(loop);
    const now = performance.now(), dt = Math.min(0.05, (now - t0) / 1000); t0 = now; clock += dt;

    // intro: ink draws (0 to .5), red pencil follows, the model rises from the ground (.34 to 1)
    if (!introStart) introStart = now + 150;
    if (!warmed && introT > 0.33) introStart += dt * 1000; // the model waits, fully drawn in ink, until its shaders are ready
    if (loadBaked && (introT >= 1 || target > 0.3)) { const f = loadBaked; loadBaked = null; f(); }
    if (introStart && introT < 1) introT = clamp01((now - introStart) / INTRO);
    const draw = ease(clamp01(introT / 0.5)), rise = inOut(clamp01((introT - 0.34) / 0.66));
    ink.geometry.setDrawRange(0, Math.floor((inkCount * draw) / 2) * 2);
    pencil.geometry.setDrawRange(0, Math.floor((redCount * ease(clamp01((introT - 0.18) / 0.45))) / 2) * 2);
    build.constant = -0.3 + rise * (H2 + 3.2);

    // walk
    const k = reduce ? 1 : 1 - Math.pow(0.0011, dt);
    cur += (target - cur) * k;
    ink.material.opacity = 0.9 * (1 - rise); ink.visible = rise < 0.999;
    const indoors = cur > 0.5 && rise > 0.99; roof.visible = indoors; if (bloom) bloom.enabled = indoors || introT < 0.02; // on while blank too, so its shaders are ready
    const court = clamp01((cur - 4.4) / 0.5); // the Rua Nova courtyard is open to the sky: daylight, not room light
    renderer.toneMappingExposure += ((indoors ? 1.6 - court * 0.1 : 1) - renderer.toneMappingExposure) * Math.min(1, dt * 2);
    const inF = renderer.toneMappingExposure - 1; const bk = baked ? clamp01(inF / 0.5) : 0;
    hemi.intensity = (0.55 - inF * 0.5 + court * 0.5) * (1 - 0.85 * bk); scene.environmentIntensity = (0.5 - inF * 0.7 + court * 0.5) * (1 - 0.5 * bk);
    if (baked) baked.forEach((m) => { m.lightMapIntensity = lmGain * bk; }); if (gtao) gtao.blendIntensity = 0.8 - 0.45 * bk; hemi.color.setHex(inF > 0.2 ? 0xfff1df : 0xdde8ff);
    lamps.forEach((l) => { l.intensity = 5 * rise; }); areas.forEach((l) => { l.intensity = 2.4 * Math.max(0, inF) / 0.45; });
    // look: drag, then inertia, then drift home
    if (!drag) {
      yawT += yawV * dt; pitchT += pitchV * dt; const fr = Math.pow(0.015, dt); yawV *= fr; pitchV *= fr;
      if (Math.abs(yawT) > 0.75) { yawT = Math.sign(yawT) * 0.75; yawV = 0; } if (Math.abs(pitchT) > 0.32) { pitchT = Math.sign(pitchT) * 0.32; pitchV = 0; }
      const back = Math.abs(target - cur) > 0.01 ? 3 : 0.35; yawT *= 1 - Math.min(1, dt * back); pitchT *= 1 - Math.min(1, dt * back);
    }
    yaw += (yawT + (drag ? 0 : -px * 0.045) - yaw) * Math.min(1, dt * 6);
    pitch += (pitchT + (drag ? 0 : py * 0.03) - pitch) * Math.min(1, dt * 6);

    place(cur);
    // fly into a photo and back
    if (flyR >= 0) {
      fly += (flyT - fly) * Math.min(1, dt * (flyT ? 2.6 : 2));
      const f = frames[flyR];
      const dist = ((PHOTO.h / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * Math.max(1, PHOTO.w / PHOTO.h / camera.aspect) * 1.04;
      flyLook.set(PHOTO.x, PHOTO.y, f.userData.z); flyPos.copy(flyLook).add(tmp.set(0, 0, dist + 0.05));
      const e = inOut(clamp01(fly));
      pos.lerp(flyPos, e); look.lerp(flyLook, e);
      if (flyDone && fly > 0.9) { const d = flyDone; flyDone = null; d(); }
      if (!flyT && fly < 0.002) { fly = 0; flyR = -1; }
    }
    camera.position.copy(pos); camera.lookAt(look);
    const damp = 1 - inOut(clamp01(fly)); camera.rotateY(-yaw * damp); camera.rotateX(pitch * damp);
    camera.updateMatrixWorld();

    const sc = Math.max(0, Math.min(N, cur));
    setSun(sc, Math.min(0, pos.z - 7));
    scene.fog.near = 30 + Math.max(0, 1 - cur * 1.6) * 15; scene.fog.far = 115;
    if (water) { const bm = water.material.bumpMap; bm.offset.x = clock * 0.02; bm.offset.y = Math.sin(clock * 0.3) * 0.04 + clock * 0.008; }
    if (!drag && inside && flyR < 0) pick();
    frames.forEach((g, i) => { const want = i === hover ? 0.14 : 0; g.userData.lift += (want - g.userData.lift) * Math.min(1, dt * 8); g.position.z = g.userData.z + g.userData.lift; });
    const lo = clamp01((introT - 0.8) / 0.2) * (1 - clamp01(fly * 3));
    capEls.forEach((el, i) => pin(el, captions[i], 8, 15, lo));
    dimEls.forEach((el, i) => pin(el, dims[i], 6, 13, lo));

    grain.uniforms.uTime.value = clock % 10;
    if (!warmed) { renderer.render(scene, camera); return; } // lines only (camera layer 1)
    if (camera.layers.mask === 2) camera.layers.enableAll();
    if (veil.visible) { veil.material.opacity -= dt / 0.7; if (veil.material.opacity <= 0) veil.visible = false; }
    if (composer) composer.render(dt); else renderer.render(scene, camera);
  }

  return {
    stops: N + 1,
    set(p) {
      target = Math.max(0, Math.min(N, p * N));
      const s = Math.round(target);
      if (s !== stop) { stop = s; onStop?.(s); }
      if (target > 0.05 && introT < 0.85 && introStart) introStart = performance.now() - INTRO * 0.85;
    },
    jump() { cur = target; },
    open,
    dispose() { ro.disconnect(); io.disconnect(); renderer.dispose(); },
  };
}
