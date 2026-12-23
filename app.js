// Galaxy (level 0) > solar system (level 1) > restaurant (level 2).
// All content comes from restaurants.json.
{
const $ = id => document.getElementById(id);
const stage = $('stage'), sky = $('sky'), bodies = $('bodies'), sheet = $('sheet'), labelBox = $('labels');
const ctx = sky.getContext('2d');
const renderer = createPlanetRenderer(bodies);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

let W = 0, H = 0, dpr = 1, bodyScale = 2, side = false;
let systems = [], Rg = 60, ax = 1, ay = 1, galaxyArt = null, data = null;
let level = 0, sys = null, planet = null;          // where we are (or are flying to)
const cam = { ox: 0, oy: 0, s: 1 };                // offset from the anchor body, and scale
let flight = null, orbitTime = 0, orbitSpeed = 1, hot = null;

// ---------- data ----------
function random(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const slug = s => String(s).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x';

function readData(json) {
  data = json;
  const used = new Set();
  const unique = id => { let k = id, n = 2; while (used.has(k)) k = id + '-' + n++; used.add(k); return k; };
  systems = (json.categories || []).map((c, i) => {
    const key = unique(slug(c.id || c.name)), color = hexToRgb(c.color || '#ff6f61');
    const list = c.restaurants || [], crowd = Math.min(1, Math.sqrt(5 / Math.max(1, list.length)));
    const s = { ...c, key, i, color, css: `rgb(${color.map(v => Math.round(v * 255))})`, seed: i * 7.31 + 1.7, x: 0, y: 0, vis: 1 };
    s.planets = list.map((r, j) => {
      const look = r.planet || {}, moon = look.type === 'moon', spread = list.length > 1 ? j / (list.length - 1) : .6;
      return {
        ...r, key: unique(key + '--' + slug(r.id || r.name)), i: j, sys: s,
        style: look.style in STYLES ? look.style : 'continents', rings: !!look.rings,
        hex: look.colors || [c.color], colors: (look.colors || [c.color]).map(hexToRgb),
        size: clamp(look.size || (moon ? .66 : 1), .4, 1.4) * crowd,
        // neighbours in angle sit on far-apart orbits so names stay readable
        angle: -2.2 + j / Math.max(1, list.length) * TAU + i * .5, orbit: mix(.54, .82, list.length > 2 ? (spread * 2 % 1.01) : spread),
        seed: i * 3.17 + j * 5.71 + 1, tilt: [.35, -.3, .2, -.42][j % 4],
      };
    });
    return s;
  });
}

// ---------- layout ----------
function place() {
  const top = 118, bottom = 96, w = W - 32, h = Math.max(120, H - top - bottom);
  const ratio = (H - 214) / (W - 20);
  ax = ratio > 1 ? 1 : clamp(1 / ratio, 1, 1.9); ay = ratio > 1 ? clamp(ratio, 1, 1.4) : 1;
  const n = systems.length, pts = [];
  let s6 = Infinity;
  if (n === 1) pts.push([0, 0]);
  else if (n <= 6) for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i / n * TAU; pts.push([Math.cos(a) * w * .335, Math.sin(a) * h * .37]); }
  else { // many categories: staggered rows, last row centered
    const cols = Math.max(2, Math.round(Math.sqrt(n * w / h * 1.1))), rows = Math.ceil(n / cols), cw = w / cols, rh = h / rows;
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / cols), inRow = Math.min(cols, n - row * cols), k = i % cols;
      pts.push([(k - (inRow - 1) / 2) * cw, (row - (rows - 1) / 2) * rh + (inRow > 1 ? (k % 2 ? .1 : -.1) * rh : 0)]);
    }
    s6 = Math.min(cw * .42 / ax, rh * .33 / ay);
  }
  let near = Math.min(w, h);
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) near = Math.min(near, Math.hypot((pts[i][0] - pts[j][0]) / ax, (pts[i][1] - pts[j][1]) / ay));
  Rg = Math.min(s6, near * .47, w * .19 / ax, h * .17 / ay);
  systems.forEach((s, i) => { [s.x, s.y] = pts[i]; });
}

function bodyPos(p) {
  const a = p.angle + orbitTime * .035;
  return [p.sys.x + Math.cos(a) * p.orbit * Rg * ax, p.sys.y + Math.sin(a) * p.orbit * Rg * ay];
}
const planetR = p => Rg * .18 * p.size, sunR = () => Rg * .19;
const anchor = () => level === 2 ? bodyPos(planet) : level === 1 ? [sys.x, sys.y] : [0, 0];

// Resting camera for the current level: scale, and where on screen the anchor sits.
function home() {
  let s = 1, px = W / 2, py = H / 2 + 8;
  if (level === 1) { s = Math.min((W - 20) / (2 * Rg * ax), (H - 214) / (2 * Rg * ay)); py = H / 2 + 14; }
  if (level === 2) {
    const r = side ? Math.min(W * .19, H * .33) : Math.min(W * .29, H * .135);
    s = r / planetR(planet) * (planet.rings ? .8 : 1);
    px = side ? (W - Math.min(W * .44, 460)) / 2 : W / 2; py = side ? H / 2 + 10 : 62 + r * 1.05;
  }
  return { s, ox: (W / 2 - px) / s, oy: (H / 2 - py) / s };
}

function resize() {
  W = stage.clientWidth; H = stage.clientHeight; dpr = Math.min(devicePixelRatio || 1, 2);
  bodyScale = renderer ? 2 : dpr; // planets render at 2x everywhere so their edges stay smooth
  for (const [c, k] of [[sky, dpr], [bodies, bodyScale]]) { c.width = Math.round(W * k); c.height = Math.round(H * k); }
  side = W > H * 1.05 && W >= 600;
  stage.classList.toggle('side', side);
  sheet.style.setProperty('--sheet-top', Math.round(62 + Math.min(W * .29, H * .135) * 2.2) + 'px');
  if (!systems.length) return;
  place(); paintGalaxy();
  flight = null; Object.assign(cam, home());
}

// ---------- backdrop ----------
function paintGalaxy() {
  const w = W > H ? 1600 : 900, h = Math.round(w * clamp(H / W, .5, 2)), c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d'), rnd = random(12), gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
  g.globalCompositeOperation = 'lighter';
  g.translate(w / 2, h / 2); g.scale(w / 2, h / 2);
  const core = g.createRadialGradient(0, 0, 0, 0, 0, .55);
  core.addColorStop(0, 'rgba(255,232,214,.75)'); core.addColorStop(.18, 'rgba(255,170,150,.3)'); core.addColorStop(1, 'rgba(60,120,130,0)');
  g.fillStyle = core; g.fillRect(-1, -1, 2, 2);
  const px = 2 / w, py = 2 / h, arms = 3;
  for (let i = 0; i < 11000; i++) {
    const t = Math.pow(rnd(), .75), arm = i % arms;
    const a = arm / arms * TAU + t * 4.6 + gauss() * (.62 - t * .2), r = t * .84 + gauss() * .05;
    const col = systems[arm % systems.length].color, m = clamp(t * 1.2 - .1, 0, .75);
    const rgb = [255, 236, 220].map((v, k) => Math.round(mix(v, col[k] * 200 + 55, m)));
    const big = rnd() < .05, dot = big ? 16 + rnd() * 34 : .6 + rnd() * rnd() * 2.2;
    g.fillStyle = `rgba(${rgb},${big ? .028 : (.25 + rnd() * .55) * (1.05 - t * .8)})`;
    g.beginPath(); g.ellipse(Math.cos(a) * r, Math.sin(a) * r, dot * px, dot * py, 0, 0, TAU); g.fill();
  }
  galaxyArt = c;
}

const stars = (() => { const r = random(5); return Array.from({ length: 5 }, () => Array.from({ length: 48 }, () => [r(), r(), .5 + r() * r() * 1.5, .35 + r() * .65])); })();
function drawStars(cx, cy) {
  const T = Math.max(W, H) * 1.05, z = Math.log2(cam.s) * .55 + 40;
  ctx.fillStyle = '#eaf6f4';
  stars.forEach((layer, i) => {  // layers grow and recycle, so zooming always streams past stars
    const f = (z + i / stars.length) % 1, k = 2 ** f, fade = Math.sin(Math.PI * f);
    const ox = cx * .35, oy = cy * .35;
    for (const [x, y, r, a] of layer) {
      const sx = ((((x * T - ox) % T) + T) % T - T / 2) * k + W / 2, sy = ((((y * T - oy) % T) + T) % T - T / 2) * k + H / 2;
      if (sx < 0 || sy < 0 || sx > W || sy > H) continue;
      ctx.globalAlpha = a * fade; ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.fill();
    }
  });
  ctx.globalAlpha = 1;
}

// ---------- drawing ----------
const paint = b => { // plain fallback when WebGL is missing
  const sun = b.style === 'sun', c = b.colors[0].map(v => Math.round(v * 255));
  const g = ctx.createRadialGradient((b.x - b.r * .3) / dpr, (b.y - b.r * .3) / dpr, 0, b.x / dpr, b.y / dpr, b.r / dpr);
  g.addColorStop(0, `rgb(${c})`); g.addColorStop(1, sun ? `rgb(${c})` : `rgb(${c.map(v => v * .3 | 0)})`);
  ctx.globalAlpha = b.alpha ?? 1; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x / dpr, b.y / dpr, b.r / dpr, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
};

function setLabel(el, x, y, alpha, on) {
  const show = alpha > .02;
  if (el._show !== show) { el._show = show; el.style.visibility = show ? '' : 'hidden'; }
  if (!show) return;
  if (!el._w) el._w = el.offsetWidth;
  el.style.transform = `translate(${clamp(x - el._w / 2, 8, Math.max(8, W - el._w - 8)).toFixed(1)}px,${y.toFixed(1)}px)`;
  el.style.opacity = alpha.toFixed(2);
  el.classList.toggle('hot', on);
}

let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
  if (!systems.length) return;
  orbitSpeed = calm.matches ? 0 : mix(orbitSpeed, level === 2 ? 0 : 1, 1 - Math.exp(-dt * 4));
  orbitTime += dt * orbitSpeed;
  if (flight) {
    const t = clamp((now - flight.t0) / flight.ms, 0, 1), e = flight.out ? 1 - (1 - t) ** 3 : t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
    const [x, y, w] = flight.path(e);
    cam.ox = x; cam.oy = y; cam.s = W / w;
    if (t === 1) { Object.assign(cam, home0(flight.to)); flight = null; }
  }
  const [bx, by] = anchor(), cx = bx + cam.ox, cy = by + cam.oy, S = cam.s;
  const X = x => (x - cx) * S + W / 2, Y = y => (y - cy) * S + H / 2;
  const sysS = Math.min((W - 20) / (2 * Rg * ax), (H - 214) / (2 * Rg * ay));
  const g1 = clamp(Math.log(S) / Math.log(sysS), 0, 1), g2 = clamp(Math.log(S / sysS) / Math.log(4), 0, 1);
  const time = calm.matches ? 10 : now / 1000;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#071318'; ctx.fillRect(0, 0, W, H);
  drawStars(cx, cy);
  const gw = W * 1.12 * S, gh = Math.max(200, H * .92) * S;
  ctx.globalAlpha = .85 * (1 - g1 * .88); ctx.drawImage(galaxyArt, X(0) - gw / 2, Y(0) - gh / 2, gw, gh); ctx.globalAlpha = 1;
  if (renderer) renderer.begin(time);
  const draw = b => { b.x *= bodyScale; b.y *= bodyScale; b.r *= bodyScale; (renderer ? renderer.draw : paint)(b); };

  for (const s of systems) {
    s.vis = mix(s.vis, !sys || sys === s ? 1 : 0, 1 - Math.exp(-dt * 5));
    const x = X(s.x), y = Y(s.y), R = Rg * S * 1.5, v = Math.max(s.vis, 1 - g1);
    if (v > .02 && x + R * ax > 0 && x - R * ax < W && y + R * ay > 0 && y - R * ay < H) {
      const c = s.color.map(k => Math.round(k * 255));
      ctx.save(); ctx.translate(x, y); ctx.scale(ax, ay);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
      g.addColorStop(0, `rgba(${c},${.34 * v})`); g.addColorStop(.45, `rgba(${c},${.1 * v})`); g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g; ctx.fillRect(-R, -R, 2 * R, 2 * R); ctx.restore();
      ctx.strokeStyle = `rgba(253,246,234,${.26 * v * (1 - g2 * .7)})`; ctx.lineWidth = 1;
      for (const p of s.planets) { ctx.beginPath(); ctx.ellipse(x, y, p.orbit * Rg * S * ax, p.orbit * Rg * S * ay, 0, 0, TAU); ctx.stroke(); }
      draw({ x, y, r: sunR() * S, style: 'sun', colors: [s.color], seed: s.seed, alpha: v * (1 - g2 * .45) });
    }
    setLabel(s.el, x, y + Rg * S * ay * .98 + 6, clamp(2.1 - g1 * 3, 0, 1), hot === s);
    for (const p of s.planets) {
      const [wx, wy] = bodyPos(p), sx = X(wx), sy = Y(wy), r = planetR(p) * S;
      if (v > .02) {
        const d = Math.hypot(s.x - wx, s.y - wy) || 1;
        const light = [mix((s.x - wx) / d * .8, -.55, g2), mix(-(s.y - wy) / d * .8, .5, g2), .72];
        draw({ x: sx, y: sy, r: r * (hot === p ? 1.08 : 1), style: p.style, colors: p.colors, seed: p.seed, spin: time * .14 + p.seed, tilt: p.tilt, rings: p.rings, light, alpha: v });
      }
      const near = sys === s ? clamp(1 - Math.abs(Math.log(S / sysS)) * 1.9, 0, 1) : 0;
      setLabel(p.el, sx, sy + r * (p.rings ? 1.35 : 1.12) + 6, near, hot === p);
    }
  }
}
const home0 = to => ({ ox: to[0], oy: to[1], s: W / to[2] });

// ---------- flying ----------
// Smooth zoom-and-pan path (van Wijk & Nuij), same idea as d3.interpolateZoom.
function zoomPath([x0, y0, w0], [x1, y1, w1]) {
  const dx = x1 - x0, dy = y1 - y0, d2 = dx * dx + dy * dy, rho = 1.41;
  if (d2 < 1e-6) { const S = Math.log(w1 / w0) / rho; const f = t => [x0 + t * dx, y0 + t * dy, w0 * Math.exp(rho * t * S)]; f.length_ = Math.abs(S); return f; }
  const d1 = Math.sqrt(d2), r2 = rho * rho, r4 = r2 * r2;
  const b0 = (w1 * w1 - w0 * w0 + r4 * d2) / (2 * w0 * r2 * d1), b1 = (w1 * w1 - w0 * w0 - r4 * d2) / (2 * w1 * r2 * d1);
  const a0 = -Math.asinh(b0), a1 = -Math.asinh(b1), S = (a1 - a0) / rho, ch = Math.cosh(a0), sh = Math.sinh(a0);
  const f = t => { const s = t * S, u = w0 / (r2 * d1) * (ch * Math.tanh(rho * s + a0) - sh); return [x0 + u * dx, y0 + u * dy, w0 * ch / Math.cosh(rho * s + a0)]; };
  f.length_ = Math.abs(S); return f;
}
function flyCam(target, out, ms) {
  const to = [target.ox, target.oy, W / target.s], path = zoomPath([cam.ox, cam.oy, W / cam.s], to);
  flight = { path, to, out, t0: performance.now(), ms: calm.matches ? 1 : ms || clamp(path.length_ * 1000, 380, 1500) };
}
function go(lv, s, p, opt = {}) {
  const [x0, y0] = level === 0 || sys ? anchor() : [0, 0];
  const moved = lv !== level || s !== sys || p !== planet;
  level = lv; sys = lv > 0 ? s : null; planet = lv > 1 ? p : null; hot = null;
  const [x1, y1] = anchor();
  cam.ox += x0 - x1; cam.oy += y0 - y1;
  if (opt.jump) { flight = null; Object.assign(cam, home()); } else flyCam(home(), opt.out, opt.ms);
  if (moved || opt.jump) showUI(opt);
}
const goHome = () => go(level, sys, planet, { out: true });
function up(opt) { if (level === 2) go(1, sys, null, opt); else if (level === 1) go(0, null, null, opt); }
function sibling(step, opt) {
  const list = level === 2 ? sys.planets : systems, i = (level === 2 ? planet : sys).i;
  if (!level) return;
  if (list.length < 2) return goHome();
  const next = list[(i + step + list.length) % list.length];
  level === 2 ? go(2, sys, next, opt) : go(1, next, null, opt);
}

// ---------- panels ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
function safeUrl(u, image) { try { const x = new URL(u, document.baseURI); return /^https?:$/.test(x.protocol) || (image && /^(data|blob):$/.test(x.protocol)) ? x.href : ''; } catch { return ''; } }

// Drawn picture used when a restaurant has no "image" yet: its diner, on its own planet.
function postcard(p) {
  const ok = p.hex.map(h => /^#[0-9a-f]{6}$/i.test(h) ? h : '#cccccc'), [a, b = a, c = a, d = a] = ok, r = random(Math.round(p.seed * 100)), n = String(p.name);
  const fs = Math.min(23, 172 / (n.length * .64)), w = Math.max(120, n.length * fs * .64 + 30), sun = p.sys.css;
  const dots = Array.from({ length: 34 }, () => `<circle cx="${(r() * 400).toFixed()}" cy="${(r() * 110).toFixed()}" r="${(.5 + r()).toFixed(1)}"/>`).join('');
  const awning = Array.from({ length: 10 }, (_, i) => `<path d="M${130 + i * 14} 118h14v13a7 7 0 0 1-14 0z" fill="${i % 2 ? '#fdf6ea' : sun}"/>`).join('');
  return `<svg viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Drawing of ${esc(n)} on its own planet">
  <defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a1c24"/><stop offset="1" stop-color="${sun}"/></linearGradient></defs>
  <rect width="400" height="200" fill="url(#g1)"/><g fill="#fdf6ea">${dots}</g>
  <circle cx="338" cy="62" r="25" fill="${d}"/><path d="M338 37a25 25 0 0 1 0 50 34 34 0 0 0 0-50" fill="#071318" opacity=".35"/>
  <path d="M0 150Q70 112 150 142T300 134T400 146V200H0z" fill="${b}"/><path d="M0 150Q70 112 150 142T300 134T400 146V200H0z" fill="#071318" opacity=".45"/>
  <path d="M0 176Q200 146 400 176V200H0z" fill="${a}"/><ellipse cx="62" cy="182" rx="20" ry="4" fill="${b}" opacity=".6"/><ellipse cx="338" cy="184" rx="26" ry="5" fill="${b}" opacity=".6"/>
  <path d="M136 166h128l22 6H120z" fill="#071318" opacity=".35"/>
  <rect x="136" y="96" width="128" height="72" rx="5" fill="#fdf6ea"/><path d="M228 96h31a5 5 0 0 1 5 5v62a5 5 0 0 1-5 5h-31z" fill="#071318" opacity=".14"/>
  <rect x="146" y="126" width="66" height="28" rx="3" fill="#ffe3a0"/><path d="M179 126v28" stroke="#fdf6ea" stroke-width="3"/><rect x="224" y="126" width="28" height="42" rx="3" fill="${sun}"/><circle cx="246" cy="149" r="2" fill="#fdf6ea"/>
  ${awning}<path d="M170 96V80M230 96V80" stroke="#0b1e25" stroke-width="5"/>
  <rect x="${200 - w / 2}" y="44" width="${w}" height="40" rx="12" fill="#0b1e25" stroke="${sun}" stroke-width="3"/>
  <text x="200" y="${64 + fs * .35}" text-anchor="middle" font-family="Titan One, Arial Rounded MT Bold, sans-serif" font-size="${fs}" fill="#fdf6ea">${esc(n)}</text></svg>`;
}

function fillSheet(p) {
  $('name').textContent = p.name;
  $('meta').textContent = [p.tagline, p.price].filter(Boolean).join(', ');
  $('desc').textContent = p.description || '';
  $('fav').hidden = !p.favorite; $('fav').lastElementChild.textContent = p.favorite || '';
  const box = $('picture'), src = p.image && safeUrl(p.image, true);
  box.innerHTML = postcard(p);
  if (src) { const img = new Image(); img.alt = p.name; img.draggable = false; img.onload = () => planet === p && box.replaceChildren(img); img.src = src; }
  const link = $('link'), url = p.link && safeUrl(p.link);
  link.hidden = !url;
  if (url) { link.href = url; link.firstElementChild.textContent = p.linkLabel || (/google\.[a-z.]+\/maps|maps\.apple/.test(url) ? 'Find it on the map' : 'Visit website'); }
  sheet.scrollTop = 0;
}

const touch = matchMedia('(pointer: coarse)').matches;
function showUI(opt = {}) {
  document.documentElement.style.setProperty('--accent', sys ? sys.css : '#ff6f61');
  const [h1, p] = $('heading').children;
  h1.textContent = level ? sys.name : data.title || 'Our food galaxy';
  p.textContent = (level ? sys.description : data.subtitle) || '';
  $('heading').classList.toggle('off', level === 2);
  $('back').hidden = !level; $('back').lastElementChild.textContent = level === 2 ? sys.name : 'Galaxy';
  $('hint').textContent = touch ? 'Tap or pinch a system to zoom in' : 'Click or scroll on a system to zoom in';
  $('hint').hidden = level > 0;
  const list = level === 2 ? sys.planets : systems, me = level === 2 ? planet : sys;
  $('siblings').hidden = !level || list.length < 2;
  $('prev').hidden = list.length === 2;  // with two, both ways lead to the same place
  if (level) {
    $('prev').lastElementChild.textContent = list[(me.i - 1 + list.length) % list.length].name;
    $('next').firstElementChild.textContent = list[(me.i + 1) % list.length].name;
  }
  if (level === 2) fillSheet(planet);
  sheet.classList.toggle('on', level === 2); sheet.inert = level !== 2;
  if (level === 2 && !opt.keepFocus) $('name').focus({ preventScroll: true });
  const key = level === 2 ? planet.key : level ? sys.key : '';
  if (location.hash.slice(1) !== key) location.hash = key;  // so the phone's Back button zooms out
}
function readHash(jump) {
  const key = location.hash.slice(1);
  if (key === (level === 2 ? planet.key : level ? sys.key : '') && !jump) return;
  const p = systems.flatMap(s => s.planets).find(q => q.key === key), s = p ? p.sys : systems.find(q => q.key === key);
  go(p ? 2 : s ? 1 : 0, s || null, p || null, { jump });
}

// ---------- gestures ----------
function screenPos(x, y) { const [bx, by] = anchor(); return [(x - bx - cam.ox) * cam.s + W / 2, (y - by - cam.oy) * cam.s + H / 2]; }
function nearest(px, py) { // closest thing one level in, with its distance in body-sizes
  let best = null, dist = 1e9;
  for (const b of level === 0 ? systems : level === 1 ? sys.planets : []) {
    const [x, y] = level ? screenPos(...bodyPos(b)) : screenPos(b.x, b.y);
    const r = level ? Math.max(planetR(b) * cam.s + 10, 32) : Math.max(Rg * cam.s * 1.12, 40);
    const d = level ? Math.min(Math.hypot(px - x, py - y) / r, Math.hypot((px - x) / 56, (py - y - r - 6) / 18)) : Math.hypot((px - x) / ax, (py - y) / ay) / r;
    if (d < dist) { dist = d; best = b; }
  }
  return { best, hit: dist <= 1 ? best : null };
}
const enter = (b, opt) => level === 0 ? go(1, b, null, opt) : go(2, sys, b, opt);
function zoomAt(px, py, f) {
  const base = home().s, s1 = clamp(cam.s * f, base * (level ? .16 : .6), base * (level === 2 ? 1.35 : 7));
  cam.ox += (px - W / 2) * (1 / cam.s - 1 / s1); cam.oy += (py - H / 2) * (1 / cam.s - 1 / s1); cam.s = s1;
}
// After a zoom gesture: move a level in or out, or ease back into place.
function settle(px, py, f) {
  const ratio = cam.s / home().s;
  if (level < 2 && (f > 1.28 || (level === 0 && f > 1 && ratio > 1.4))) { const { best } = nearest(px, py); if (best) return enter(best, { out: true }); }
  if (level > 0 && f < .8) { if (level === 2 && ratio < .13) return go(0, null, null, { out: true }); return up({ out: true }); }
  if (level === 0) {
    const h = home(), s = clamp(cam.s, 1, 1.35), mx = W / 2 * (1 - 1 / s) + .1, my = H / 2 * (1 - 1 / s) + .1;
    return flyCam({ s, ox: clamp(cam.ox, h.ox - mx, h.ox + mx), oy: clamp(cam.oy, h.oy - my, h.oy + my) }, true);
  }
  goHome();
}

const ptrs = new Map();
let g = null;
const middle = () => { const a = [...ptrs.values()], n = a.length; const x = a.reduce((s, p) => s + p.x, 0) / n, y = a.reduce((s, p) => s + p.y, 0) / n; return { x, y, d: n > 1 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0 }; };
stage.addEventListener('pointerdown', e => {
  if (e.button > 0 || !systems.length || e.target.closest('button')) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const inSheet = !!e.target.closest('#sheet');
  if (ptrs.size === 1) g = { s: cam.s, x: e.clientX, y: e.clientY, t: e.timeStamp, inSheet, far: 0, vx: 0, multi: false, live: !inSheet };
  if (ptrs.size === 2 && g) { g.multi = g.live = true; g.s = cam.s; }
  if (g.live) { flight = null; clearTimeout(wheelTimer); wheelAcc = 1; }
  g.mid = middle();
});
addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId);
  if (!p) { if (e.pointerType === 'mouse' && systems.length) { hot = e.target.closest('#sheet, button') ? null : nearest(e.clientX, e.clientY).hit; stage.style.cursor = hot ? 'pointer' : ''; } return; }
  const dtm = Math.max(1, e.timeStamp - (p.t || e.timeStamp - 16));
  g.vx = mix(g.vx, (e.clientX - p.x) / dtm, .4); g.lastMove = e.timeStamp;
  p.x = e.clientX; p.y = e.clientY; p.t = e.timeStamp;
  g.far = Math.max(g.far, Math.hypot(e.clientX - g.x, e.clientY - g.y));
  if (!g.live || (g.far < 8 && !g.multi)) { g.mid = middle(); return; }
  if (g.far >= 8 && !g.held && !g.inSheet) { g.held = true; stage.setPointerCapture(e.pointerId); }
  const m = middle(), drag = g.multi || level === 0 ? 1 : .55;
  cam.ox -= (m.x - g.mid.x) * drag / cam.s; cam.oy -= (m.y - g.mid.y) * drag / cam.s;
  if (ptrs.size > 1 && g.mid.d) zoomAt(m.x, m.y, m.d / g.mid.d);
  g.mid = m; if (ptrs.size > 1) g.focal = m;
});
function release(e) {
  if (!ptrs.delete(e.pointerId)) return;
  if (ptrs.size) { g.mid = middle(); return; }
  const q = g; g = null;
  if (!q.live) return;
  if (q.multi) return settle((q.focal || q.mid).x, (q.focal || q.mid).y, cam.s / q.s);
  if (e.type === 'pointerup' && q.far < 8) { const { hit } = nearest(q.x, q.y); return hit ? enter(hit) : settle(q.x, q.y, 1); }
  const dx = e.clientX - q.x, dy = e.clientY - q.y, v = e.timeStamp - (q.lastMove || 0) < 80 ? q.vx : 0;
  if (e.type === 'pointerup' && level && Math.abs(dx) > Math.abs(dy) && (Math.abs(dx) > 70 || Math.abs(v) > .45 && dx * v > 0)) return sibling(dx < 0 ? 1 : -1, { out: true });
  settle(q.x, q.y, 1);
}
addEventListener('pointerup', release); addEventListener('pointercancel', release);

let wheelTimer = 0, wheelAcc = 1, wheelLock = 0;
stage.addEventListener('wheel', e => {
  if (!systems.length) return;
  const inSheet = e.target.closest('#sheet');
  if (inSheet && !e.ctrlKey && (e.deltaY > 0 ? sheet.scrollTop + sheet.clientHeight < sheet.scrollHeight - 1 : sheet.scrollTop > 0)) { wheelLock = Math.max(wheelLock, e.timeStamp + 250); return; }
  e.preventDefault();
  if (e.timeStamp < wheelLock) { wheelLock = Math.max(wheelLock, e.timeStamp + 90); return; } // swallow trackpad glide after a level change
  const d = clamp(e.deltaY * (e.deltaMode === 1 ? 24 : 1) * (e.ctrlKey ? 6 : 1), -160, 160), f = Math.exp(-d * .0021), x = e.clientX, y = e.clientY;
  if (!d) return;
  flight = null; wheelAcc *= f; zoomAt(x, y, f);
  clearTimeout(wheelTimer);
  const done = () => { const a = wheelAcc, l = level; wheelAcc = 1; settle(x, y, a); if (l !== level) wheelLock = performance.now() + 550; };
  if ((wheelAcc > 1.28 && level < 2) || (wheelAcc < .8 && level > 0)) done(); else wheelTimer = setTimeout(done, 200);
}, { passive: false });
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault()); // iOS page zoom

$('back').onclick = () => up();
$('prev').onclick = () => sibling(-1, { keepFocus: true });
$('next').onclick = () => sibling(1, { keepFocus: true });
addEventListener('keydown', e => {
  if (!systems.length || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Escape' || e.key === '-') up();
  else if (e.key === 'ArrowLeft') sibling(-1); else if (e.key === 'ArrowRight') sibling(1);
});
addEventListener('hashchange', () => systems.length && readHash());
addEventListener('resize', resize);

// ---------- start ----------
function start(json) {
  readData(json);
  if (!systems.length) throw new Error('restaurants.json has no categories.');
  document.title = json.title || document.title;
  for (const b of systems.flatMap(s => [s, ...s.planets])) {
    b.el = document.createElement('button'); b.el.type = 'button'; b.el.textContent = b.name; if (!b.sys) b.el.className = 'sys';
    b.el.onclick = () => b.sys ? go(2, b.sys, b) : go(1, b, null);
    b.el.onfocus = () => { hot = b; }; b.el.onblur = () => { hot = null; };
    labelBox.append(b.el);
  }
  document.fonts?.ready.then(() => systems.flatMap(s => [s, ...s.planets]).forEach(b => { b.el._w = 0; }));
  resize();
  if (location.hash.length > 1) readHash(true);
  else { showUI(); cam.s = .22; flyCam(home(), true, 2200); }
  requestAnimationFrame(frame);
}
fetch('restaurants.json', { cache: 'no-store' })
  .then(r => { if (!r.ok) throw new Error(`restaurants.json could not be loaded (${r.status}).`); return r.text(); })
  .then(t => { try { return JSON.parse(t); } catch (e) { throw new Error(`restaurants.json has a typo: ${e.message}`); } })
  .then(start)
  .catch(e => {
    console.error(e);
    $('error').hidden = false;
    $('error').textContent = location.protocol === 'file:' ? 'This page needs a web server to read restaurants.json.\nRun "node serve.js" in this folder, then open http://localhost:5173' : e.message;
  });
}
