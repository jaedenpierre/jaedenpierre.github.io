// "Your visit, audited": a record of this visit, counted in the browser. Nothing is stored or sent.
const box = document.querySelector('#audit'), row = (k) => box.querySelector(`[data-a="${k}"]`);
const stops = [['.hero', 'First screen'], ['#about', 'About'], ['#experience', 'Experience'], ['.school', 'Education'], ['#projects', 'Projects'], ['#ai', 'How I work with AI'], ['#contact', 'Contact']]
  .map(([q, name]) => ({ el: document.querySelector(q), name, ms: 0 }));
let total = performance.now(), last = total, backs = 0, px = 0, inView = false;
stops[0].ms = total;

const span = (ms) => { const s = Math.floor(ms / 1000), m = Math.floor(s / 60); return m ? `${m} min ${s % 60} s` : `${s} s`; };
const put = (k, text) => { const el = row(k); if (el.textContent !== text) el.textContent = text; };
function show() {
  const top = stops.reduce((a, b) => (b.ms > a.ms ? b : a)), ft = px / 96 / 12;
  put('time', span(total));
  put('stop', `${top.name}, ${span(top.ms)}`);
  put('back', backs === 1 ? '1 time' : `${backs} times`);
  row('hand').parentElement.hidden = !px;
  put('hand', ft < 10 ? `${ft.toFixed(1)} ft` : `${Math.round(ft).toLocaleString('en-US')} ft`);
}
setInterval(() => {
  const now = performance.now(), dt = now - last; last = now;
  if (document.hidden || dt > 2000) return; // a tab in the background, or a sleeping laptop, is not a visit
  total += dt;
  const mid = innerHeight / 2;
  if (box.getBoundingClientRect().top > mid) {
    const at = stops.find(({ el }) => { const r = el.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
    if (at) at.ms += dt;
  }
  if (inView) show();
}, 250);

// a scroll back counts once per turn, and only when it is a real one
let edge = scrollY, down = true;
addEventListener('scroll', () => {
  const y = scrollY;
  if (down) { if (y > edge) edge = y; else if (edge - y > 160) { down = false; edge = y; backs++; } }
  else if (y < edge) edge = y; else if (y - edge > 160) { down = true; edge = y; }
}, { passive: true });

let hand = null;
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  if (hand) px += Math.hypot(e.clientX - hand[0], e.clientY - hand[1]);
  hand = [e.clientX, e.clientY];
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { hand = null; });

for (const a of document.querySelectorAll('a[download]')) a.addEventListener('click', () => { row('resume').firstElementChild.textContent = 'Downloaded'; });
new IntersectionObserver(([e]) => { inView = e.isIntersecting; if (inView) show(); }).observe(box);
