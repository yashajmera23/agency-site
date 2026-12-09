// SUBLEVEL hero: liquid-chrome blob on the GPU (three.js / WebGL2).
// Pulses with the beat, stretches toward the pointer, refracts the wordmark,
// and "dives" (camera into the chrome) as the hero scrolls away.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

const VERT = /* glsl */ `
uniform float uTime, uBeat, uPull;
uniform vec3 uMouse;
varying vec3 vN; varying vec3 vW;
${NOISE}
float disp(vec3 p){
  float d = snoise(p*1.15 + vec3(0.0, uTime*0.22, uTime*0.17))*0.30;
  d += snoise(p*2.7 - uTime*0.35)*0.07;
  d += uBeat*0.16*snoise(p*1.9 + uTime*0.6);
  float m = max(dot(normalize(p), uMouse), 0.0);
  d += pow(m, 5.0)*0.42*uPull;
  return d;
}
vec3 displaced(vec3 p){ return p + normalize(p)*disp(p); }
void main(){
  vec3 p = position;
  vec3 n = normalize(p);
  vec3 t = normalize(cross(n, abs(n.y) < 0.99 ? vec3(0.0,1.0,0.0) : vec3(1.0,0.0,0.0)));
  vec3 b = cross(n, t);
  float e = 0.012;
  vec3 P = displaced(p);
  vec3 A = displaced(normalize(p + t*e)*length(p));
  vec3 B = displaced(normalize(p + b*e)*length(p));
  vec3 N = normalize(cross(A - P, B - P));
  vN = normalize(mat3(modelMatrix)*N);
  vec4 w = modelMatrix*vec4(P,1.0); vW = w.xyz;
  gl_Position = projectionMatrix*viewMatrix*w;
}`;

const FRAG = /* glsl */ `
uniform float uTime, uBeat;
uniform vec3 uLime, uViolet;
uniform sampler2D uText; uniform vec2 uRes;
varying vec3 vN; varying vec3 vW;
vec3 env(vec3 r){
  vec3 c = mix(vec3(0.012,0.012,0.02), vec3(0.06,0.055,0.08), smoothstep(-1.0,1.0,r.y));
  c += vec3(1.0)*smoothstep(0.93,0.985, sin(r.y*5.5+1.3)*0.5+0.5)*1.15*smoothstep(-0.3,0.4,r.y);
  c += vec3(0.9)*smoothstep(0.96,1.0, sin(r.x*4.0-0.4)*0.5+0.5)*0.5*smoothstep(0.0,0.8,r.y);
  c += uLime*pow(max(dot(r, normalize(vec3(0.85,0.35,0.35))),0.0),18.0)*1.6;
  c += uViolet*pow(max(dot(r, normalize(vec3(-0.8,0.1,0.45))),0.0),6.0)*2.2;
  c += uViolet*pow(max(dot(r, normalize(vec3(0.0,-0.9,0.3))),0.0),3.0)*0.6;
  float a = atan(r.z, r.x);
  c += vec3(1.0)*smoothstep(0.988,1.0,cos(a*3.0-uTime*0.7))*(0.5+uBeat*2.2)*smoothstep(-0.3,0.7,r.y);
  return c;
}
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 R = reflect(-V, N);
  vec3 col = env(R);
  float fr = pow(1.0 - max(dot(N,V),0.0), 2.6);
  col = mix(col*0.85, col*1.25 + uViolet*0.25, fr);
  col += 0.07*sin(vec3(0.0,2.1,4.2) + fr*7.0 + uTime*0.6)*fr;
  // Wordmark seen through the liquid: bent by the surface, split like a lens,
  // lit by the blob itself and thinning out toward the rim, so it melts in.
  vec2 suv = gl_FragCoord.xy/uRes;
  vec2 off = N.xy*0.13;
  vec3 txt = vec3(texture2D(uText, suv + off*1.08).a, texture2D(uText, suv + off).a, texture2D(uText, suv + off*0.92).a);
  float lum = dot(col, vec3(0.299,0.587,0.114));
  vec3 lit = vec3(0.62,0.615,0.65)*(0.35 + 1.1*lum) + col*0.45;
  float face = smoothstep(0.85, 0.15, fr);
  col = mix(col, lit, txt*0.62*face);
  gl_FragColor = vec4(col, 1.0);
}`;

const BG_FRAG = /* glsl */ `
uniform sampler2D uText; uniform vec2 uRes; uniform float uFade, uTime, uBeat;
uniform vec3 uViolet;
varying vec2 vUv;
void main(){
  vec2 uv = gl_FragCoord.xy/uRes;
  float t = texture2D(uText, uv).a;
  float g = smoothstep(1.1, 0.0, length((uv-vec2(0.5,0.45))*vec2(uRes.x/uRes.y,1.0)));
  vec3 bg = vec3(0.027,0.027,0.039) + vec3(0.012)*g;
  vec3 col = mix(bg, vec3(0.62,0.615,0.65), t*uFade);
  gl_FragColor = vec4(col,1.0);
}`;

const POST = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAb: { value: 0.0015 }, uDive: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`,
  fragmentShader: /* glsl */ `
  uniform sampler2D tDiffuse; uniform float uTime, uAb, uDive; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
  void main(){
    vec2 d = vUv - 0.5; float l = length(d);
    vec2 off = d*(uAb + l*uAb*3.0);
    vec3 c = vec3(texture2D(tDiffuse, vUv+off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv-off).b);
    c *= smoothstep(1.15, 0.3, l*(1.0-uDive*0.5));
    c += (h(vUv*vec2(1920.0,1080.0) + fract(uTime)*91.0) - 0.5)*0.004; // tiny dither only, stops banding
    gl_FragColor = vec4(c, 1.0);
  }`,
};

export function startChrome(canvas, opts = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
  } catch (e) { return null; }
  if (!renderer.capabilities.isWebGL2) { renderer.dispose(); return null; }

  const small = matchMedia('(max-width: 760px)').matches;
  const DPR = Math.min(devicePixelRatio || 1, small ? 1.25 : 1.5);
  renderer.setPixelRatio(DPR);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 0, 6.2);

  const cs = getComputedStyle(document.documentElement);
  const LIME = new THREE.Color(cs.getPropertyValue('--lime').trim() || '#FF3B2F'), VIOLET = new THREE.Color(cs.getPropertyValue('--uv').trim() || '#A3160F');

  // wordmark texture (screen space, shared by background and blob refraction)
  const tc = document.createElement('canvas');
  const tctx = tc.getContext('2d');
  const textTex = new THREE.CanvasTexture(tc);
  textTex.minFilter = THREE.LinearFilter; textTex.generateMipmaps = false;
  const word = opts.word || 'SUBLEVEL';
  function drawText(w, h) {
    tc.width = Math.round(w * DPR); tc.height = Math.round(h * DPR);
    tctx.clearRect(0, 0, tc.width, tc.height);
    const narrow = w < 760;
    let size = (narrow ? w * 0.92 : w * 0.9) / (word.length * 0.98);
    tctx.font = `800 ${size * DPR}px Panchang, sans-serif`;
    const mw = tctx.measureText(word).width;
    size *= ((narrow ? 0.9 : 0.9) * tc.width) / mw;
    tctx.font = `800 ${size}px Panchang, sans-serif`;
    tctx.textAlign = 'center'; tctx.textBaseline = 'middle';
    tctx.fillStyle = '#fff';
    tctx.fillText(word, tc.width / 2, tc.height * (narrow ? 0.30 : 0.47));
    textTex.needsUpdate = true;
  }

  const res = new THREE.Vector2(1, 1);
  const bgMat = new THREE.ShaderMaterial({
    uniforms: { uText: { value: textTex }, uRes: { value: res }, uFade: { value: 1 }, uTime: { value: 0 }, uBeat: { value: 0 }, uViolet: { value: VIOLET } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.999,1.0); }`,
    fragmentShader: BG_FRAG, depthWrite: false, depthTest: false,
  });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
  bg.frustumCulled = false; bg.renderOrder = -1;
  scene.add(bg);

  const uniforms = {
    uTime: { value: 0 }, uBeat: { value: 0 }, uPull: { value: 0 },
    uMouse: { value: new THREE.Vector3(0, 0, 1) },
    uLime: { value: LIME }, uViolet: { value: VIOLET },
    uText: { value: textTex }, uRes: { value: res },
  };
  const blob = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.15, small ? 64 : 128),
    new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide })
  );
  scene.add(blob);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.4, 0.5, 0.82);
  composer.addPass(bloom);
  const post = new ShaderPass(POST);
  composer.addPass(post);
  composer.addPass(new OutputPass());

  function size() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    res.set(w * DPR, h * DPR);
    drawText(w, h);
    const narrow = w < 760;
    blob.position.set(narrow ? 0.1 : 0, narrow ? -0.2 : -0.05, 0);
    blob.userData.base = narrow ? 0.6 : 1;
  }
  size();
  addEventListener('resize', size);
  if (document.fonts) document.fonts.load('800 100px Panchang').then(() => drawText(canvas.clientWidth, canvas.clientHeight));

  // pointer: pull + gentle tilt
  const mouse = new THREE.Vector2(0, 0), mTarget = new THREE.Vector2(0, 0);
  let pull = 0, pullT = 0;
  addEventListener('pointermove', (e) => {
    mTarget.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    pullT = 1;
  }, { passive: true });
  addEventListener('pointerleave', () => (pullT = 0));

  // state shared with page
  const state = { beat: 0, dive: 0, running: true, calm: false, clock: opts.clock };
  let last = performance.now(), t = 0, raf = 0;

  function frame(now) {
    raf = 0;
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    t += dt * (state.calm ? 0.15 : 1);
    const beat = state.calm ? 0 : (state.clock ? state.clock() : 0);
    mouse.lerp(mTarget, 1 - Math.pow(0.001, dt));
    pull += (pullT - pull) * (1 - Math.pow(0.02, dt));
    pullT *= Math.pow(0.6, dt);
    uniforms.uTime.value = t; uniforms.uBeat.value = beat;
    uniforms.uPull.value = state.calm ? 0 : pull;
    uniforms.uMouse.value.set(mouse.x * 1.2, mouse.y * 1.2, 0.9).normalize();
    bgMat.uniforms.uTime.value = t; bgMat.uniforms.uBeat.value = beat;
    const d = state.dive;
    const s = blob.userData.base * (1 + beat * 0.045) * (1 + d * 1.9);
    blob.scale.setScalar(s);
    blob.rotation.y = t * 0.12 + mouse.x * 0.35;
    blob.rotation.x = Math.sin(t * 0.2) * 0.15 - mouse.y * 0.25;
    camera.position.z = 6.2 - d * 3.5;
    camera.position.x = mouse.x * 0.12 * (1 - d);
    camera.position.y = mouse.y * 0.08 * (1 - d);
    camera.lookAt(blob.position.x * (1 - d), blob.position.y * (1 - d), 0);
    bgMat.uniforms.uFade.value = 1 - Math.min(d * 2.2, 1);
    bloom.strength = 0.32 + beat * 0.4 + d * 0.2;
    post.uniforms.uTime.value = t; post.uniforms.uDive.value = d;
    post.uniforms.uAb.value = 0.0012 + beat * 0.0028 + d * 0.004;
    composer.render();
    if (state.running && !state.calm) raf = requestAnimationFrame(frame);
  }
  const api = {
    state,
    play() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } },
    pause() { if (raf) cancelAnimationFrame(raf); raf = 0; },
    once() { last = performance.now(); frame(last); },
    setRunning(v) { state.running = v; v ? api.play() : api.pause(); },
    setCalm(v) { state.calm = v; v ? (api.pause(), api.once()) : api.play(); },
  };
  api.play();
  return api;
}

// ---- Beat engine: 124 BPM. Silent "virtual beat" until sound is switched on. ----
export function createBeat() {
  const BPM = 124, SPB = 60 / BPM;
  let ctx = null, master = null, on = false, startAt = 0, nextStep = 0, step = 0, timer = 0;
  const t0 = performance.now() / 1000;
  const now = () => (ctx && on ? ctx.currentTime - startAt : performance.now() / 1000 - t0);

  function kick(t) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.12);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.95, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    o.connect(g).connect(master); o.start(t); o.stop(t + 0.45);
  }
  let noiseBuf = null;
  function hat(t, open) {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 7800;
    g.gain.setValueAtTime(open ? 0.16 : 0.09, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (open ? 0.22 : 0.05));
    s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + 0.3);
  }
  function bass(t, n) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = [55, 55, 65.4, 49][n % 4];
    f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(140, t + 0.18); f.Q.value = 6;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + 0.22);
  }
  function schedule() {
    while (nextStep < ctx.currentTime + 0.12) {
      const s = step % 16;
      if (s % 4 === 0) kick(nextStep);
      if (s % 4 === 2) { hat(nextStep, true); bass(nextStep, Math.floor(step / 16)); }
      if (s % 2 === 1) hat(nextStep, false);
      nextStep += SPB / 4; step++;
    }
  }
  return {
    get on() { return on; },
    // envelope 0..1 that spikes on every kick
    value() {
      const p = (now() % SPB) / SPB;
      return Math.exp(-p * 7) * (on ? 1 : 0.55);
    },
    toggle() {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = 0.5;
        const comp = ctx.createDynamicsCompressor();
        master.connect(comp).connect(ctx.destination);
      }
      on = !on;
      if (on) {
        ctx.resume();
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setValueAtTime(0.0001, ctx.currentTime);
        master.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 0.6);
        startAt = ctx.currentTime + 0.05; nextStep = startAt; step = 0;
        timer = setInterval(schedule, 25); schedule();
      } else {
        clearInterval(timer);
        master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
      }
      return on;
    },
    thump() {
      if (!ctx || !on) return;
      kick(ctx.currentTime + 0.01);
    },
  };
}
