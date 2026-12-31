'use strict';
{
const $ = id => document.getElementById(id);
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const normal = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
// Marsaglia-Tsang gamma sampler, valid for shape >= 1
const gamma = (k, r) => { const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d); for (;;) { const x = normal(r), v = (1 + c * x) ** 3; if (v > 0 && Math.log(1 - r()) < .5 * x * x + d - d * v + d * Math.log(v)) return d * v; } };
const beta = (a, b, r) => { const x = gamma(a, r); return x / (x + gamma(b, r)); };
const argmax = a => a.reduce((m, v, i) => v > a[m] ? i : m, 0);
const sum = a => a.reduce((x, y) => x + y, 0);
// Discounted Thompson sampling on drifting arms
if ($('ridge')) {
  const cv = $('ridge'), g = cv.getContext('2d'), r = rng(Date.now());
  const K = 5, G = .985, N = 44, M = 170, STEP = 12;
  const sig = z => 1 / (1 + Math.exp(-z));
  const target = [-1.9, -.9, 0, .8, 1.7], z = [...target], A = Array(K).fill(0), B = Array(K).fill(0);
  let pulls = 0, hits = [], rows = [], paused = false, seen = true, frac = 0, last = 0, W = 0, H = 0;
  const shuffle = () => { for (let i = K - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [target[i], target[j]] = [target[j], target[i]]; } };
  const pull = () => {
    for (let a = 0; a < K; a++) z[a] += .02 * (target[a] - z[a]) + .035 * normal(r);
    const a = argmax(A.map((_, i) => beta(1 + A[i], 1 + B[i], r))), win = r() < sig(z[a]);
    for (let i = 0; i < K; i++) { A[i] *= G; B[i] *= G; }
    win ? A[a]++ : B[a]++;
    pulls++; hits.push(a === argmax(z)); if (hits.length > 200) hits.shift();
  };
  const belief = () => {
    const h = new Float32Array(M);
    for (let a = 0; a < K; a++) {
      const l = []; let mx = -1e9;
      for (let i = 0; i < M; i++) { const x = (i + .5) / M; l[i] = A[a] * Math.log(x) + B[a] * Math.log(1 - x); mx = Math.max(mx, l[i]); }
      let s = 0; for (let i = 0; i < M; i++) s += l[i] = Math.exp(l[i] - mx);
      for (let i = 0; i < M; i++) h[i] += Math.max(0, l[i] / s * M - .75) ** .72;
    }
    for (let i = 0; i < M; i++) h[i] = h[i] / 6 * Math.min(1, i / 9, (M - 1 - i) / 9);
    return h;
  };
  const advance = () => { for (let i = 0; i < STEP; i++) pull(); rows.unshift(belief()); if (rows.length > N + 1) rows.pop(); };
  const draw = () => {
    g.clearRect(0, 0, W, H);
    const bot = H - 34, top = H * .4, amp = Math.min(H * .5, 250);
    for (let i = rows.length - 1; i >= 0; i--) {
      const t = Math.min(1, Math.max(0, (i - 1 + frac) / N)), p = 1 - (1 - t) ** 1.35, y = bot + (top - bot) * p;
      const w = Math.min(W - 24, 1180) * (1 - .22 * p), x0 = (W - w) / 2, k = amp * (1 - .4 * p) * (i ? 1 : frac), h = rows[i];
      g.beginPath();
      for (let j = 0; j < M; j++) g.lineTo(x0 + j / (M - 1) * w, y - h[j] * k);
      g.fillStyle = '#fff'; g.fill();
      g.strokeStyle = '#111'; g.lineWidth = 1.7 - .95 * p; g.stroke();
    }
    const best = argmax(z), w = Math.min(W - 24, 1180), x0 = (W - w) / 2;
    z.forEach((v, a) => { g.fillStyle = a === best ? '#b5121b' : '#111'; g.fillRect(x0 + sig(v) * w - 1, bot + 8, a === best ? 3 : 1.5, a === best ? 20 : 11); });
  };
  const stat = () => $('stat').textContent = `So far: ${pulls.toLocaleString('en-US')} pulls, and the best arm in ${Math.round(100 * sum(hits.map(Number)) / hits.length)}% of the last ${hits.length}.`;
  const size = () => { const d = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); draw(); };
  const tick = now => {
    const dt = Math.min(60, now - last); last = now;
    if (!paused && seen) { frac += dt / 420; while (frac >= 1) { frac--; advance(); stat(); } draw(); }
    requestAnimationFrame(tick);
  };
  const setPause = v => { paused = v; $('pause').textContent = v ? 'Play' : 'Pause'; };
  for (let i = 0; i <= N; i++) { if (i === 22) shuffle(); advance(); }
  frac = 1; stat();
  $('pause').onclick = () => setPause(!paused);
  $('shock').onclick = () => { const old = argmax(target); do shuffle(); while (argmax(target) === old); target.forEach((v, a) => z[a] = v); if (paused) { for (let i = 0; i < 12; i++) advance(); frac = 1; stat(); draw(); } };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) setPause(true);
  new ResizeObserver(size).observe(cv);
  new IntersectionObserver(e => seen = e[0].isIntersecting).observe(cv);
  requestAnimationFrame(tick);
}

const onSize = (el, f) => new ResizeObserver(f).observe(el);
const DASH = ['', '9 5', '2 4', ''], INK = ['#b5121b', '#111', '#111', '#999'];

// Gridworld: value iteration
if ($('grid')) {
  const R = 3, C = 4, G = .9, D = [[-1, 0], [0, 1], [1, 0], [0, -1]], wall = '1,1', end = { '0,3': 10, '1,3': -10 };
  let V, k;
  const key = (r, c) => `${r},${c}`;
  const move = (r, c, a) => { const y = r + D[a][0], x = c + D[a][1]; return y < 0 || y >= R || x < 0 || x >= C || key(y, x) === wall ? key(r, c) : key(y, x); };
  const value = s => s in end ? end[s] : -1 + G * V[s];
  const q = (r, c, a) => { const p = $('slip').value / 100; return (1 - p) * value(move(r, c, a)) + p / 2 * (value(move(r, c, (a + 1) % 4)) + value(move(r, c, (a + 3) % 4))); };
  const cells = []; for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (key(r, c) !== wall && !(key(r, c) in end)) cells.push([r, c]);
  const sweep = () => { const n = {}; let d = 0; for (const [r, c] of cells) { const s = key(r, c); n[s] = Math.max(...D.map((_, a) => q(r, c, a))); d = Math.max(d, Math.abs(n[s] - V[s])); } V = n; k++; return d; };
  const zero = () => { V = Object.fromEntries(cells.map(([r, c]) => [key(r, c), 0])); k = 0; };
  const solve = () => { while (sweep() > 1e-4 && k < 500); };
  const draw = () => {
    let o = '';
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const s = key(r, c), x = 1 + c * 159.5, y = 1 + r * 160, m = x + 79.75, w = s === wall;
      o += `<rect x="${x}" y="${y}" width="159.5" height="160" fill="${w ? '#111' : '#fff'}" stroke="#111"/>`;
      if (s in end) { o += `<text x="${m}" y="${y + 92}" text-anchor="middle" style="font-size:38px;fill:${end[s] > 0 ? '#111' : '#b5121b'}">${end[s] > 0 ? '+10' : '−10'}</text>`; continue; }
      if (w) continue;
      if (k) { const a = argmax(D.map((_, i) => q(r, c, i))); o += `<path d="M0 17V-17M-8 -8L0 -17L8 -8" transform="translate(${m} ${y + 52}) rotate(${a * 90})" fill="none" stroke="#111" stroke-width="2.4"/>`; }
      o += `<text x="${m}" y="${y + 122}" text-anchor="middle" style="font-size:29px">${V[s].toFixed(2).replace('-', '−')}</text>`;
      if (s === '2,0') o += `<text x="${x + 9}" y="${y + 150}" style="font-size:18px">start</text>`;
    }
    $('grid').innerHTML = o; $('sweeps').textContent = `${k} sweep${k === 1 ? '' : 's'}`; $('slipo').textContent = ($('slip').value / 100).toFixed(2);
  };
  $('sweep').onclick = () => { sweep(); draw(); };
  $('solve').onclick = () => { solve(); draw(); };
  $('zero').onclick = () => { zero(); draw(); };
  $('slip').oninput = () => { zero(); solve(); draw(); };
  zero(); solve(); draw();
}

// Regret race
if ($('racef')) {
  const T = 1000, RUNS = 60, K = 5, names = ['Thompson', 'UCB1', 'ε-greedy', 'Random'];
  let seed = 7, curves = [];
  const run = () => {
    const gap = $('gap').value / 100, eps = $('eps').value / 100, r = rng(seed);
    $('gapo').textContent = gap.toFixed(2); $('epso').textContent = eps.toFixed(2);
    curves = names.map(() => new Float64Array(T));
    for (let q = 0; q < RUNS; q++) {
      const p = Array.from({ length: K }, () => .2 + .2 * r()), b = r() * K | 0; p[b] = 0; p[b] = Math.max(...p) + gap;
      names.forEach((_, m) => {
        const n = Array(K).fill(0), w = Array(K).fill(0); let reg = 0;
        for (let t = 0; t < T; t++) {
          let a;
          if (m === 0) a = argmax(n.map((c, i) => beta(1 + w[i], 1 + c - w[i], r)));
          else if (m === 3 || (m === 2 && r() < eps)) a = r() * K | 0;
          else if (t < K) a = t;
          else a = argmax(n.map((c, i) => c ? w[i] / c + (m === 1 ? Math.sqrt(2 * Math.log(t) / c) : 0) : 1e9));
          n[a]++; if (r() < p[a]) w[a]++;
          reg += p[b] - p[a]; curves[m][t] += reg / RUNS;
        }
      });
    }
    draw();
  };
  const draw = () => {
    const s = $('racef'), W = s.clientWidth, H = s.clientHeight, L = 44, R = 104, B = 40, top = 16;
    if (!curves.length || !W) return;
    const mx = Math.max(...curves.map(c => c[T - 1])) * 1.05, X = t => L + t / T * (W - L - R), Y = v => H - B - v / mx * (H - B - top);
    const step = [1, 2, 5, 10, 20, 50, 100, 200].find(q => mx / q <= 5) || 200;
    let o = ''; for (let v = 0; v <= mx; v += step) o += `<path d="M${L} ${Y(v)}H${W - R}" stroke="#ddd"/><text x="${L - 8}" y="${Y(v) + 5}" text-anchor="end">${v}</text>`;
    o += `<text x="${L}" y="${H - 10}">0</text><text x="${W - R}" y="${H - 10}" text-anchor="end">1,000 pulls</text>`;
    const lab = curves.map((c, i) => ({ i, y: Y(c[T - 1]) })).sort((a, b) => a.y - b.y);
    lab.forEach((l, i) => { if (i) l.y = Math.max(l.y, lab[i - 1].y + 18); });
    const over = lab[3].y - (H - B); if (over > 0) for (let i = 3, lim = H - B; i >= 0; i--, lim -= 18) lab[i].y = Math.min(lab[i].y, lim);
    curves.forEach((c, i) => { let d = ''; for (let t = 0; t < T; t += 8) d += `${t ? 'L' : 'M'}${X(t).toFixed(1)} ${Y(c[t]).toFixed(1)}`; o += `<path d="${d}L${X(T)} ${Y(c[T - 1])}" fill="none" stroke="${INK[i]}" stroke-width="${i ? 1.8 : 2.6}" stroke-dasharray="${DASH[i]}"/>`; });
    lab.forEach(l => o += `<text x="${W - R + 10}" y="${l.y + 5}" style="fill:${l.i ? '#111' : INK[0]}">${names[l.i]}</text>`);
    s.innerHTML = o;
  };
  $('gap').oninput = $('eps').oninput = run; $('rerun').onclick = () => { seed = Math.random() * 1e9 | 0; run(); };
  onSize($('racef'), draw); run();
}

// Off-policy evaluation
if ($('opef')) {
  const C = 4, K = 6, REPS = 110, names = ['Direct', 'IPS', 'SNIPS', 'Doubly robust'], r0 = rng(21);
  const mat = f => Array.from({ length: C }, () => Array.from({ length: K }, f));
  const q = mat(() => .1 + .7 * r0()), qh = q.map(v => v.map(x => Math.min(.95, Math.max(.02, .55 * x + .1 + .1 * r0())))), s0 = mat(() => 1.6 * normal(r0));
  const soft = v => { const e = v.map(Math.exp), s = sum(e); return e.map(x => x / s); };
  const mu = s0.map(soft);
  let res = null;
  const run = () => {
    const d = $('div').value / 100, n = [50, 100, 200, 500, 1000, 2000][$('logn').value - 1], r = rng(5);
    $('divo').textContent = d.toFixed(2); $('logno').textContent = n.toLocaleString('en-US');
    const pi = s0.map((v, c) => soft(v.map((s, a) => (1 - d) * s + d * (9 * q[c][a] - .9 * s))));
    const V = sum(pi.map((p, c) => sum(p.map((x, a) => x * q[c][a])))) / C, dm = pi.map((p, c) => sum(p.map((x, a) => x * qh[c][a])));
    const est = names.map(() => []); let ess = 0;
    for (let k = 0; k < REPS; k++) {
      let sw = 0, sw2 = 0, swr = 0, sd = 0, sr = 0;
      for (let i = 0; i < n; i++) {
        const c = r() * C | 0; let u = r(), a = 0; while (a < K - 1 && (u -= mu[c][a]) > 0) a++;
        const y = r() < q[c][a] ? 1 : 0, w = pi[c][a] / mu[c][a];
        sw += w; sw2 += w * w; swr += w * y; sd += dm[c]; sr += dm[c] + w * (y - qh[c][a]);
      }
      est[0].push(sd / n); est[1].push(swr / n); est[2].push(swr / sw); est[3].push(sr / n); ess += sw * sw / sw2 / n / REPS;
    }
    $('ess').textContent = `${Math.round(ess * 100)}%`; res = { V, est }; draw();
  };
  const draw = () => {
    const s = $('opef'), W = s.clientWidth, H = s.clientHeight; if (!res || !W) return;
    const { V, est } = res, B = 40, lane = (H - B - 26) / 4, X = v => 12 + Math.max(0, Math.min(1, (v - V + .6) / 1.2)) * (W - 24), r = rng(3);
    let o = `<path d="M${X(V)} 24V${H - B}" stroke="#b5121b" stroke-width="2"/><text x="${X(V)}" y="15" text-anchor="middle" style="fill:#b5121b">true value ${V.toFixed(2)}</text>`;
    est.forEach((e, i) => {
      const y = 26 + lane * (i + .62), rmse = Math.sqrt(sum(e.map(v => (v - V) ** 2)) / e.length);
      o += `<text x="12" y="${y - lane * .34}">${names[i]}</text><text x="${W - 12}" y="${y - lane * .34}" text-anchor="end">RMSE ${rmse.toFixed(3)}</text>`;
      e.forEach(v => o += `<circle cx="${X(v).toFixed(1)}" cy="${(y + (r() - .5) * lane * .42).toFixed(1)}" r="3.2" fill="#111" fill-opacity=".38"/>`);
    });
    o += `<text x="12" y="${H - 10}">0.6 too low</text><text x="${W - 12}" y="${H - 10}" text-anchor="end">0.6 too high</text>`;
    s.innerHTML = o;
  };
  $('div').oninput = $('logn').oninput = run; onSize($('opef'), draw); run();
}

// Learning to rank
if ($('ranks')) {
  const start = [['Exact title match', 3], ['Same director', 2], ['Watched last week', 0], ['Trending tonight', 1], ['Similar plot embedding', 2], ['Shares one keyword', 0]];
  let L = [2, 5, 3, 1, 4, 0].map(i => start[i]);
  const gain = (d, i) => (2 ** d[1] - 1) / Math.log2(i + 2), dcg = l => sum(l.map(gain)), ideal = dcg([...start].sort((a, b) => b[1] - a[1]));
  const swap = (l, i, j) => { const c = [...l]; [c[i], c[j]] = [c[j], c[i]]; return c; };
  const best = () => { let b = { d: 1e-9 }; for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) { const d = (dcg(swap(L, i, j)) - dcg(L)) / ideal; if (d > b.d) b = { d, i, j }; } return b; };
  const draw = msg => {
    $('ranks').innerHTML = L.map((d, i) => `<li><span>${i + 1}</span><span class="t">${d[0]}<small>relevance ${d[1]}, gain ${gain(d, i).toFixed(2)}</small></span><span><i style="width:${gain(d, i) / 7 * 100}%"></i></span><button data-m="${i},-1" aria-label="Move ${d[0]} up"${i ? '' : ' disabled'}>↑</button><button data-m="${i},1" aria-label="Move ${d[0]} down"${i < 5 ? '' : ' disabled'}>↓</button></li>`).join('');
    $('ndcg').textContent = (dcg(L) / ideal).toFixed(3);
    const b = best(); $('step').disabled = b.i === undefined;
    $('stepo').textContent = msg || (b.i === undefined ? 'This is the ideal order.' : '');
  };
  $('ranks').onclick = e => { const m = e.target.closest('[data-m]'); if (!m) return; const [i, k] = m.dataset.m.split(',').map(Number); L = swap(L, i, i + k); draw(); (document.querySelector(`[data-m="${i + k},${k}"]:not(:disabled)`) || document.querySelector(`[data-m="${i + k},${-k}"]`)).focus(); };
  $('step').onclick = () => { const b = best(); L = swap(L, b.i, b.j); draw(`Swapping ${b.i + 1} and ${b.j + 1} gained ${b.d.toFixed(3)}.${best().i === undefined ? ' This is the ideal order.' : ''}`); };
  $('mix').onclick = () => { do L = [...L].sort(() => Math.random() - .5); while (dcg(L) / ideal > .8); draw(); };
  draw();
}

// Papers: BM25 over titles, venues, authors and topics
if ($('list')) {
  const ACL = 'https://aclanthology.org/';
  const P = [
    [2026, 'When LLM-Inferred User Context Adds Value in Production Streaming Recommendation', 'Milad Sabouri, Neeraj Sharma, Sardar Hamidian, Shaghayegh Agah', 'arXiv preprint', 'https://arxiv.org/abs/2609.38999', 'large language models personalization'],
    [2026, 'From Time and Place to Preference: LLM-Driven Geo-Temporal Context in Recommendations', 'Yejin Kim, Shaghayegh Agah, Neeraj Sharma, Mayur Nankani, Maria Peifer, Feifei Peng, H. Howie Huang, Sardar Hamidian', 'SIGIR 2026', 'https://doi.org/10.1145/3805712.3808485', 'large language models recommendation personalization'],
    [2025, 'Content Moderation in TV Search: Balancing Policy Compliance, Relevance, and User Experience', 'Adeep Hande, Kishorekumar Sundararajan, Sardar Hamidian, Ferhan Ture', 'SIGIR 2025, industry', 'https://doi.org/10.1145/3726302.3731962', 'large language models ranking'],
    [2025, 'Pareto-Optimal Solution: Optimizing Engagement and Revenue', 'Shaghayegh Agah, Shaun Schaeffer, Maria Peifer, Neeraj Sharma, Ankit Maheshwari, Sardar Hamidian', 'RecSys 2025, industry', 'https://doi.org/10.1145/3705328.3748142', 'multi-objective ranking recommendation'],
    [2025, 'Simulating Discoverability for Upcoming Content in TV Entertainment Platforms', 'Adeep Hande, Kishorekumar Sundararajan, Yidnekachew Endale, Sardar Hamidian', 'RecSys 2025, industry', 'https://doi.org/10.1145/3705328.3748137', 'search simulation recommendation cold start'],
    [2025, 'Predicting Movie Hits Before They Happen with LLMs', 'Shaghayegh Agah, Yejin Kim, Neeraj Sharma, Mayur Nankani, Kevin Foley, H. Howie Huang, Sardar Hamidian', 'UMAP 2025, industry', 'https://arxiv.org/abs/2505.02693', 'cold start popularity large language models recommendation'],
    [2024, 'Improving Content Recommendation: Knowledge Graph-Based Semantic Contrastive Learning for Diversity and Cold-Start Users', 'Yejin Kim, Scott Rome, Kevin Foley, Mayur Nankani, Rimon Melamed, Javier Morales, Abhay K. Yadav, Maria Peifer, Sardar Hamidian, H. Howie Huang', 'LREC-COLING 2024', ACL + '2024.lrec-main.766/', 'personalization'],
    [2024, 'YSP at SemEval-2024 Task 1: Enhancing Sentence Relatedness Assessment using Siamese Networks', 'Yasamin Aali, Sardar Hamidian, Parsa Farinneya', 'SemEval 2024', ACL + '2024.semeval-1.138/', 'nlp language semantic similarity'],
    [2022, 'Learning to Rank Instant Search Results with Multiple Indices: A Case Study in Search Aggregation for Entertainment', 'Scott Rome, Sardar Hamidian, Richard Walsh, Kevin Foley, Ferhan Ture', 'SIGIR 2022, industry', 'https://dl.acm.org/doi/10.1145/3477495.3536334', 'ranking personalization'],
    [2022, 'A Quantitative and Qualitative Analysis of Schizophrenia Language', 'Amal Alqahtani, Efsun Sarioglu Kayi, Sardar Hamidian, Michael Compton, Mona Diab', 'LOUHI 2022', ACL + '2022.louhi-1.20/', 'nlp health'],
    [2021, 'Active Learning for Rumor Identification on Social Media', 'Parsa Farinneya, Mohammad Mahdi Abdollah Pour, Sardar Hamidian, Mona Diab', 'Findings of EMNLP 2021', ACL + '2021.findings-emnlp.387/', 'nlp misinformation rumour twitter'],
    [2020, 'Automatically Identifying Political Ads on Facebook: Towards Understanding of Manipulation via User Targeting', 'Or Levi, Sardar Hamidian, Pedram Hosseini', 'MISDOOM 2020', 'https://arxiv.org/abs/2004.09745', 'nlp misinformation social media'],
    [2019, '3-D Convolutional Neural Networks for Automatic Detection of Pulmonary Nodules in Chest CT', 'Aria Pezeshk, Sardar Hamidian, Nicholas Petrick, Berkman Sahiner', 'IEEE Journal of Biomedical and Health Informatics', 'https://doi.org/10.1109/jbhi.2018.2879449', 'medical imaging computer vision deep learning lung'],
    [2019, 'GWU NLP at SemEval-2019 Task 7: Hybrid Pipeline for Rumour Veracity and Stance Classification on Social Media', 'Sardar Hamidian, Mona Diab', 'SemEval 2019', ACL + 'S19-2195/', 'nlp misinformation rumor'],
    [2017, '3D Convolutional Neural Network for Automatic Detection of Lung Nodules in Chest CT', 'Sardar Hamidian, Berkman Sahiner, Nicholas Petrick, Aria Pezeshk', 'SPIE Medical Imaging 2017', 'https://doi.org/10.1117/12.2255795', 'medical imaging computer vision deep learning pulmonary'],
    [2016, 'Rumor Identification and Belief Investigation on Twitter', 'Sardar Hamidian, Mona Diab', 'WASSA 2016', ACL + 'W16-0403/', 'nlp misinformation rumour social media'],
    [2015, 'Rumor Detection and Classification for Twitter Data', 'Sardar Hamidian, Mona Diab', 'SOTICS 2015', 'https://arxiv.org/abs/1912.08926', 'nlp misinformation rumour social media']
  ];
  const stem = w => w.length > 4 ? w.replace(/(ations?|ings?|ers?|s)$/, '') : w.replace(/s$/, '');
  const tok = s => (s.toLowerCase().match(/[a-z0-9]+/g) || []).map(stem);
  const D = P.map(p => tok([p[1], p[1], p[2], p[3], p[5]].join(' '))), avg = sum(D.map(d => d.length)) / D.length;
  const df = {}; D.forEach(d => new Set(d).forEach(t => df[t] = (df[t] || 0) + 1));
  const score = (q, d) => sum(q.map(t => { const f = d.filter(x => x === t).length; return f ? Math.log(1 + (P.length - df[t] + .5) / (df[t] + .5)) * f * 2.2 / (f + 1.2 * (.25 + .75 * d.length / avg)) : 0; }));
  const draw = () => {
    const q = tok($('q').value), R = P.map((p, i) => ({ p, s: score(q, D[i]) })), hit = q.length ? R.filter(x => x.s > 0).sort((a, b) => b.s - a.s) : R;
    $('list').innerHTML = hit.map(({ p, s }) => `<li><time>${p[0]}</time><div><a href="${p[4]}">${p[1]}</a><p>${p[2]}. <em>${p[3]}</em>.${q.length ? ` <span class="s">score ${s.toFixed(2)}</span>` : ''}</p></div></li>`).join('') || '<li>No match.</li>';
  };
  $('q').oninput = draw; draw();
}
}
