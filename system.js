'use strict';
// A small recommender that runs in the page. The code shown on the page is the code below, printed from the live functions.
{
const $ = id => document.getElementById(id);
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const normal = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const N = 20000, D = 24, C = 64, K = 100, Q = 60;
const r = rng(11);
const items = new Float32Array(N * D), centroids = new Float32Array(C * D), value = new Float32Array(N), lists = [];
const dot = (a, i, b, j) => { let s = 0; for (let d = 0; d < D; d++) s += a[i * D + d] * b[j * D + d]; return s; };
const unit = (a, i) => { const n = Math.sqrt(dot(a, i, a, i)) || 1; for (let d = 0; d < D; d++) a[i * D + d] /= n; };
const nearest = i => { let b = 0, m = -9; for (let c = 0; c < C; c++) { const s = dot(items, i, centroids, c); if (s > m) { m = s; b = c; } } return b; };
const topK = (scored, k) => scored.sort((a, b) => b.score - a.score).slice(0, k);

function retrieve(user, nprobe) {
  // visit only the clusters closest to the user
  const near = [];
  for (let c = 0; c < C; c++) {
    const score = dot(user, 0, centroids, c);
    near.push({ c, score });
  }

  const found = [];
  for (const { c } of topK(near, nprobe))
    for (const id of lists[c]) {
      const score = dot(user, 0, items, id);
      found.push({ id, score });
    }

  return topK(found, K);
}

function rank(candidates, w) {
  // trade engagement against revenue
  const scored = candidates.map(c => {
    const engagement = c.score;
    const revenue = value[c.id];
    const score = w * engagement + (1 - w) * revenue;
    return { id: c.id, engagement, revenue, score };
  });
  return topK(scored, 10);
}

function explore(arms, random) {
  // Thompson sampling: draw from each belief,
  // show the title with the highest draw
  let best = 0, high = -1;
  arms.forEach(({ wins, losses }, i) => {
    const n = wins + losses + 2;
    const p = (wins + 1) / n;
    const sd = Math.sqrt(p * (1 - p) / (n + 1));
    const draw = p + sd * normal(random);
    if (draw > high) { high = draw; best = i; }
  });
  return best;
}

function evaluate(log) {
  // value of a new version from the old one's log
  let w = 0, wr = 0;
  for (const { weight, reward } of log) {
    w += weight;
    wr += weight * reward;
  }
  const mean = wr / w;

  let v = 0;
  for (const { weight, reward } of log)
    v += (weight * (reward - mean)) ** 2;
  return { mean, error: 1.96 * Math.sqrt(v) / w };
}

const build = () => {
  const mid = new Float32Array(90 * D);
  for (let i = 0; i < 90; i++) { for (let d = 0; d < D; d++) mid[i * D + d] = normal(r); unit(mid, i); }
  for (let i = 0; i < N; i++) { const m = r() * 90 | 0; for (let d = 0; d < D; d++) items[i * D + d] = mid[m * D + d] + .2 * normal(r); unit(items, i); value[i] = Math.min(1, Math.max(0, .45 + .2 * normal(r))); }
  for (let c = 0; c < C; c++) for (let d = 0; d < D; d++) centroids[c * D + d] = items[c * 311 * D + d];
  for (let t = 0; t < 5; t++) {
    const s = new Float32Array(C * D);
    for (let i = 0; i < N; i += 5) { const c = nearest(i); for (let d = 0; d < D; d++) s[c * D + d] += items[i * D + d]; }
    for (let c = 0; c < C; c++) { if (!dot(s, c, s, c)) continue; for (let d = 0; d < D; d++) centroids[c * D + d] = s[c * D + d]; unit(centroids, c); }
  }
  for (let c = 0; c < C; c++) lists.push([]);
  for (let i = 0; i < N; i++) lists[nearest(i)].push(i);
};
const users = [];
const makeUsers = () => { for (let u = 0; u < Q; u++) { const v = new Float32Array(D), i = r() * N | 0; for (let d = 0; d < D; d++) v[d] = items[i * D + d] + .2 * normal(r); unit(v, 0); users.push(v); } };
// mean time of one call in microseconds, over enough calls to be above the clock's resolution
const time = f => { let n = 0; const t = performance.now(); let e; do { f(n++); e = performance.now() - t; } while (e < 14); return e / n * 1000; };
const us = t => t >= 1000 ? (t / 1000).toFixed(t < 9950 ? 1 : 0) + ' ms' : (t < 9.95 ? t.toFixed(1) : Math.round(t)) + ' µs';
const num = v => Math.round(v).toLocaleString('en-US');
const pct = v => (100 * v).toFixed(1) + '%';

const W = 440, H = 300, L = 46, B = 40, X = v => L + v * (W - L - 14), Y = v => H - B - v * (H - B - 16);
const text = (x, y, s, a = 'start', c = '') => `<text x="${x}" y="${y}" text-anchor="${a}" ${c}>${s}</text>`;
const axes = (xl, yl, x0, x1, y0, y1) => `<path d="M${L} 12V${H - B}H${W - 14}" fill="none" stroke="#111"/>` + text(L, H - 20, x0) + text(W - 14, H - 20, x1, 'end') + text((L + W) / 2, H - 4, xl, 'middle') + text(L - 6, H - B, y0, 'end') + text(L - 6, 20, y1, 'end') + text(L + 8, 20, yl);
const line = (pts, s = '#111', w = 2) => `<path d="M${pts.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}" fill="none" stroke="${s}" stroke-width="${w}"/>`;
const mark = (x, y) => `<circle cx="${x}" cy="${y}" r="7" fill="#ab1727"/>`;
const PROBE = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64];
let curve, front, exact, warm, state = [5, 50, 600, 60], open = 0;

const arms = n => {
  const q = rng(5), rate = [.31, .36, .42, .47, .56], a = rate.map(() => ({ wins: 0, losses: 0 })); let right = 0;
  for (let i = 0; i < n; i++) { const k = explore(a, q); q() < rate[k] ? a[k].wins++ : a[k].losses++; right += k === 4; }
  return { a, rate, right };
};
const logs = (() => { const q = rng(23), out = []; for (let i = 0; i < 20000; i++) { const good = q() < .3; out.push({ weight: good ? 2 : .4 / .7, reward: +(q() < (good ? .34 : .26)) }); } return out; })();
const size = v => Math.round(100 * 200 ** (v / 100));

const stages = [
  { fn: retrieve, label: 'Clusters visited', min: 0, max: PROBE.length - 1,
    say: 'Find 100 good candidates among 20,000 titles without scoring all of them. The titles are grouped into 64 clusters, and only the nearest few are searched. The red dot is your setting.',
    view: v => {
      const p = PROBE[v], c = curve[v], t = time(i => retrieve(users[i % Q], p));
      return { t, out: p + ' of 64', svg: axes('share of titles scored', 'top 10 found', '0', '100%', '0', '1') + line(curve.map(k => [X(k.scan), Y(k.recall)])) + curve.map(k => `<circle cx="${X(k.scan)}" cy="${Y(k.recall)}" r="3"/>`).join('') + mark(X(c.scan), Y(c.recall)),
        rows: [['Top 10 found', pct(c.recall)], ['Titles scored', num(c.scan * N)], ['Time per request', us(t)], ['Time to score all', us(exact)]] };
    } },
  { fn: rank, label: 'Weight on engagement', min: 0, max: 100,
    say: 'Order the candidates for two goals that pull apart. Each point on the curve is a ranking that cannot improve one goal without giving up some of the other. The red dot is your setting.',
    view: v => {
      const w = v / 100, c = slate(w), t = time(i => rank(warm[i % Q], w)), e = front.map(k => k.e), m = front.map(k => k.m);
      const x = k => X(.06 + .88 * (k - Math.min(...e)) / (Math.max(...e) - Math.min(...e))), y = k => Y(.06 + .84 * (k - Math.min(...m)) / (Math.max(...m) - Math.min(...m)));
      return { t, out: w.toFixed(2), svg: axes('engagement', 'revenue', 'low', 'high', 'low', 'high') + line(front.map(k => [x(k.e), y(k.m)])) + mark(x(c.e), y(c.m)),
        rows: [['Engagement score', c.e.toFixed(3)], ['Revenue score', c.m.toFixed(3)], ['Candidates in, titles out', '100, 10'], ['Time per request', us(t)]] };
    } },
  { fn: explore, label: 'Requests so far', min: 0, max: 3000,
    say: 'New titles have no history, so the system tries them to learn what people play. Each curve is its guess about one title, and narrower means surer. The best title is red.',
    view: v => {
      const { a, right } = arms(v), q = rng(3), t = time(() => explore(a, q)); let top = 0;
      const ds = a.map(k => { const n = k.wins + k.losses + 2, p = (k.wins + 1) / n, l = []; for (let i = 0; i <= 120; i++) { const x = Math.min(.999, Math.max(.001, i / 120)); l.push(k.wins * Math.log(x / p) + k.losses * Math.log((1 - x) / (1 - p))); } const m = Math.max(...l), e = l.map(z => Math.exp(z - m)), s = e.reduce((f, g) => f + g, 0); return e.map(z => z / s); });
      ds.forEach(d => top = Math.max(top, ...d)); top = Math.max(top, .02);
      return { t, out: num(v), svg: axes('play rate', 'how likely', '0', '1', '', '') + ds.map((d, i) => line(d.map((z, j) => [X(j / 120), Y(z / top * .9)]), i === 4 ? '#ab1727' : '#111', i === 4 ? 3 : 1.4)).join(''),
        rows: [['Shown the best title', v ? pct(right / v) : 'no data'], ['Plays', num(a.reduce((s, k) => s + k.wins, 0))], ['Memory per title', '2 counters'], ['Time per decision', us(t)]] };
    } },
  { fn: evaluate, label: 'Records used', min: 0, max: 100,
    say: 'Predict how a new version would do, using records from the old one. The shaded band is the uncertainty. It ships only when the whole band is above the dashed line.',
    view: v => {
      const n = size(v), log = logs.slice(0, n), e = evaluate(log), base = .284, t = time(() => evaluate(log)), y = k => Y(Math.min(1, Math.max(0, (k - .2) / .2)));
      const f = Array.from({ length: 41 }, (_, i) => ({ x: X(i / 40), ...evaluate(logs.slice(0, size(i * 2.5))) })), ok = e.mean - e.error > base;
      return { t, out: num(n), svg: axes('records used, log scale', 'play rate', '100', '20,000', '.2', '.4') + `<path d="M${f.map(k => k.x + ' ' + y(k.mean + k.error)).join('L')}L${f.slice().reverse().map(k => k.x + ' ' + y(k.mean - k.error)).join('L')}Z" fill="#1a4b8c" fill-opacity=".16"/>` + line(f.map(k => [k.x, y(k.mean)]), '#1a4b8c') + `<path d="M${L} ${y(base)}H${W - 14}" stroke="#111" stroke-dasharray="5 4"/>` + text(W - 14, y(base) + 18, 'current version', 'end') + mark(X(v / 100), y(e.mean)),
        rows: [['New version', pct(e.mean) + ' ± ' + (100 * e.error).toFixed(1)], ['Current version', pct(base)], ['Decision', ok ? 'Ship it' : 'Keep collecting'], ['Time to evaluate', us(t)]] };
    } }
];
const slate = w => { let e = 0, m = 0; warm.forEach(c => rank(c, w).forEach(k => { e += k.engagement; m += k.revenue; })); return { e: e / Q / 10, m: m / Q / 10 }; };
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const paint = f => esc(f.toString()).replace(/(\/\/[^\n]*)|\b(function|const|let|for|of|return|if)\b/g, (m, c) => c ? `<i>${c}</i>` : `<b>${m}</b>`);
const tabs = [...document.querySelectorAll('#stages button')];
const show = () => {
  const s = stages[open], v = s.view(state[open]);
  $('plot').innerHTML = v.svg; $('knobo').textContent = v.out; $('knob').setAttribute('aria-valuetext', v.out);
  $('facts').innerHTML = v.rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  tabs[open].querySelector('small').textContent = us(v.t);
};
const pick = i => {
  open = i; const s = stages[i], k = $('knob');
  tabs.forEach((t, j) => { t.setAttribute('aria-selected', j === i); t.tabIndex = j === i ? 0 : -1; });
  $('panel').setAttribute('aria-labelledby', tabs[i].id);
  $('say').textContent = s.say; $('code').innerHTML = paint(s.fn); $('knobl').textContent = s.label;
  k.min = s.min; k.max = s.max; k.value = state[i]; show();
};
let begun = false;
const start = () => {
  if (begun) return; begun = true;
  build(); makeUsers();
  const truth = users.map(u => retrieve(u, C).slice(0, 10).map(k => k.id));
  curve = PROBE.map(p => { let hit = 0, scan = 0; users.forEach((u, i) => { const got = new Set(retrieve(u, p).slice(0, 10).map(k => k.id)); hit += truth[i].filter(k => got.has(k)).length; scan += topK(Array.from({ length: C }, (_, c) => ({ c, score: dot(u, 0, centroids, c) })), p).reduce((s, k) => s + lists[k.c].length, 0); }); return { recall: hit / Q / 10, scan: scan / Q / N }; });
  exact = time(i => retrieve(users[i % Q], C)); warm = users.map(u => retrieve(u, 8));
  front = Array.from({ length: 41 }, (_, i) => slate(i / 40));
  stages.forEach((s, i) => tabs[i].querySelector('small').textContent = us(s.view(state[i]).t));
  tabs.forEach((t, i) => { t.onclick = () => pick(i); t.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const j = (i + d + 4) % 4; pick(j); tabs[j].focus(); } }; });
  let wait; $('knob').oninput = e => { state[open] = +e.target.value; cancelAnimationFrame(wait); wait = requestAnimationFrame(show); };
  pick(0); $('system').classList.add('ready');
};
// let the page draw first, unless the reader gets here sooner
setTimeout(start, 600);
new IntersectionObserver(e => { if (e[0].isIntersecting) start(); }, { rootMargin: '-120px' }).observe($('system'));
}
