// Shared surface sampling for the WebGL renderer and its CSS fallback.
function heart(x, y, z) {
  const a = x*x + 2.25*z*z + y*y - 1;
  return a*a*a - x*x*y*y*y - 0.1125*z*z*y*y*y;
}

let surface;
function heartPoints() {
  const count = 5000;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const points = [];
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++) {
    const dy = 1 - (i + 0.5) / count * 2;
    const r = Math.sqrt(1 - dy*dy);
    const dx = Math.cos(i * golden) * r;
    const dz = Math.sin(i * golden) * r;
    // Intersect a ray from the origin with the implicit heart surface.
    let lo = 2;
    while (lo > 0 && heart(dx*lo, dy*lo, dz*lo) > 0) lo -= 0.02;
    let hi = lo + 0.02;
    for (let k = 0; k < 24; k++) {
      const t = (lo + hi) / 2;
      if (heart(dx*t, dy*t, dz*t) > 0) hi = t;
      else lo = t;
    }
    const t = (lo + hi) / 2;
    const x = t * dx, y = t * dy, z = t * dz, e = 0.001;
    const nx = heart(x+e,y,z) - heart(x-e,y,z);
    const ny = heart(x,y+e,z) - heart(x,y-e,z);
    const nz = heart(x,y,z+e) - heart(x,y,z-e);
    const length = Math.hypot(nx,ny,nz) * (nx*x + ny*y + nz*z < 0 ? -1 : 1);
    const p = [x, y, z];
    p.forEach((v, j) => {
      min[j] = Math.min(min[j], v);
      max[j] = Math.max(max[j], v);
    });
    points.push({ p, normal: [nx/length, ny/length, nz/length] });
  }
  const scale = 2 / Math.max(max[0]-min[0], max[1]-min[1], (max[2]-min[2])*1.6);
  for (const point of points) {
    point.p = point.p.map((v, j) => (v - (min[j]+max[j])/2) * scale);
  }
  return points;
}

export function sampleHeart(count, random) {
  surface ??= heartPoints();
  const nearest = new Float32Array(surface.length).fill(Infinity);
  const samples = [];
  let current = Math.floor(random() * surface.length);
  for (let i = 0; i < count; i++) {
    samples.push(surface[current]);
    const [x,y,z] = surface[current].p;
    let farthest = -1;
    for (let j = 0; j < surface.length; j++) {
      const p = surface[j].p;
      const distance = (x-p[0])**2 + (y-p[1])**2 + (z-p[2])**2;
      if (distance < nearest[j]) nearest[j] = distance;
      if (nearest[j] > farthest) {
        farthest = nearest[j];
        current = j;
      }
    }
  }
  return samples;
}
