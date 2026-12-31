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
const MAGMA = [[11,7,22],[59,15,112],[140,41,129],[222,73,104],[254,159,109],[252,253,191]];
const magma = t => { t = Math.max(0, Math.min(.9999, t)) * 5; const i = t | 0, f = t - i; return `rgb(${MAGMA[i].map((c, k) => Math.round(c + (MAGMA[i + 1][k] - c) * f))})`; };

/* ---------- Hero: discounted Thompson sampling on drifting arms ---------- */
{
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
    const small = W < 820, bot = H - (small ? 285 : 150), top = H * (small ? .47 : .56), amp = Math.min(H * .3, 270);
    for (let i = rows.length - 1; i >= 0; i--) {
      const t = Math.min(1, Math.max(0, (i - 1 + frac) / N)), p = 1 - (1 - t) ** 1.5, y = bot + (top - bot) * p;
      const w = W * (1.04 - .4 * p), x0 = (W - w) / 2, k = amp * (1 - .58 * p), h = rows[i];
      const grow = i === 0 ? frac : 1;
      g.beginPath();
      for (let j = 0; j < M; j++) g.lineTo(x0 + j / (M - 1) * w, y - h[j] * k * grow);
      g.save(); g.lineTo(x0 + w, y + 6); g.lineTo(x0, y + 6); g.fillStyle = '#0b0716'; g.fill(); g.restore();
      const gr = g.createLinearGradient(0, y, 0, y - k * .95), f = 1 - .62 * p;
      gr.addColorStop(0, magma(.36 * f)); gr.addColorStop(.25, magma(.66 * f)); gr.addColorStop(1, magma(f));
      g.beginPath();
      for (let j = 0; j < M; j++) g.lineTo(x0 + j / (M - 1) * w, y - h[j] * k * grow);
      g.strokeStyle = gr; g.lineWidth = 2.4 - 1.5 * p; g.stroke();
    }
    g.font = '13px "Chivo Mono",monospace'; g.textAlign = 'center';
    const best = argmax(z), w = W * 1.04, x0 = -W * .02;
    z.forEach((v, a) => { const x = x0 + sig(v) * w; g.fillStyle = a === best ? '#fcfdbf' : '#b9a9c6'; g.fillRect(x - 1, bot + 10, 2, a === best ? 16 : 9); if (a === best) g.fillText('best arm', Math.min(W - 40, Math.max(40, x)), bot + 42); });
  };
  const stat = () => $('stat').textContent = `${pulls.toLocaleString('en-US')} pulls, best arm chosen in ${Math.round(100 * sum(hits.map(Number)) / hits.length)}% of the last ${hits.length}`;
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
  document.fonts?.ready.then(draw);
  requestAnimationFrame(tick);
}

const onSize = (el, f) => new ResizeObserver(f).observe(el);
const HUE = ['#fcfdbf', '#fe9f6d', '#e44f6b', '#b765c9'];

/* ---------- Lab 1: regret race ---------- */
{
  const T = 1000, RUNS = 60, K = 5, names = ['Thompson', 'UCB1', 'ε-greedy', 'Random'];
  let seed = 7, curves = [];
  const run = () => {
    const gap = $('gap').value / 100, eps = $('eps').value / 100, r = rng(seed);
    $('gapo').textContent = `+${Math.round(gap * 100)} points`; $('epso').textContent = eps.toFixed(2);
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
    let o = ''; for (let v = 0; v <= mx; v += step) o += `<path d="M${L} ${Y(v)}H${W - R}" stroke="#3b2556"/><text x="${L - 8}" y="${Y(v) + 5}" text-anchor="end">${v}</text>`;
    o += `<text x="${L}" y="${H - 10}">0</text><text x="${W - R}" y="${H - 10}" text-anchor="end">1,000 pulls</text>`;
    const lab = curves.map((c, i) => ({ i, y: Y(c[T - 1]) })).sort((a, b) => a.y - b.y);
    lab.forEach((l, i) => { if (i) l.y = Math.max(l.y, lab[i - 1].y + 18); });
    const over = lab[3].y - (H - B); if (over > 0) for (let i = 3, lim = H - B; i >= 0; i--, lim -= 18) lab[i].y = Math.min(lab[i].y, lim);
    curves.forEach((c, i) => { let d = ''; for (let t = 0; t < T; t += 8) d += `${t ? 'L' : 'M'}${X(t).toFixed(1)} ${Y(c[t]).toFixed(1)}`; o += `<path d="${d}L${X(T)} ${Y(c[T - 1])}" fill="none" stroke="${HUE[i]}" stroke-width="${i ? 3 : 5}" stroke-linejoin="round"/>`; });
    lab.forEach(l => o += `<text x="${W - R + 10}" y="${l.y + 5}" style="fill:${HUE[l.i]}">${names[l.i]}</text>`);
    s.innerHTML = o;
  };
  $('gap').oninput = $('eps').oninput = run; $('rerun').onclick = () => { seed = Math.random() * 1e9 | 0; run(); };
  onSize($('racef'), draw); run();
}

/* ---------- Lab 2: off-policy evaluation ---------- */
{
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
    let o = `<path d="M${X(V)} 24V${H - B}" stroke="#fcfdbf" stroke-width="2"/><text x="${X(V)}" y="15" text-anchor="middle" style="fill:#fcfdbf">true value ${V.toFixed(2)}</text>`;
    est.forEach((e, i) => {
      const y = 26 + lane * (i + .62), rmse = Math.sqrt(sum(e.map(v => (v - V) ** 2)) / e.length);
      o += `<text x="12" y="${y - lane * .34}" style="fill:${HUE[(i + 3) % 4]}">${names[i]}</text><text x="${W - 12}" y="${y - lane * .34}" text-anchor="end">RMSE ${rmse.toFixed(3)}</text>`;
      e.forEach(v => o += `<circle cx="${X(v).toFixed(1)}" cy="${(y + (r() - .5) * lane * .42).toFixed(1)}" r="4" fill="${HUE[(i + 3) % 4]}" fill-opacity=".5"/>`);
    });
    o += `<text x="12" y="${H - 10}">0.6 too low</text><text x="${W - 12}" y="${H - 10}" text-anchor="end">0.6 too high</text>`;
    s.innerHTML = o;
  };
  $('div').oninput = $('logn').oninput = run; onSize($('opef'), draw); run();
}

/* ---------- Lab 3: learning to rank ---------- */
{
  const start = [['Exact title match', 3], ['Same director', 2], ['Watched last week', 0], ['Trending tonight', 1], ['Similar plot embedding', 2], ['Shares one keyword', 0]];
  let L = [2, 5, 3, 1, 4, 0].map(i => start[i]);
  const gain = (d, i) => (2 ** d[1] - 1) / Math.log2(i + 2), dcg = l => sum(l.map(gain)), ideal = dcg([...start].sort((a, b) => b[1] - a[1]));
  const swap = (l, i, j) => { const c = [...l]; [c[i], c[j]] = [c[j], c[i]]; return c; };
  const best = () => { let b = { d: 1e-9 }; for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) { const d = (dcg(swap(L, i, j)) - dcg(L)) / ideal; if (d > b.d) b = { d, i, j }; } return b; };
  const draw = msg => {
    const mx = 7;
    $('ranks').innerHTML = L.map((d, i) => `<li style="--c:${['#3b0f70', '#641a80', '#a5317e', '#d2456f'][d[1]]}"><i style="width:${Math.max(1, gain(d, i) / mx * 100)}%"></i><span class="n">${i + 1}</span><span class="t">${d[0]}</span><span class="g">rel ${d[1]}, gain ${gain(d, i).toFixed(2)}</span><button data-m="${i},-1" aria-label="Move ${d[0]} up"${i ? '' : ' disabled'}>↑</button><button data-m="${i},1" aria-label="Move ${d[0]} down"${i < 5 ? '' : ' disabled'}>↓</button></li>`).join('');
    $('ndcg').textContent = (dcg(L) / ideal).toFixed(3);
    const b = best(); $('step').disabled = b.i === undefined;
    $('stepo').textContent = msg || (b.i === undefined ? 'Ideal order reached.' : '');
  };
  $('ranks').onclick = e => { const m = e.target.closest('[data-m]'); if (!m) return; const [i, k] = m.dataset.m.split(',').map(Number); L = swap(L, i, i + k); draw(); (document.querySelector(`[data-m="${i + k},${k}"]:not(:disabled)`) || document.querySelector(`[data-m="${i + k},${-k}"]`)).focus(); };
  $('step').onclick = () => { const b = best(); L = swap(L, b.i, b.j); draw(`Swapped ${b.i + 1} and ${b.j + 1}: +${b.d.toFixed(3)} nDCG.${best().i === undefined ? ' Ideal order reached.' : ''}`); };
  $('mix').onclick = () => { do L = [...L].sort(() => Math.random() - .5); while (dcg(L) / ideal > .8); draw(); };
  draw();
}

/* ---------- Papers: BM25 over titles, venues, authors and topics ---------- */
{
  const ACL = 'https://aclanthology.org/', RS = 'https://recsys.acm.org/recsys25/accepted-contributions/';
  const P = [
    [2026, 'When LLM-Inferred User Context Adds Value in Production Streaming Recommendation', 'Milad Sabouri, Neeraj Sharma, Sardar Hamidian, Shaghayegh Agah', 'arXiv preprint', 'https://arxiv.org/abs/2609.38999', 'large language models personalization'],
    [2025, 'Pareto-Optimal Solution: Optimizing Engagement and Revenue', 'Shaghayegh Agah, Shaun Schaeffer, Maria Peifer, Neeraj Sharma, Ankit Maheshwari, Sardar Hamidian', 'RecSys 2025, industry', RS, 'multi-objective ranking recommendation'],
    [2025, 'Simulating Discoverability for Upcoming Content in TV Entertainment Platforms', 'Adeep Hande, Kishorekumar Sundararajan, Yidnekachew Endale, Sardar Hamidian', 'RecSys 2025, industry', RS, 'search simulation recommendation cold start'],
    [2025, 'Predicting Movie Hits Before They Happen with LLMs', 'Shaghayegh Agah, Yejin Kim, Neeraj Sharma, Mayur Nankani, Kevin Foley, H. Howie Huang, Sardar Hamidian', 'UMAP 2025, industry', 'https://arxiv.org/abs/2505.02693', 'cold start popularity large language models recommendation'],
    [2024, 'Improving Content Recommendation: Knowledge Graph-Based Semantic Contrastive Learning for Diversity and Cold-Start Users', 'Yejin Kim, Scott Rome, Kevin Foley, Mayur Nankani, Rimon Melamed, Javier Morales, Abhay K. Yadav, Maria Peifer, Sardar Hamidian, H. Howie Huang', 'LREC-COLING 2024', ACL + '2024.lrec-main.766/', 'personalization'],
    [2024, 'YSP at SemEval-2024 Task 1: Enhancing Sentence Relatedness Assessment using Siamese Networks', 'Yasamin Aali, Sardar Hamidian, Parsa Farinneya', 'SemEval 2024', ACL + '2024.semeval-1.138/', 'nlp language semantic similarity'],
    [2022, 'Learning to Rank Instant Search Results with Multiple Indices: A Case Study in Search Aggregation for Entertainment', 'Scott Rome, Sardar Hamidian, Richard Walsh, Kevin Foley, Ferhan Ture', 'SIGIR 2022, industry', 'https://dl.acm.org/doi/10.1145/3477495.3536334', 'ranking personalization'],
    [2022, 'A Quantitative and Qualitative Analysis of Schizophrenia Language', 'Amal Alqahtani, Efsun Sarioglu Kayi, Sardar Hamidian, Michael Compton, Mona Diab', 'LOUHI 2022', ACL + '2022.louhi-1.20/', 'nlp health'],
    [2021, 'Active Learning for Rumor Identification on Social Media', 'Parsa Farinneya, Mohammad Mahdi Abdollah Pour, Sardar Hamidian, Mona Diab', 'Findings of EMNLP 2021', ACL + '2021.findings-emnlp.387/', 'nlp misinformation rumour twitter'],
    [2019, 'GWU NLP at SemEval-2019 Task 7: Hybrid Pipeline for Rumour Veracity and Stance Classification on Social Media', 'Sardar Hamidian, Mona Diab', 'SemEval 2019', ACL + 'S19-2195/', 'nlp misinformation rumor'],
    [2016, 'Rumor Identification and Belief Investigation on Twitter', 'Sardar Hamidian, Mona Diab', 'WASSA 2016', ACL + 'W16-0403/', 'nlp misinformation rumour social media']
  ];
  const stem = w => w.length > 4 ? w.replace(/(ations?|ings?|ers?|s)$/, '') : w.replace(/s$/, '');
  const tok = s => (s.toLowerCase().match(/[a-z0-9]+/g) || []).map(stem);
  const D = P.map(p => tok([p[1], p[1], p[2], p[3], p[5]].join(' '))), avg = sum(D.map(d => d.length)) / D.length;
  const df = {}; D.forEach(d => new Set(d).forEach(t => df[t] = (df[t] || 0) + 1));
  const score = (q, d) => sum(q.map(t => { const f = d.filter(x => x === t).length; return f ? Math.log(1 + (P.length - df[t] + .5) / (df[t] + .5)) * f * 2.2 / (f + 1.2 * (.25 + .75 * d.length / avg)) : 0; }));
  const draw = () => {
    const q = tok($('q').value), R = P.map((p, i) => ({ p, s: score(q, D[i]) })), hit = q.length ? R.filter(x => x.s > 0).sort((a, b) => b.s - a.s) : R, mx = Math.max(...hit.map(x => x.s), 1e-9);
    $('list').innerHTML = hit.map(({ p, s }) => `<li><time>${p[0]}</time><div><a href="${p[4]}">${p[1]}</a><p>${p[2].replace('Sardar Hamidian', '<b>Sardar Hamidian</b>')}</p></div><span class="s">${q.length ? s.toFixed(2) + `<i style="width:${s / mx * 100}%"></i>` : p[3]}</span></li>`).join('') || '<li class="none">Nothing matches. Try “ranking”, “cold start” or “rumor”.</li>';
  };
  $('chips').innerHTML = ['cold start', 'ranking', 'LLMs', 'rumor'].map(c => `<button type="button">${c}</button>`).join('') + '<button type="button" data-all>Show all by date</button>';
  $('chips').onclick = e => { const b = e.target.closest('button'); if (b) { $('q').value = 'all' in b.dataset ? '' : b.textContent; draw(); } };
  $('q').oninput = draw; draw();
}
}
