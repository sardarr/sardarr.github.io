'use strict';
// 20,000 points on a sphere, drawn on a plain canvas. The nearest 250 to the pointer come from a real clustered search each frame.
{
const cv = document.getElementById('globe'), g = cv.getContext('2d');
{
  const N = 20000, C = 128, PROBE = 14, K = 250;
  let seed = 7;
  const r = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const normal = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const unit = v => { const n = Math.hypot(...v); return v.map(x => x / n); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const anywhere = () => unit([normal(), normal(), normal()]);
  const from = new Float32Array(N * 3), to = new Float32Array(N * 3), wait = new Float32Array(N);

  // two smooth random fields; points slide to where a field is zero, which leaves a web of strands
  const field = () => Array.from({ length: 7 }, () => { const d = anywhere(), f = 2.2 + 3.6 * r(); return [d[0] * f, d[1] * f, d[2] * f, r() * 6.28]; });
  const webs = [field(), field()];
  for (let i = 0; i < N; i++) {
    let p = anywhere(); const f = webs[r() < .62 ? 0 : 1], pull = r() < .14 ? 0 : 1 - .3 * r() ** 3; from.set(p, i * 3);
    for (let n = 0; n < 7 && pull; n++) {
      let v = 0, x = 0, y = 0, z = 0;
      for (const w of f) { const a = w[0] * p[0] + w[1] * p[1] + w[2] * p[2] + w[3], c = Math.cos(a); v += Math.sin(a); x += c * w[0]; y += c * w[1]; z += c * w[2]; }
      const k = Math.max(-.12, Math.min(.12, v / (x * x + y * y + z * z + 6) * 1.1)) * pull;
      p = unit([p[0] - k * x, p[1] - k * y, p[2] - k * z]);
    }
    const e = .006 + .05 * r() ** 4; to.set(unit(p.map(x => x + e * normal())), i * 3);
    wait[i] = Math.min(1, Math.max(0, .5 - .45 * p[1] + .06 * normal()));
  }

  // index: evenly spread centers, each with its list of points
  const mid = new Float32Array(C * 3), lists = Array.from({ length: C }, () => []);
  for (let c = 0; c < C; c++) { const z = 1 - (2 * c + 1) / C, a = c * 2.399963, s = Math.sqrt(1 - z * z); mid.set([s * Math.cos(a), s * Math.sin(a), z], c * 3); }
  const dot = (a, i, q) => a[i * 3] * q[0] + a[i * 3 + 1] * q[1] + a[i * 3 + 2] * q[2];
  for (let i = 0; i < N; i++) { const p = to.subarray(i * 3, i * 3 + 3); let b = 0, m = -2; for (let c = 0; c < C; c++) { const s = dot(mid, c, p); if (s > m) { m = s; b = c; } } lists[b].push(i); }
  let scored = 0;
  const search = q => {
    const near = []; for (let c = 0; c < C; c++) near.push([dot(mid, c, q), c]);
    near.sort((a, b) => b[0] - a[0]);
    const found = []; for (let p = 0; p < PROBE; p++) for (const i of lists[near[p][1]]) found.push([dot(to, i, q), i]);
    scored = found.length;
    return found.sort((a, b) => b[0] - a[0]).slice(0, K);
  };

  // depth goes from pale and small at the back to dark and large in front
  const DEPTH = 14, layer = Array.from({ length: DEPTH }, () => new Float32Array(N * 2)), count = new Int32Array(DEPTH);
  const ink = Array.from({ length: DEPTH }, (_, k) => { const f = (k + .5) / DEPTH, v = Math.round(17 + 238 * (1 - (.09 + .86 * f * f))); return `rgb(${v},${v},${v})`; });
  const ease = t => t * t * t * (t * (6 * t - 15) + 10);

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 1, H = 1, D = 1, spin = .6, last = 0, seen = true, ptr = null, q = null, born = 0, spent = 0, runs = 0, told = 0, step = 1, cost = 0;
  const radius = () => Math.min(W, H) * .5 / 1.14;
  const size = () => { D = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * D; cv.height = H * D; g.setTransform(D, 0, 0, D, 0, 0); if (still) requestAnimationFrame(frame); };
  // columns of the rotation: turn about the vertical axis, then tilt
  const turn = () => { const a = Math.cos(spin), b = Math.sin(spin), c = Math.cos(.38), d = Math.sin(.38); return [a, d * b, -c * b, 0, c, d, b, -d * a, c * a]; };
  const frame = now => {
    const dt = Math.min(50, now - last || 16); last = now;
    if (!born) born = now;
    const T = still ? 1 : Math.min(1, (now - born - 500) / 3600), age = still ? 1 : Math.min(1, Math.max(0, (now - born - 3900) / 700));
    if (!still) spin += dt * (ptr ? .00004 : .00013) + dt * .0006 * (1 - Math.max(0, T)) ** 2;
    const R = turn();
    let v = ptr || [.42 * Math.sin(now / 2300) + .1, .4 * Math.sin(now / 3100 + 1)];
    const n = Math.hypot(v[0], v[1]); if (n > .96) v = v.map(x => x * .96 / n);
    const s = [v[0], v[1], Math.sqrt(1 - v[0] ** 2 - v[1] ** 2)], want = [0, 3, 6].map(i => R[i] * s[0] + R[i + 1] * s[1] + R[i + 2] * s[2]);
    q = q && !still ? unit(q.map((x, i) => x + (want[i] - x) * Math.min(1, dt / (ptr ? 60 : 160)))) : want;
    const began = performance.now(), rad = radius(), cx = W / 2, cy = H / 2;
    const flat = p => { const x = R[0] * p[0] + R[3] * p[1] + R[6] * p[2], y = R[1] * p[0] + R[4] * p[1] + R[7] * p[2], z = R[2] * p[0] + R[5] * p[1] + R[8] * p[2], k = rad * (1 + .12 * z); return [cx + x * k, cy - y * k, z]; };
    g.clearRect(0, 0, W, H); count.fill(0);
    for (let i = 0; i < N; i += step) {
      const o = i * 3; let a = to[o], b = to[o + 1], c = to[o + 2], out = 1;
      if (T < 1) {
        const t = ease(Math.min(1, Math.max(0, T * 1.7 - wait[i] * .7)));
        a = from[o] + (a - from[o]) * t; b = from[o + 1] + (b - from[o + 1]) * t; c = from[o + 2] + (c - from[o + 2]) * t;
        out = (1 + .1 * Math.sin(Math.PI * t)) / (Math.sqrt(a * a + b * b + c * c) || 1); a *= out; b *= out; c *= out;
      }
      const x = R[0] * a + R[3] * b + R[6] * c, y = R[1] * a + R[4] * b + R[7] * c, z = R[2] * a + R[5] * b + R[8] * c, k = rad * (1 + .12 * z);
      const l = Math.min(DEPTH - 1, Math.max(0, (z + 1) * .5 * DEPTH | 0)), n = count[l]++ * 2;
      layer[l][n] = cx + x * k; layer[l][n + 1] = cy - y * k;
    }
    const unitSize = Math.max(.8, rad / 330);
    for (let l = 0; l < DEPTH; l++) { const w = unitSize * (.85 + .8 * l / DEPTH), a = layer[l], n = count[l] * 2; g.fillStyle = ink[l]; for (let i = 0; i < n; i += 2) g.fillRect(a[i], a[i + 1], w, w); }
    if (age > 0) {
      const t = performance.now(), hit = search(q); spent += performance.now() - t; runs++;
      const dotSize = Math.max(1.1, rad / 190), tip = flat(q.map(x => x * 1.24)), at = hit.map(([, i]) => flat(to.subarray(i * 3, i * 3 + 3)));
      g.strokeStyle = g.fillStyle = '#ab1727'; g.lineWidth = .7; g.globalAlpha = .34 * age;
      g.beginPath(); at.forEach(p => { g.moveTo(tip[0], tip[1]); g.lineTo(p[0], p[1]); }); g.stroke();
      g.globalAlpha = age; g.beginPath(); at.forEach(p => { g.moveTo(p[0] + dotSize, p[1]); g.arc(p[0], p[1], dotSize, 0, 7); }); g.moveTo(tip[0] + dotSize * 3, tip[1]); g.arc(tip[0], tip[1], dotSize * 3, 0, 7); g.fill(); g.globalAlpha = 1;
      if (now - told > 900 && runs > 20 || still) { const e = spent / runs; document.getElementById('found').textContent = `The nearest 250 of 20,000 points, found by scoring ${scored.toLocaleString('en-US')}` + (e > .005 ? ` in ${e.toFixed(2)} ms.` : '.'); told = now; spent = runs = 0; }
    }
    // a slow device draws every other point; the search still covers all of them
    cost += (performance.now() - began - cost) * .05; if (cost > 13) step = 2;
    if (seen && !still) requestAnimationFrame(frame);
  };
  const move = e => { const b = cv.getBoundingClientRect(); ptr = [(e.clientX - b.left - b.width / 2) / radius(), (b.top + b.height / 2 - e.clientY) / radius()]; if (Math.hypot(...ptr) > 1.25) ptr = null; if (still) requestAnimationFrame(frame); };
  cv.addEventListener('pointermove', move); cv.addEventListener('pointerdown', move);
  cv.addEventListener('pointerleave', () => { ptr = null; });
  new ResizeObserver(size).observe(cv);
  new IntersectionObserver(e => { const was = seen; seen = e[0].isIntersecting; if (seen && !was) requestAnimationFrame(frame); }).observe(cv);
  size(); if (!still) requestAnimationFrame(frame);
}
}
