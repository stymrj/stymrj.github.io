import { LOOKUPS, LookupError, byId, detect, run } from './lookups.js';

document.documentElement.classList.add('js');
const $ = id => document.getElementById(id);
const all = (sel, root = document) => [...root.querySelectorAll(sel)];
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.flat().filter(k => k != null && k !== false)); return n; };
const ext = (text, href, className = '') => el('a', { textContent: text, href, className, target: '_blank', rel: 'noopener' });
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const AUTO = 'IFSC, PIN, IP, domain, city…';
let picked = null, seq = 0;

/* ---------- Search box ---------- */
const q = $('q');
function label() {
  const l = picked || detect(q.value);
  $('kind').textContent = picked ? picked.name : q.value.trim() ? (l ? `Looks like: ${l.name}` : 'Not recognised yet. Keep typing, or pick a lookup below.') : 'Detects automatically';
}
function pick(l, focus = true) {
  picked = l; q.value = ''; q.type = l?.secret ? 'password' : 'text'; q.autocomplete = 'off'; q.placeholder = l ? l.hint : AUTO; $('out').replaceChildren(); seq++; $('go').disabled = false;
  $('tries').replaceChildren(...(l ? [el('button', { type: 'button', textContent: 'Back to auto-detect', onclick: () => pick(null) }), l.blank && el('button', { type: 'button', textContent: l.blank, onclick: submit })].filter(Boolean)
    : ['ifsc', 'pin', 'gstin', 'ip', 'domain', 'weather'].map(id => el('button', { type: 'button', textContent: byId(id).hint, title: 'Try ' + byId(id).name, onclick: () => { q.value = byId(id).hint; label(); submit(); } }))));
  label();
  if (focus) { $('home').scrollIntoView(); q.focus({ preventScroll: true }); }
}
async function submit() {
  const value = q.value, l = picked || detect(value), mine = ++seq, out = $('out');
  if (!l) return out.replaceChildren(problem(value.trim() ? 'That does not match any lookup. Check for typos, or pick a lookup below.' : 'Type or paste something first.'));
  if (!value.trim() && !l.blank) return out.replaceChildren(problem('Type or paste something first.'));
  $('go').disabled = true; out.replaceChildren(el('p', { className: 'wait', textContent: `Checking ${l.name.replace(/^[A-Z][a-z]/, s => s.toLowerCase())}…` }));
  let card;
  try { const r = await run(l, value); card = result(l, r); if (mine === seq) count(l.id); }
  catch (e) { if (!(e instanceof LookupError)) console.error(e); card = problem(e instanceof LookupError ? e.message : 'The service sent a reply this page could not read. Try again later.', l); }
  if (mine !== seq) return;
  $('go').disabled = false; out.replaceChildren(card); card.scrollIntoView({ block: 'nearest' });
}
const problem = (text, l) => el('article', { className: 'panel res' }, l && el('p', { className: 'k', textContent: l.name }), el('p', { className: 'bad', textContent: text }));
function table({ head, rows }) {
  return el('div', { className: 'scroll', tabIndex: 0 }, el('table', {}, el('thead', {}, el('tr', {}, head.map(h => el('th', { scope: 'col', textContent: h })))), el('tbody', {}, rows.map(r => el('tr', {}, r.map(c => el('td', { textContent: c })))))));
}
function result(l, r) {
  const copy = el('button', { className: 'btn', type: 'button', textContent: 'Copy as JSON', onclick: async () => {
    const data = { lookup: l.name, result: r.title, detail: r.sub, ...Object.fromEntries(r.rows), ...(r.table ? { list: r.table.rows.map(x => Object.fromEntries(x.map((c, i) => [r.table.head[i], c]))) } : {}) };
    try { await navigator.clipboard.writeText(JSON.stringify(data, null, 2)); copy.textContent = 'Copied'; } catch { copy.textContent = 'Could not copy'; }
    setTimeout(() => { copy.textContent = 'Copy as JSON'; }, 2000);
  } });
  return el('article', { className: 'panel glass res' },
    el('p', { className: 'k' }, el('span', { className: 'live' }), l.name), el('h2', { className: r.tone || '', textContent: r.title }), r.sub && el('p', { className: 's', textContent: r.sub }),
    r.rows.length > 0 && el('dl', {}, r.rows.map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v })))),
    r.table && table(r.table), r.note && el('p', { className: 'n', textContent: r.note }),
    el('div', { className: 'foot' }, !l.secret && copy, r.link && ext(r.link[0], r.link[1], 'btn'), source(l)));
}
const source = l => el('p', { className: 'src' }, l.url ? 'Source: ' : '', l.url ? ext(l.source, l.url) : l.source);
$('form').onsubmit = e => { e.preventDefault(); submit(); };
q.oninput = label;

/* ---------- Build the lookup grid and manual from the data ---------- */
$('count').textContent = LOOKUPS.length;
$('mTypes').textContent = LOOKUPS.length;
$('mSources').textContent = new Set(LOOKUPS.map(l => l.source)).size;
for (const g of new Set(LOOKUPS.map(l => l.group))) $('groups').append(el('h3', { className: 'grp', textContent: g }), el('div', { className: 'tools' }, LOOKUPS.filter(l => l.group === g).map(l => el('button', { className: 'panel', type: 'button', onclick: () => pick(l) }, el('b', { textContent: l.name }), el('span', { textContent: l.about })))));

const entries = LOOKUPS.map((l, i) => {
  const letter = LETTERS[i];
  const n = el('div', { className: 'm', id: 'm-' + l.id },
    el('span', { className: 'letter', textContent: letter }),
    el('div', {}, el('h3', { textContent: l.name }), el('p', { textContent: l.gives }), el('p', { className: 'send', textContent: l.secret ? 'Send: any password (checked on your device)' : `Send: ${l.hint}` }), source(l)),
    el('button', { className: 'btn', type: 'button', textContent: 'Use it', ariaLabel: `Use ${l.name}`, onclick: () => pick(l) }));
  $('man').append(n);
  $('idx').append(el('a', { href: '#m-' + l.id, onclick: () => setTimeout(() => pick(l, false), 400) }, el('i', { textContent: letter }), el('span', { textContent: l.name })));
  return [n, $('idx').lastChild, `${l.name} ${l.gives} ${l.about} ${l.group} ${l.source}`.toLowerCase()];
});
$('filter').oninput = e => { const s = e.target.value.trim().toLowerCase(); let any = false; entries.forEach(([n, link, t]) => { const hit = t.includes(s); n.hidden = link.hidden = !hit; any ||= hit; }); $('none').hidden = any; };

/* ---------- Usage: lookup type and time only, never the value ---------- */
const KEY = 'pata.usage', blank = () => ({ types: {}, log: [] });
let use = blank();
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.types && Array.isArray(s.log)) use = s; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(use)); } catch {} };
function count(id) { const now = Date.now(); use.types[id] = (use.types[id] || 0) + 1; use.log = use.log.filter(t => now - t < 8 * 864e5).concat(now); save(); stats(); }
function columns(box, slots, unit) {
  const max = Math.max(1, ...slots.map(s => s.n));
  box.replaceChildren(...slots.map(s => {
    const text = `${s.full}: ${s.n} lookup${s.n === 1 ? '' : 's'}`, c = el('div', { tabIndex: s.n ? 0 : -1, role: 'img', ariaLabel: text }, el('i', { style: `height:${s.n / max * 118}px` }), el('s', { textContent: s.tick }));
    const show = () => { const b = c.firstChild.getBoundingClientRect(), t = $('tip'); t.textContent = text; t.hidden = false; const half = t.offsetWidth / 2 + 6; t.style.left = Math.min(innerWidth - half, Math.max(half, b.left + b.width / 2)) + 'px'; t.style.top = b.top + 'px'; };
    c.onmouseenter = c.onfocus = show; c.onmouseleave = c.onblur = () => { $('tip').hidden = true; }; return c;
  }));
  box.parentNode.querySelector('details')?.remove();
  const seen = slots.filter(s => s.n);
  if (seen.length) box.after(el('details', {}, el('summary', { textContent: 'Show as table' }), table({ head: [unit, 'Lookups'], rows: seen.map(s => [s.full, s.n]) })));
}
let shown = 0;
function stats() {
  const now = new Date(), day = d => new Date(now.getFullYear(), now.getMonth(), now.getDate() - d).getTime(), between = (a, b) => use.log.filter(t => t >= a && t < b).length;
  const types = Object.entries(use.types).filter(([id]) => byId(id)).sort((a, b) => b[1] - a[1]);
  const total = types.reduce((n, t) => n + t[1], 0);
  $('sAll').textContent = total.toLocaleString('en-IN'); $('sDay').textContent = between(day(0), Infinity); $('sTop').textContent = types.length ? byId(types[0][0]).name : 'None yet';
  if (total !== shown) { animateCount($('heroCount'), shown, total); shown = total; }
  const hour = new Date(now).setMinutes(0, 0, 0), clock = t => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric' });
  columns($('c24'), Array.from({ length: 24 }, (_, i) => { const t = hour - (23 - i) * 36e5; return { n: between(t, t + 36e5), full: clock(t), tick: i % 6 === 2 ? clock(t) : '' }; }), 'Hour');
  columns($('c7'), Array.from({ length: 7 }, (_, i) => { const t = day(6 - i); return { n: between(t, day(5 - i)), full: new Date(t).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' }), tick: new Date(t).toLocaleDateString('en-IN', { weekday: 'short' }) }; }), 'Day');
  $('cType').replaceChildren(...(types.length ? types.map(([id, n]) => el('div', { className: 'row' }, el('span', { textContent: byId(id).name }), el('div', {}, el('i', { style: `width:${n / types[0][1] * 100}%` })), el('span', { textContent: n }))) : [el('p', { className: 'empty', textContent: 'Run a lookup and it will show up here.' })]));
  $('wipe').hidden = !types.length;
}
function animateCount(node, from, to) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches || to - from > 50) { node.textContent = to.toLocaleString('en-IN'); return; }
  const t0 = performance.now(), step = now => { const k = Math.min(1, (now - t0) / 500); node.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3)).toLocaleString('en-IN'); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
$('wipe').onclick = () => { use = blank(); save(); stats(); };
stats(); pick(null, false);

/* ---------- Scroll reveal (robust to anchor jumps: anything in or above the viewport is shown) ---------- */
const reveals = all('.r, h1, h2');
reveals.forEach((n, i) => n.style.setProperty('--d', (i % 4 * 0.07) + 's'));
let sweepQueued = false;
const sweep = () => { sweepQueued = false; for (const n of reveals) if (!n.classList.contains('on') && n.getBoundingClientRect().top < innerHeight * .92) n.classList.add('on'); };
const askSweep = () => { if (!sweepQueued) { sweepQueued = true; requestAnimationFrame(sweep); } };
addEventListener('scroll', askSweep, { passive: true }); addEventListener('resize', askSweep); addEventListener('hashchange', () => setTimeout(sweep, 60)); sweep();

/* ---------- Nav: active link, mobile menu, section highlight ---------- */
const menu = $('menu'), links = $('links');
menu.onclick = () => { const open = links.classList.toggle('open'); menu.setAttribute('aria-expanded', open); };
all('a', links).forEach(a => a.onclick = () => { links.classList.remove('open'); menu.setAttribute('aria-expanded', false); });
const navItems = all('a', links).map(a => [a, document.querySelector(a.hash)]).filter(([, s]) => s);
const spot = () => { let cur = null; navItems.forEach(([a, s]) => { if (s.getBoundingClientRect().top < innerHeight * .4) cur = a; }); navItems.forEach(([a]) => a.classList.toggle('on', a === cur)); };
addEventListener('scroll', spot, { passive: true }); spot();

/* ---------- Manual index highlight ---------- */
const idxIO = new IntersectionObserver(es => es.forEach(e => { const link = document.querySelector(`#idx a[href="#${e.target.id}"]`); if (link && e.isIntersecting) { all('#idx a.on').forEach(a => a.classList.remove('on')); link.classList.add('on'); } }), { rootMargin: '-40% 0px -55% 0px' });
entries.forEach(([n]) => idxIO.observe(n));
