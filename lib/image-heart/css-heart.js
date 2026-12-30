import { sampleHeart } from './shape.js';

// Lightweight fallback for browsers without WebGL or access to Three.js.
export function createCssHeart(container, {images, count, size, globe, speed, sens, hoverScale = 1.08}) {
  let seed = 7;
  const random = () => ((seed = seed * 16807 % 2147483647) - 1) / 2147483646;
  const points = sampleHeart(count, random);
  const photos = images.slice();
  for (let i = photos.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [photos[i], photos[j]] = [photos[j], photos[i]];
  }

  const group = document.createElement('div');
  group.className = 'photo-cloud';
  group.style.setProperty('--hover-scale', hoverScale);
  const unit = 50 * globe / 1.18;
  const side = unit * size * Math.sqrt(4 * Math.PI / count);
  for (const [i, {p: [x,y,z], normal: [nx,ny,nz]}] of points.entries()) {
    const img = new Image();
    img.alt = '';
    img.onload = () => {
      img.style.width = side * Math.sqrt(img.naturalWidth / img.naturalHeight) + 'cqh';
    };
    img.src = photos[i % photos.length];
    img.draggable = false;
    img.style.setProperty('--placement', 'translate3d(' + x*unit + 'cqh,' + -y*unit + 'cqh,' + z*unit +
      'cqh) rotateY(' + Math.atan2(nx,nz) + 'rad) rotateX(' + Math.asin(ny) + 'rad)');
    group.append(img);
  }
  container.classList.add('css-heart');
  container.replaceChildren(group);
  let angle = 0, velocity = 0, dragging = false, previous = 0, frame;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function render(now) {
    const dt = Math.min(50, now - previous);
    previous = now;
    if (!dragging) {
      const idle = reduced.matches ? 0 : -speed * 0.0006;
      velocity += (idle - velocity) * (1 - Math.exp(-dt / 380));
      angle += velocity * dt;
    }
    group.style.transform = 'rotateY(' + angle + 'rad)';
    frame = requestAnimationFrame(render);
  }
  const visibility = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (entry.isIntersecting) frame = requestAnimationFrame(render);
  });
  visibility.observe(container);

  let x, last;
  container.addEventListener('pointerdown', e => {
    container.setPointerCapture(e.pointerId);
    dragging = true;
    velocity = 0;
    x = e.clientX;
    last = e.timeStamp;
  });
  container.addEventListener('pointermove', e => {
    if (!dragging || !container.hasPointerCapture(e.pointerId)) return;
    const delta = (e.clientX - x) * 3.2 * sens / container.clientHeight;
    angle += delta;
    velocity = delta / Math.max(e.timeStamp - last, 8);
    x = e.clientX;
    last = e.timeStamp;
  });
  container.addEventListener('lostpointercapture', e => {
    dragging = false;
    if (reduced.matches || e.timeStamp - last > 80) velocity = 0;
  });
}
