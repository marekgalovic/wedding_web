/**
 * Image Heart / Image Globe
 * A WebGL cloud of photos arranged on a 3D heart (or sphere). Drag to spin, idle rotation, hover lift.
 *
 * Usage:
 *   import { createImageHeart } from './image-heart.js';
 *   const heart = createImageHeart(document.querySelector('#heart'), { images: ['img/00.jpg', ...] });
 *   heart.set({ speed: 0.1 });   // change options live
 *   heart.destroy();             // clean up (removes canvas, frees GPU memory, removes listeners)
 *
 * Requires three.js (r160+) resolvable as 'three' — see README.
 */
import * as THREE from 'three';
import { sampleHeart } from './shape.js';

export const DEFAULTS = {
  images: [],          // array of image URLs (or HTMLImageElement / ImageBitmap)
  shape: 'heart',      // 'heart' | 'globe'
  globe: 1,            // overall size: 1 = fills the container, <1 smaller, >1 bleeds past edges
  count: 40,           // how many photo cards on the surface (images repeat if fewer)
  size: 0.4,           // card size relative to spacing (0.3–0.95)
  variance: 0,         // random size variation (0–0.8)
  speed: -0.04,        // idle rotation; sign = direction, 0 = off
  sens: 0.5,           // drag sensitivity
  fade: 0,             // how much cards on the back fade into the background (0–1)
  desat: 0,            // how much cards on the back turn black & white (0–1)
  curve: 0,            // 0 = cards flat to the screen, 1 = cards follow the surface
  tilt: 0,             // resting tilt (radians, about -0.5…0.5)
  lift: 0.4,           // hover lift amount (0–2)
  background: '#000000', // fade target; also the canvas background unless transparent
  transparent: false,  // true = transparent canvas (fade still blends toward `background`)
  seed: 7,             // layout seed
  maxPixelRatio: 2,
  onSelect: null,      // optional: (index, imageIndex) => {} when a card is clicked
};

/* ---------- shader: billboard↔surface orientation, depth fade ---------- */
const VERT = `
  attribute vec4 aUv; varying vec2 vUv; varying float vDepth; uniform float uCurve;
  void main(){
    vUv = aUv.xy + uv * aUv.zw;
    mat4 m = modelViewMatrix * instanceMatrix;
    vec3 c = m[3].xyz;
    float sx = length(m[0].xyz), sy = length(m[1].xyz);
    vec3 toCam = normalize(-c);
    vec3 nr = normalize(m[2].xyz);
    if(dot(nr, toCam) < 0.0) nr = -nr;
    vec3 N = normalize(mix(toCam, nr, uCurve));
    vec3 up = mix(vec3(0.0,1.0,0.0), m[1].xyz / sy, uCurve);
    vec3 Y = normalize(up - N * dot(up, N));
    vec3 X = cross(Y, N);
    vec3 p = c + X * position.x * sx + Y * position.y * sy;
    float oz = (modelViewMatrix * vec4(0.,0.,0.,1.)).z;
    vDepth = clamp(c.z - oz, -1.0, 1.0);
    gl_Position = projectionMatrix * vec4(p, 1.0);
  }`;
const FRAG = `
  uniform sampler2D uMap; uniform vec3 uBg; uniform float uFade; uniform float uDesat;
  varying vec2 vUv; varying float vDepth;
  void main(){
    vec3 col = texture2D(uMap, vUv).rgb;
    float back = 1.0 - smoothstep(-0.35, 0.85, vDepth);
    float l = dot(col, vec3(0.299,0.587,0.114));
    vec3 c = mix(col, vec3(l), back * uDesat);
    c = mix(c, uBg, back * 0.9 * uFade);
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

export function createImageHeart(container, options = {}) {
  const P = { ...DEFAULTS, ...options };
  let seed = P.seed;
  const rnd = () => (seed = (seed * 16807) % 2147483647, (seed - 1) / 2147483646);

  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: P.transparent, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, P.maxPixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', touchAction: 'pan-y', cursor: 'grab' });
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  const group = new THREE.Group(); scene.add(group);
  const bg = new THREE.Color(P.background);
  scene.background = P.transparent ? null : bg;

  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uMap: { value: null }, uBg: { value: bg }, uFade: { value: P.fade }, uDesat: { value: P.desat }, uCurve: { value: P.curve } },
    vertexShader: VERT, fragmentShader: FRAG,
  });
  const geo = new THREE.PlaneGeometry(1, 1);
  let mesh = null, atlasTex = null, cards = [], sources = [], rects = [];
  const dummy = new THREE.Object3D(), UP = new THREE.Vector3(0, 1, 0), ZAX = new THREE.Vector3(0, 0, 1);

  /* ---------- atlas ---------- */
  const TILE = 400, PAD = 5;
  function buildAtlas() {
    const n = Math.min(sources.length, 256);
    if (!n) return [];
    const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols), W = cols * TILE, H = rows * TILE;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'); g.fillStyle = '#888'; g.fillRect(0, 0, W, H);
    const out = [];
    for (let i = 0; i < n; i++) {
      const im = sources[i], iw = im.width, ih = im.height, inner = TILE - PAD * 2;
      const s = Math.min(inner / iw, inner / ih), dw = iw * s, dh = ih * s;
      const x = (i % cols) * TILE + PAD + (inner - dw) / 2, y = Math.floor(i / cols) * TILE + PAD + (inner - dh) / 2;
      g.drawImage(im, x, y, dw, dh);
      out.push({ u: (x + 1) / W, v: 1 - (y + dh - 1) / H, w: (dw - 2) / W, h: (dh - 2) / H, asp: iw / ih });
    }
    if (atlasTex) atlasTex.dispose();
    atlasTex = new THREE.CanvasTexture(c);
    atlasTex.colorSpace = THREE.SRGBColorSpace;
    atlasTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    atlasTex.minFilter = THREE.LinearMipmapLinearFilter;
    mat.uniforms.uMap.value = atlasTex;
    return out;
  }

  function cardScale(c) {
    return THREE.MathUtils.lerp(1, P.hoverScale ?? 1 + P.lift * 0.18, c.lift);
  }

  function place(i) {
    const c = cards[i], k = c.lift * P.lift;
    dummy.position.copy(c.pos).addScaledVector(c.nrm, k * 0.07);
    dummy.up.copy(Math.abs(c.nrm.y) > 0.98 ? ZAX : UP);
    dummy.lookAt(dummy.position.clone().add(c.nrm));
    const scale = cardScale(c);
    dummy.scale.set(c.w * scale, c.h * scale, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }

  function build() {
    if (mesh) { group.remove(mesh); mesh.dispose(); mesh = null; }
    if (!rects.length) return;
    seed = P.seed;
    const n = Math.max(1, Math.round(P.count)), golden = Math.PI * (3 - Math.sqrt(5));
    const spacing = Math.sqrt(4 * Math.PI / n);
    const aUv = new Float32Array(n * 4);
    mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.geometry.setAttribute('aUv', new THREE.InstancedBufferAttribute(aUv, 4));
    const hs = P.shape === 'heart' ? sampleHeart(n, rnd) : null;
    const order = rects.map((_, k) => k);
    for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
    cards = [];
    for (let i = 0; i < n; i++) {
      let pos, nrm;
      if (hs) { pos = new THREE.Vector3().fromArray(hs[i].p); nrm = new THREE.Vector3().fromArray(hs[i].normal); }
      else {
        const y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y*y), th = i * golden + (rnd() - .5) * 0.35;
        nrm = new THREE.Vector3(Math.cos(th)*r, y, Math.sin(th)*r).normalize(); pos = nrm.clone();
      }
      const img = order[i % order.length], rc = rects[img];
      const s = spacing * P.size * (1 + (rnd() - .5) * 2 * P.variance * 0.6);
      cards.push({ pos, nrm, img, w: s * Math.sqrt(rc.asp), h: s / Math.sqrt(rc.asp), lift: 0, target: 0 });
      aUv.set([rc.u, rc.v, rc.w, rc.h], i * 4);
      place(i);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
    wake();
  }

  async function loadImages(list) {
    const out = await Promise.all(list.map(src => {
      if (typeof src !== 'string') return Promise.resolve(src);
      return new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
    }));
    return out.filter(Boolean);
  }

  /* ---------- sizing ---------- */
  function fit() {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const half = THREE.MathUtils.degToRad(camera.fov / 2), need = 1.18 / P.globe;
    camera.position.set(0, 0, Math.max(need / Math.tan(half), need / (Math.tan(half) * camera.aspect)));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    wake();
  }
  const ro = new ResizeObserver(fit); ro.observe(container);

  /* ---------- interaction ---------- */
  const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
  let yaw = 0, pitch = P.tilt, vYaw = 0, vPitch = 0, dragging = false, moved = 0, lx = 0, ly = 0, lt = 0;
  const pointer = new THREE.Vector2(); let pointerIn = false, hovered = -1;

  function setHover(i) {
    if (i === hovered) return;
    if (hovered >= 0 && cards[hovered]) cards[hovered].target = 0;
    hovered = i; if (i >= 0) cards[i].target = 1;
    canvas.style.cursor = dragging ? 'grabbing' : i >= 0 && P.onSelect ? 'pointer' : 'grab';
  }
  const onDown = e => {
    dragging = true; moved = 0; lx = e.clientX; ly = e.clientY; lt = performance.now();
    canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; wake();
  };
  const onMove = e => {
    const b = canvas.getBoundingClientRect();
    pointer.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1); pointerIn = true;
    if (dragging) {
      const now = performance.now(), dt = Math.max(now - lt, 1), k = 3.2 * P.sens / Math.min(b.width, b.height);
      const dx = (e.clientX - lx) * k, dy = (e.clientY - ly) * k;
      moved += Math.abs(e.clientX - lx) + Math.abs(e.clientY - ly);
      yaw += dx; pitch = THREE.MathUtils.clamp(pitch + dy, -0.9, 0.9);
      vYaw = dx / dt * 16.7; vPitch = dy / dt * 16.7;
      lx = e.clientX; ly = e.clientY; lt = now;
    }
    wake();
  };
  const onUp = () => {
    if (!dragging) return; dragging = false; canvas.style.cursor = 'grab';
    if (performance.now() - lt > 80) { vYaw *= 0.2; vPitch = 0; }
    if (moved < 6 && hovered >= 0 && P.onSelect) P.onSelect(hovered, cards[hovered].img);
    wake();
  };
  const onLeave = () => { pointerIn = false; setHover(-1); wake(); };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', onLeave);

  const vW = new THREE.Vector3(), vV = new THREE.Vector3();
  function pick() {
    const pe = camera.projectionMatrix.elements, oz = -camera.position.z;
    let best = -1, bestZ = -Infinity;
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      vW.copy(c.pos).applyMatrix4(group.matrixWorld);
      vV.copy(vW).applyMatrix4(camera.matrixWorldInverse);
      if (vV.z < oz) continue;
      vW.project(camera);
      const s = cardScale(c), hw = c.w * 0.5 * s * pe[0] / -vV.z, hh = c.h * 0.5 * s * pe[5] / -vV.z;
      if (Math.abs(pointer.x - vW.x) < hw && Math.abs(pointer.y - vW.y) < hh && vV.z > bestZ) { best = i; bestZ = vV.z; }
    }
    return best;
  }

  /* ---------- loop: pauses off-screen, in hidden tabs, and when settled ---------- */
  let visible = true, running = false, last = 0, alive = true, raf = 0;
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; wake(); }); io.observe(container);
  const onVis = () => wake(); document.addEventListener('visibilitychange', onVis);
  function wake() { if (alive && !running && visible && !document.hidden) { running = true; last = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(now) {
    const dt = Math.min((now - last) / 16.7, 3); last = now;
    const idle = reduceMQ.matches ? 0 : -P.speed * 0.01;
    if (!dragging) {
      vYaw += (idle - vYaw) * 0.04 * dt; yaw += vYaw * dt;
      vPitch *= Math.pow(0.9, dt); pitch += vPitch * dt;
      pitch += (P.tilt - pitch) * 0.02 * dt;
      pitch = THREE.MathUtils.clamp(pitch, -0.9, 0.9);
    }
    group.rotation.set(pitch, yaw, 0, 'XYZ'); group.updateMatrixWorld();
    if (!dragging && pointerIn && mesh) setHover(pick());
    let moving = false;
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i]; if (Math.abs(c.target - c.lift) < 0.001) continue;
      c.lift += (c.target - c.lift) * 0.18 * dt; moving = true; place(i);
    }
    if (moving) mesh.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
    const settled = !dragging && idle === 0 && Math.abs(vYaw) < 1e-5 && Math.abs(vPitch) < 1e-5 && Math.abs(P.tilt - pitch) < 1e-4 && !moving;
    if (alive && visible && !document.hidden && !settled) raf = requestAnimationFrame(tick); else running = false;
  }

  /* ---------- public API ---------- */
  const REBUILD = ['count', 'size', 'variance', 'shape', 'seed'];
  async function set(opts = {}) {
    Object.assign(P, opts);
    if ('fade' in opts) mat.uniforms.uFade.value = P.fade;
    if ('desat' in opts) mat.uniforms.uDesat.value = P.desat;
    if ('curve' in opts) mat.uniforms.uCurve.value = P.curve;
    if ('background' in opts) bg.set(P.background);
    if ('globe' in opts) fit();
    if ('images' in opts) { sources = await loadImages(P.images); rects = buildAtlas(); build(); }
    else if (REBUILD.some(k => k in opts)) build();
    wake();
  }
  function destroy() {
    alive = false; cancelAnimationFrame(raf);
    ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', onVis);
    canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp); canvas.removeEventListener('pointerleave', onLeave);
    if (mesh) mesh.dispose(); geo.dispose(); mat.dispose(); if (atlasTex) atlasTex.dispose();
    renderer.dispose(); canvas.remove();
  }

  fit();
  set({ images: P.images });
  return { set, destroy, get options() { return { ...P }; } };
}
