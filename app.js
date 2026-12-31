'use strict';
{
const $ = id => document.getElementById(id);
const sum = a => a.reduce((x, y) => x + y, 0);

// Learning to rank
if ($('ranks')) {
  const start = [['Exact title match', 3], ['Same director', 2], ['Watched last week', 0], ['Trending tonight', 1], ['Similar plot', 2], ['Shares one keyword', 0]];
  let L = [2, 5, 3, 1, 4, 0].map(i => start[i]);
  const gain = (d, i) => (2 ** d[1] - 1) / Math.log2(i + 2), dcg = l => sum(l.map(gain)), ideal = dcg([...start].sort((a, b) => b[1] - a[1]));
  const swap = (l, i, j) => { const c = [...l]; [c[i], c[j]] = [c[j], c[i]]; return c; };
  const best = () => { let b = { d: 1e-9 }; for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) { const d = (dcg(swap(L, i, j)) - dcg(L)) / ideal; if (d > b.d) b = { d, i, j }; } return b; };
  const draw = msg => {
    $('ranks').innerHTML = L.map((d, i) => `<li><span>${i + 1}</span><span class="t">${d[0]}<small>relevance ${d[1]} of 3, points ${gain(d, i).toFixed(2)}</small></span><span><i style="width:${gain(d, i) / 7 * 100}%"></i></span><button data-m="${i},-1" aria-label="Move ${d[0]} up"${i ? '' : ' disabled'}>↑</button><button data-m="${i},1" aria-label="Move ${d[0]} down"${i < 5 ? '' : ' disabled'}>↓</button></li>`).join('');
    $('ndcg').textContent = (dcg(L) / ideal).toFixed(3);
    const b = best(); $('step').disabled = b.i === undefined;
    $('stepo').textContent = msg || (b.i === undefined ? 'This is the perfect order.' : '');
  };
  $('ranks').onclick = e => { const m = e.target.closest('[data-m]'); if (!m) return; const [i, k] = m.dataset.m.split(',').map(Number); L = swap(L, i, i + k); draw(); (document.querySelector(`[data-m="${i + k},${k}"]:not(:disabled)`) || document.querySelector(`[data-m="${i + k},${-k}"]`)).focus(); };
  $('step').onclick = () => { const b = best(); L = swap(L, b.i, b.j); draw(`Swapping ${b.i + 1} and ${b.j + 1} gained ${b.d.toFixed(3)}.${best().i === undefined ? ' This is the perfect order.' : ''}`); };
  $('mix').onclick = () => { do L = [...L].sort(() => Math.random() - .5); while (dcg(L) / ideal > .8); draw(); };
  draw();
}

// Papers: BM25 over titles, venues, authors and topics
if ($('list')) {
  const P = [...$('list').children].map(li => [li.querySelector('time').textContent, li.querySelector('a').textContent, li.querySelector('p').textContent.slice(0, -li.querySelector('em').textContent.length - 3), li.querySelector('em').textContent, li.querySelector('a').href, li.dataset.k]);
  const stem = w => w.length > 4 ? w.replace(/(ations?|ings?|ers?|s)$/, '') : w.replace(/s$/, '');
  const tok = s => (s.toLowerCase().match(/[a-z0-9]+/g) || []).map(stem);
  const D = P.map(p => tok([p[1], p[1], p[2], p[3], p[5]].join(' '))), avg = sum(D.map(d => d.length)) / D.length;
  const df = {}; D.forEach(d => new Set(d).forEach(t => df[t] = (df[t] || 0) + 1));
  const score = (q, d) => sum(q.map(t => { const f = d.filter(x => x === t).length; return f ? Math.log(1 + (P.length - df[t] + .5) / (df[t] + .5)) * f * 2.2 / (f + 1.2 * (.25 + .75 * d.length / avg)) : 0; }));
  const draw = () => {
    const q = tok($('q').value), R = P.map((p, i) => ({ p, s: score(q, D[i]) })), hit = q.length ? R.filter(x => x.s > 0).sort((a, b) => b.s - a.s) : R;
    $('list').innerHTML = hit.map(({ p }) => `<li><time>${p[0]}</time><div><a href="${p[4]}">${p[1]}</a><p>${p[2].replace('Sardar Hamidian', '<b>Sardar Hamidian</b>')}. <em>${p[3]}</em>.</p></div></li>`).join('') || `<li class="none">No paper matches. Clear the search to see all ${P.length}.</li>`;
  };
  $('q').oninput = draw; draw();
}
}
