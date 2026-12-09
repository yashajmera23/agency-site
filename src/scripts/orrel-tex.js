// Procedural surface textures for the Orrel walk-through: plaster, board-marked concrete,
// oak floorboards, furniture oak, stone tiles, gravel and a leaf cluster. Each comes with a
// colour map (sRGB), a normal map and a roughness map, all tileable, all drawn on canvas.
import * as THREE from 'three';

const mkRng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

// tileable value-noise fbm, returns Float32Array in 0..1
function fbm(N, seed, base = 4, oct = 5, gain = 0.5) {
  const out = new Float32Array(N * N); const r = mkRng(seed);
  let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const f = base << o; const g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = r();
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * f, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % f;
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * f, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % f;
        const a = g[y0 * f + x0], b = g[y0 * f + x1], c = g[y1 * f + x0], d = g[y1 * f + x1];
        out[y * N + x] += amp * (a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy);
      }
    }
    tot += amp; amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

function tex(N, fill, colorSpace) {
  const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  const img = x.createImageData(N, N); fill(img.data); x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (colorSpace) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function normalFrom(h, N, strength) {
  return tex(N, (d) => {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const l = h[y * N + ((x - 1 + N) % N)], r = h[y * N + ((x + 1) % N)], u = h[((y - 1 + N) % N) * N + x], b = h[((y + 1) % N) * N + x];
      let nx = (l - r) * strength, ny = (u - b) * strength, nz = 1; const m = Math.hypot(nx, ny, nz); nx /= m; ny /= m; nz /= m;
      const i = (y * N + x) * 4; d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
  });
}
function rough(v, N) { return tex(N, (d) => { for (let i = 0; i < N * N; i++) { const k = Math.max(0, Math.min(1, v[i])) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = k; d[i * 4 + 3] = 255; } }); }
function color(c, N) { return tex(N, (d) => { for (let i = 0; i < N * N; i++) { d[i * 4] = c[i * 3]; d[i * 4 + 1] = c[i * 3 + 1]; d[i * 4 + 2] = c[i * 3 + 2]; d[i * 4 + 3] = 255; } }, true); }
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];

// ---------- lime plaster: soft mottling, trowel waves, tiny pits ----------
export function plaster(base = 0xeeeae2, N = 512) {
  const lo = fbm(N, 7, 3, 4), hi = fbm(N, 19, 32, 3), pits = fbm(N, 31, 128, 1);
  const [R, G, B] = hex(base); const c = new Uint8ClampedArray(N * N * 3), h = new Float32Array(N * N), ro = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) {
    const p = pits[i] > 0.83 ? -0.5 : 0; const k = 1 + (lo[i] - 0.5) * 0.07 + (hi[i] - 0.5) * 0.03 + p * 0.06;
    c[i * 3] = R * k; c[i * 3 + 1] = G * k; c[i * 3 + 2] = B * k * 0.995;
    h[i] = lo[i] * 0.6 + hi[i] * 0.5 + p; ro[i] = 0.82 + (hi[i] - 0.5) * 0.15;
  }
  return { map: color(c, N), normalMap: normalFrom(h, N, 2.2), roughnessMap: rough(ro, N) };
}

// ---------- board-marked concrete: plank imprints, pour lines, tie holes, pores ----------
export function concrete(base = 0xb8b3aa, N = 512) {
  const lo = fbm(N, 3, 4, 5), mid = fbm(N, 11, 16, 4), pores = fbm(N, 23, 128, 1), grain = fbm(N, 41, 8, 3);
  const [R, G, B] = hex(base); const c = new Uint8ClampedArray(N * N * 3), h = new Float32Array(N * N), ro = new Float32Array(N * N);
  const boards = 5, rb = mkRng(5), tone = Array.from({ length: boards }, () => (rb() - 0.5) * 0.08);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x; const v = y / N * boards, b = Math.floor(v), f = v - b;
    const seam = f < 0.012 || f > 0.988 ? 1 : 0;
    const wood = Math.sin((x / N) * 90 + grain[i] * 14) * 0.5 + 0.5;
    const tie = ((x % (N / 2)) - N / 4) ** 2 + ((y % (N / boards)) - N / boards / 2) ** 2 < 36 && b % 2 === 0 ? 1 : 0;
    const pore = pores[i] > 0.8 ? 1 : 0;
    const k = 1 + (lo[i] - 0.5) * 0.16 + (mid[i] - 0.5) * 0.08 + tone[b] + wood * 0.02 - seam * 0.1 - pore * 0.12 - tie * 0.35;
    c[i * 3] = R * k; c[i * 3 + 1] = G * k; c[i * 3 + 2] = B * k;
    h[i] = mid[i] * 0.4 + wood * 0.08 - seam * 0.6 - pore * 0.5 - tie * 1.2; ro[i] = 0.78 + (mid[i] - 0.5) * 0.25 + pore * 0.1;
  }
  return { map: color(c, N), normalMap: normalFrom(h, N, 3), roughnessMap: rough(ro, N) };
}

// ---------- wood grain helper ----------
function grainAt(x, y, warp, rings) { return Math.sin((x + warp * 0.08) * rings) * 0.5 + 0.5; }

// ---------- oak floorboards: 8 boards across, staggered ends, grain, gaps, satin finish ----------
export function planks(base = 0xc49a6c, N = 1024, boards = 8) {
  const warp = fbm(N, 13, 4, 4), fine = fbm(N, 17, 64, 2), lo = fbm(N, 29, 2, 3);
  const [R, G, B] = hex(base); const c = new Uint8ClampedArray(N * N * 3), h = new Float32Array(N * N), ro = new Float32Array(N * N);
  const r = mkRng(77); const cuts = Array.from({ length: boards }, () => r()), tone = Array.from({ length: boards * 3 }, () => (r() - 0.5) * 0.22);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x; const u = (x / N) * boards, b = Math.floor(u), fu = u - b;
    let v = y / N + cuts[b]; const seg = Math.floor(v * 1.5) % 3, fv = (v * 1.5) % 1;
    const gap = fu < 0.012 || fu > 0.988 || fv < 0.004 ? 1 : 0;
    const g = grainAt(fu * 2, 0, warp[i] * 3 + b * 7 + fine[i] * 0.4, 38);
    const k = 0.94 + tone[b * 3 + seg] * 0.55 + (g - 0.5) * 0.1 + (fine[i] - 0.5) * 0.05 + (lo[i] - 0.5) * 0.04 - gap * 0.45;
    c[i * 3] = R * k; c[i * 3 + 1] = G * k; c[i * 3 + 2] = B * k * 0.97;
    h[i] = g * 0.15 + fine[i] * 0.1 - gap; ro[i] = 0.42 + (fine[i] - 0.5) * 0.2 + gap * 0.4 + (lo[i] - 0.5) * 0.12;
  }
  return { map: color(c, N), normalMap: normalFrom(h, N, 3), roughnessMap: rough(ro, N) };
}

// ---------- furniture oak and timber: long grain ----------
export function oak(base = 0xbf9466, N = 512) {
  const warp = fbm(N, 53, 3, 4), fine = fbm(N, 59, 64, 2), knots = fbm(N, 61, 6, 2);
  const [R, G, B] = hex(base); const c = new Uint8ClampedArray(N * N * 3), h = new Float32Array(N * N), ro = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x; const g = grainAt(x / N, 0, warp[i] * 2.5 + knots[i] * 1.2 + fine[i] * 0.25, 70);
    const k = 0.93 + (g - 0.5) * 0.12 + (fine[i] - 0.5) * 0.06;
    c[i * 3] = R * k; c[i * 3 + 1] = G * k; c[i * 3 + 2] = B * k;
    h[i] = g * 0.3 + fine[i] * 0.15; ro[i] = 0.55 + (g - 0.5) * 0.15;
  }
  return { map: color(c, N), normalMap: normalFrom(h, N, 2), roughnessMap: rough(ro, N) };
}

// ---------- stone tiles with grout ----------
export function tiles(base = 0xcfc8bb, N = 512, n = 4, grout = 0xb3ada3) {
  const lo = fbm(N, 71, 4, 5), hi = fbm(N, 73, 48, 3); const r = mkRng(9); const tone = Array.from({ length: n * n }, () => (r() - 0.5) * 0.1);
  const [R, G, B] = hex(base), [gr, gg, gb] = hex(grout); const c = new Uint8ClampedArray(N * N * 3), h = new Float32Array(N * N), ro = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x; const u = (x / N) * n, v = (y / N) * n, fu = u % 1, fv = v % 1;
    const gl = fu < 0.01 || fu > 0.99 || fv < 0.01 || fv > 0.99;
    if (gl) { c[i * 3] = gr; c[i * 3 + 1] = gg; c[i * 3 + 2] = gb; h[i] = -0.6; ro[i] = 0.95; continue; }
    const k = 1 + tone[Math.floor(v) * n + Math.floor(u)] + (lo[i] - 0.5) * 0.12 + (hi[i] - 0.5) * 0.06;
    c[i * 3] = R * k; c[i * 3 + 1] = G * k; c[i * 3 + 2] = B * k; h[i] = lo[i] * 0.3 + hi[i] * 0.2; ro[i] = 0.55 + (hi[i] - 0.5) * 0.3;
  }
  return { map: color(c, N), normalMap: normalFrom(h, N, 3), roughnessMap: rough(ro, N) };
}

// ---------- gravel and grass ground ----------
export function ground(N = 512) {
  const lo = fbm(N, 91, 3, 5), hi = fbm(N, 93, 96, 2), cl = fbm(N, 97, 6, 3);
  const c = new Uint8ClampedArray(N * N * 3), h = new Float32Array(N * N), ro = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) {
    const g = cl[i] > 0.62 ? Math.min(0.6, (cl[i] - 0.62) * 4) : 0; // patches of dry grass
    const s = 0.86 + (hi[i] - 0.5) * 0.22 + (lo[i] - 0.5) * 0.1;
    const st = [204 * s, 198 * s, 186 * s], gr = [170 * s, 168 * s, 132 * s];
    c[i * 3] = st[0] + (gr[0] - st[0]) * g; c[i * 3 + 1] = st[1] + (gr[1] - st[1]) * g; c[i * 3 + 2] = st[2] + (gr[2] - st[2]) * g;
    h[i] = hi[i]; ro[i] = 0.95;
  }
  return { map: color(c, N), normalMap: normalFrom(h, N, 4), roughnessMap: rough(ro, N) };
}

// ---------- a sprig of plane-tree leaves on transparent ground ----------
export function leafCluster(N = 256) {
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d'); const r = mkRng(5);
  for (let i = 0; i < 26; i++) {
    const px = N * (0.15 + r() * 0.7), py = N * (0.15 + r() * 0.7), s = N * (0.09 + r() * 0.08), a = r() * Math.PI * 2;
    const l = 30 + r() * 22, sat = 28 + r() * 18; x.save(); x.translate(px, py); x.rotate(a);
    x.fillStyle = `hsl(${78 + r() * 22}, ${sat}%, ${l}%)`; x.beginPath();
    for (let k = 0; k <= 10; k++) { const t = (k / 10) * Math.PI * 2, rr = s * (0.72 + 0.28 * Math.cos(t * 5)); x.lineTo(Math.cos(t) * rr, Math.sin(t) * rr * 0.9); }
    x.fill(); x.strokeStyle = 'rgba(40,50,20,.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(0, 0); x.lineTo(s * 0.8, 0); x.stroke(); x.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// box-project world-space UVs onto a non-indexed or indexed geometry (metres * scale)
export function worldUV(g, scale) {
  const p = g.attributes.position, n = g.attributes.normal; const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v; if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); } else if (ay >= az) { u = p.getX(i); v = p.getZ(i); } else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u * scale; uv[i * 2 + 1] = v * scale;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// ---------- a flat-woven wool rug: weave, soft border stripes, a little wear ----------
export function rug(base = 0xd9cfbf, stripe = 0x8c5a43, N = 512) {
  const lo = fbm(N, 101, 4, 4), hi = fbm(N, 103, 128, 1);
  const [R, G, B] = hex(base), [sr, sg, sb] = hex(stripe); const c = new Uint8ClampedArray(N * N * 3), h = new Float32Array(N * N), ro = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x; const weave = ((x >> 1) + (y >> 1)) % 2 ? 1 : 0;
    const e = Math.min(x, y, N - 1 - x, N - 1 - y) / N; const st = (e > 0.03 && e < 0.05) || (e > 0.07 && e < 0.08) ? 1 : 0;
    const k = 0.94 + weave * 0.05 + (lo[i] - 0.5) * 0.1 + (hi[i] - 0.5) * 0.06;
    const [r0, g0, b0] = st ? [sr, sg, sb] : [R, G, B];
    c[i * 3] = r0 * k; c[i * 3 + 1] = g0 * k; c[i * 3 + 2] = b0 * k; h[i] = weave * 0.5 + hi[i] * 0.4; ro[i] = 1;
  }
  const t = { map: color(c, N), normalMap: normalFrom(h, N, 3), roughnessMap: rough(ro, N) };
  Object.values(t).forEach((x) => { x.wrapS = x.wrapT = THREE.ClampToEdgeWrapping; });
  return t;
}
