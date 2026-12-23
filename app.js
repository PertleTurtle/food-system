// Galaxy (level 0) > solar system (level 1) > restaurant (level 2).
// All content comes from restaurants.json.
{
const $ = id => document.getElementById(id);
const stage = $('stage'), sky = $('sky'), bodies = $('bodies'), sheet = $('sheet'), labelBox = $('labels');
const ctx = sky.getContext('2d');
const renderer = createPlanetRenderer(bodies), rocket = createRocket($('fx'));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

let W = 0, H = 0, dpr = 1, bodyScale = 2, side = false;
let systems = [], Rg = 60, ax = 1, ay = 1, galaxyArt = null, data = null;
let level = 0, sys = null, planet = null;          // where we are (or are flying to)
const cam = { ox: 0, oy: 0, s: 1 };                // offset from the anchor body, and scale
let nebula = null, gas = null, gasFade = 0, quality = 1, slow = 0, sheetTimer = 0, spinning = 0, meteor = { at: 3 };
const drift = { x: 0, y: 0, px: null, py: 0, vx: 0, vy: 0, s: 1 };  // how far the stars have slid by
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
        style: look.style in SURFACES ? look.style : 'continents', rings: !!look.rings,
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
  const top = 118, bottom = 150, w = W - 32, h = Math.max(120, H - top - bottom);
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
const holeR = () => Math.min(W, H - 268) * .042;
const holeOpen = () => systems.every(s => Math.hypot(s.x / ax, s.y / ay) > Rg + holeR() * 2);   // hidden if a system sits in the middle
// Where the rocket rests: circling the galaxy's heart, circling a sun, or standing on a planet's north pole.
function berth(lv, s, p, time, X, Y, S) {
  if (lv === 2) {
    const [wx, wy] = bodyPos(p), r = planetR(p) * S, size = r * .29, nx = -Math.sin(p.tilt), ny = -Math.cos(p.tilt), up = r * .936 + size * .75 * .936;
    return { x: X(wx) + nx * up, y: Y(wy) + ny * up, nx, ny, size, head: p.tilt, pitch: .36, roll: time * .14 + p.seed, land: true, dust: p.colors[0].map(v => Math.round(v * 255)).join() };
  }
  const a = lv ? time * .5 + s.seed : time * .4, rx = lv ? Rg * .345 * ax : holeR() * 4.6, ry = lv ? Rg * .345 * ay : holeR() * 3.4;
  const dx = -Math.sin(a) * rx, dy = Math.cos(a) * ry;
  return { x: X((lv ? s.x : 0) + Math.cos(a) * rx), y: Y((lv ? s.y : 0) + Math.sin(a) * ry), nx: 0, ny: -1, size: lv ? Rg * S * .1 : clamp(Math.min(W, H) * .04, 15, 26) * S ** .6, head: Math.atan2(-dx, -dy), pitch: -.25, roll: a, land: false };
}
const planetR = p => Rg * .18 * p.size, sunR = () => Rg * .19;
const anchor = () => level === 2 ? bodyPos(planet) : level === 1 ? [sys.x, sys.y] : [0, 0];

// Resting camera for the current level: scale, and where on screen the anchor sits.
function home() {
  let s = 1, px = W / 2, py = H / 2 - 16;
  if (level === 1) { s = Math.min((W - 20) / (2 * Rg * ax), (H - 214) / (2 * Rg * ay)); py = H / 2 + 14; }
  if (level === 2) {
    const r = side ? Math.min(W * .19, H * .33) : Math.min(W * .28, H * .125);
    s = r / planetR(planet) * (planet.rings ? .8 : 1);
    px = side ? (W - Math.min(W * .44, 460)) / 2 : W / 2; py = side ? H / 2 + 26 : 96 + r;
  }
  return { s, ox: (W / 2 - px) / s, oy: (H / 2 - py) / s };
}

let paintedFor = '';
function resize() {
  W = stage.clientWidth; H = stage.clientHeight; dpr = Math.min(devicePixelRatio || 1, 3) * quality;
  bodyScale = renderer ? Math.max(2 * quality, dpr) : dpr; // at least 2x, so edges stay smooth
  for (const [c, k] of [[sky, dpr], [bodies, bodyScale], [$('fx'), Math.min(dpr, 2)]]) { c.width = Math.round(W * k); c.height = Math.round(H * k); }
  side = W > H * 1.05 && W >= 600;
  stage.classList.toggle('side', side);
  sheet.style.setProperty('--sheet-top', Math.round(96 + Math.min(W * .28, H * .125) * 2.1) + 'px');
  if (!systems.length) return;
  place();
  const key = W + 'x' + H; if (key !== paintedFor) { paintedFor = key; paintGalaxy(); }
  flight = null; Object.assign(cam, home());
}
function refit() { // new resolution, same view
  const keep = { ...cam }, f = flight; resize(); Object.assign(cam, keep); flight = f;
}

// ---------- backdrop ----------
function paintGas() { // clouds behind everything, once the GPU is ready for them
  const k = Math.min(devicePixelRatio || 1, 2), arms = [0, 1, 2].map(i => systems[i % systems.length].color), w = W > H ? 1800 : 1000;
  nebula = renderer.paint(0, W * 1.15 * k, H * 1.15 * k, arms, 3.3);
  gas = renderer.paint(1, w, Math.round(w * clamp(H / W, .5, 2)), arms, 7.7);
}
function paintGalaxy() {
  const w = W > H ? 2000 : 1200, h = Math.round(w * clamp(H / W, .5, 2)), c = document.createElement('canvas'), u = w / (W > H ? 1500 : 850);
  c.width = w; c.height = h;
  const g = c.getContext('2d'), rnd = random(12), gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 15000; i++) {
    const t = Math.pow(rnd(), .72), arm = i % 3;
    const a = arm / 3 * TAU + t * 4.6 + gauss() * (.6 - t * .2), r = t * .84 + gauss() * .05;
    const col = systems[arm % systems.length].color, m = clamp(t * 1.2 - .1, 0, .7), bright = rnd() < .006;
    const rgb = [255, 238, 224].map((v, j) => Math.round(mix(v, col[j] * 200 + 55, m)));
    const x = w / 2 * (1 + Math.cos(a) * r), y = h / 2 * (1 + Math.sin(a) * r), dot = (bright ? 1 + rnd() * .7 : .35 + rnd() * rnd() * 1.05) * u;
    if (bright) { const q = g.createRadialGradient(x, y, 0, x, y, dot * 6); q.addColorStop(0, `rgba(${rgb},.5)`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fillRect(x - dot * 6, y - dot * 6, dot * 12, dot * 12); }
    g.fillStyle = `rgba(${rgb},${bright ? 1 : (.3 + rnd() * .6) * (1.05 - t * .7)})`;
    g.beginPath(); g.arc(x, y, dot, 0, TAU); g.fill();
  }
  galaxyArt = c; nebula = gas = null;
}

const starArt = ['#ffffff', '#bfe0ff', '#ffdcb8'].map(color => { // soft glow with a fine cross flare
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const g = c.getContext('2d'), q = g.createRadialGradient(48, 48, 0, 48, 48, 30);
  q.addColorStop(0, '#fff'); q.addColorStop(.09, '#fff'); q.addColorStop(.16, color + '66'); q.addColorStop(1, color + '00');
  g.fillStyle = q; g.fillRect(0, 0, 96, 96);
  for (const flip of [0, 1]) { const l = flip ? g.createLinearGradient(48, 0, 48, 96) : g.createLinearGradient(0, 48, 96, 48); l.addColorStop(0, color + '00'); l.addColorStop(.5, color + 'cc'); l.addColorStop(1, color + '00'); g.fillStyle = l; flip ? g.fillRect(47.4, 0, 1.2, 96) : g.fillRect(0, 47.4, 96, 1.2); }
  return c;
});
const stars = (() => { const r = random(5); return Array.from({ length: 5 }, () => Array.from({ length: 80 }, () => { const m = r() ** 5; return [r(), r(), .35 + m * 1.7, .3 + r() * .7, r() * 3 | 0, r() * TAU]; })); })();
function drawStars(cx, cy, time) {
  // Slide with the camera; quick flights stretch the stars into streaks.
  if (drift.px === null) { drift.px = cx; drift.py = cy; }
  const mx = clamp((cx - drift.px) * cam.s * .32, -90, 90), my = clamp((cy - drift.py) * cam.s * .32, -90, 90), grow = clamp(Math.log(cam.s / drift.s), -.2, .2);
  drift.x += mx; drift.y += my; drift.px = cx; drift.py = cy; drift.s = cam.s;
  drift.vx = mix(drift.vx, mx, .5); drift.vy = mix(drift.vy, my, .5);
  const T = Math.max(W, H) * 1.05, z = Math.log2(cam.s) * .55 + 40, wrap = v => ((v % T) + T) % T - T / 2;
  const moving = !calm.matches && (flight || Math.hypot(drift.vx, drift.vy) > 2);
  ctx.lineCap = 'round';
  stars.forEach((layer, i) => {  // layers grow and recycle, so zooming always streams past stars
    const f = (z + i / stars.length) % 1, k = 2 ** f, fade = Math.sin(Math.PI * f);
    for (const [x, y, r, a, tint, ph] of layer) {
      const sx = wrap(x * T - drift.x) * k + W / 2, sy = wrap(y * T - drift.y) * k + H / 2;
      if (sx < -40 || sy < -40 || sx > W + 40 || sy > H + 40) continue;
      const lx = drift.vx * k * 2.2 - (sx - W / 2) * grow * 3.4, ly = drift.vy * k * 2.2 - (sy - H / 2) * grow * 3.4, len = moving ? Math.hypot(lx, ly) : 0;
      if (len > 3) {
        ctx.globalAlpha = a * fade * .75; ctx.strokeStyle = ['#ffffff', '#bfe4ff', '#ffe3c4'][tint]; ctx.lineWidth = r * 1.3;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + lx, sy + ly); ctx.stroke();
      } else {
        const big = r > .95; ctx.globalAlpha = a * fade * (big ? .75 + .25 * Math.sin(time * 1.4 + ph) : 1);
        const q = big ? r * 15 : r * 7; ctx.drawImage(starArt[tint], big ? 0 : 18, big ? 0 : 18, big ? 96 : 60, big ? 96 : 60, sx - q / 2, sy - q / 2, q, q);
      }
    }
  });
  if (!calm.matches) { // now and then, a shooting star
    if (time > meteor.at) meteor = { at: time + 4 + Math.random() * 7, t0: time, x: Math.random() * W, y: Math.random() * H * .45, a: .35 + Math.random() * .5, d: Math.random() < .5 ? 1 : -1 };
    const k = (time - meteor.t0) / .9;
    if (k >= 0 && k < 1) {
      const c = Math.cos(meteor.a) * meteor.d, q = Math.sin(meteor.a), L = Math.max(W, H) * .5, hx = meteor.x + c * L * k, hy = meteor.y + q * L * k, tail = 130 * Math.sin(Math.PI * k);
      const grad = ctx.createLinearGradient(hx, hy, hx - c * tail, hy - q * tail); grad.addColorStop(0, '#fff'); grad.addColorStop(.2, 'rgba(190,232,255,.7)'); grad.addColorStop(1, 'rgba(190,232,255,0)');
      ctx.globalAlpha = Math.sin(Math.PI * k); ctx.strokeStyle = grad; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - c * tail, hy - q * tail); ctx.stroke();
      ctx.drawImage(starArt[1], hx - 13, hy - 13, 26, 26);
    }
  }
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

// How far along a flight is, 0 to 1. During an abduction the camera nearly stops halfway.
function progress(f, now) {
  const el = now - f.t0; if (!f.hold) return clamp(el / f.ms, 0, 1);
  if (el < 1100) return .42 * (1 - (1 - clamp(el / 1100, 0, 1)) ** 3);
  if (el < f.hold) return mix(.42, .48, (el - 1100) / (f.hold - 1100));
  const t = clamp((el - f.hold) / (f.ms - f.hold), 0, 1); return mix(.48, 1, t * t * (3 - 2 * t));
}
let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const gap = now - last, dt = Math.min(.05, gap / 1000 || 0); last = now;
  if (!systems.length) return;
  // Struggling device: trade some sharpness for smooth motion.
  if (gap < 200 && !renderer?.busy()) { slow = mix(slow, gap > 38 ? 1 : 0, .03); if (slow > .75 && quality > .55 && dpr > 1.2) { quality *= .8; slow = 0; refit(); } }
  orbitSpeed = calm.matches ? 0 : mix(orbitSpeed, level === 2 ? 0 : 1, 1 - Math.exp(-dt * 4));
  orbitTime += dt * orbitSpeed;
  if (flight) {
    const t = progress(flight, now), e = flight.ease ? flight.ease(t) : flight.out ? 1 - (1 - t) ** 3 : t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
    const [x, y, w] = flight.path(e);
    cam.ox = x; cam.oy = y; cam.s = W / w;
    if (t === 1) { Object.assign(cam, home0(flight.to)); flight = null; }
  }
  const [bx, by] = anchor(), S = cam.s, [jx, jy] = rocket.shake(now / 1000), cx = bx + cam.ox + jx / S, cy = by + cam.oy + jy / S;
  const X = x => (x - cx) * S + W / 2, Y = y => (y - cy) * S + H / 2;
  const sysS = Math.min((W - 20) / (2 * Rg * ax), (H - 214) / (2 * Rg * ay));
  const g1 = clamp(Math.log(S) / Math.log(sysS), 0, 1), g2 = clamp(Math.log(S / sysS) / Math.log(4), 0, 1);
  const time = calm.matches ? 10 : now / 1000;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#071318'; ctx.fillRect(0, 0, W, H);
  if (!nebula && renderer?.artReady()) paintGas();
  if (nebula) { gasFade = Math.min(1, gasFade + dt * .9); ctx.globalAlpha = gasFade; const nx = Math.sin(drift.x * .0011) * W * .07, ny = Math.sin(drift.y * .0011) * H * .07; ctx.drawImage(nebula, -W * .075 - nx, -H * .075 - ny, W * 1.15, H * 1.15); ctx.globalAlpha = 1; }
  drawStars(cx, cy, time);
  const gw = W * 1.12 * S, gh = Math.max(200, H * .92) * S;
  ctx.globalAlpha = .85 * (1 - g1 * .88); if (gas) { const o = ctx.globalAlpha; ctx.globalAlpha = o * gasFade; ctx.drawImage(gas, X(0) - gw / 2, Y(0) - gh / 2, gw, gh); ctx.globalAlpha = o; } ctx.drawImage(galaxyArt, X(0) - gw / 2, Y(0) - gh / 2, gw, gh); ctx.globalAlpha = 1;
  const hd = renderer && !renderer.failed();
  if (hd) renderer.begin(time);
  const fun = rocket.fun, dance = calm.matches ? 0 : fun.level(now), beat = dance && fun.beat(now);
  const mirror = (x, y, r, a, glow) => { if (hd && dance * a > .01) renderer.special('ball', { x: x * bodyScale, y: y * bodyScale, r: r * bodyScale }, 1.7, { uTime: time, uAlpha: dance * a, uBeat: beat, uGlow: glow }); };
  const draw = b => { b.x *= bodyScale; b.y *= bodyScale; b.r *= bodyScale; (hd ? renderer.draw : paint)(b); };

  if (hd && g1 < 1 && holeOpen()) renderer.special('hole', { x: X(0) * bodyScale, y: Y(0) * bodyScale, r: holeR() * S * bodyScale }, 4.2, { uTime: time, uAlpha: (1 - g1) * gasFade, c1: [1, .42, .3] });
  if (g1 < 1 && holeOpen()) mirror(X(0), Y(0), holeR() * S * 1.5 * (1 + beat * .12), 1 - g1, [1, .6, .8]);
  for (const s of systems) {
    s.vis = mix(s.vis, !sys || sys === s || (flight && flight.hop && level === 1) ? 1 : 0, 1 - Math.exp(-dt * 5));
    const x = X(s.x), y = Y(s.y), R = Rg * S * 1.5, v = Math.max(s.vis, 1 - g1);
    if (v > .02 && x + R * ax > 0 && x - R * ax < W && y + R * ay > 0 && y - R * ay < H) {
      const c = s.color.map(k => Math.round(k * 255));
      ctx.save(); ctx.translate(x, y); ctx.scale(ax, ay);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
      g.addColorStop(0, `rgba(${c},${.34 * v})`); g.addColorStop(.45, `rgba(${c},${.1 * v})`); g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g; ctx.fillRect(-R, -R, 2 * R, 2 * R); ctx.restore();
      ctx.strokeStyle = `rgba(253,246,234,${.24 * v * (1 - g2 * .7)})`; ctx.lineWidth = .8;
      for (const p of s.planets) { ctx.beginPath(); ctx.ellipse(x, y, p.orbit * Rg * S * ax, p.orbit * Rg * S * ay, 0, 0, TAU); ctx.stroke(); }
      s.kick = (s.kick || 0) * Math.exp(-dt * 5);
      draw({ x, y, r: sunR() * S * (1 + s.kick * .55), style: 'sun', colors: [s.color], seed: s.seed, alpha: v * (1 - g2 * .45) });
      mirror(x, y, sunR() * S * (1 + s.kick * .55 + beat * .12), v * (1 - g2 * .45), s.color);
    }
    setLabel(s.el, x, y + Rg * S * ay * .98 + 6, clamp(2.1 - g1 * 3, 0, 1), hot === s);
    for (const p of s.planets) {
      const [wx, wy] = bodyPos(p), sx = X(wx), sy = Y(wy), r = planetR(p) * S * (1 + (p.kick || 0) * .1 * Math.sin(now / 45) + beat * (p.i % 2 ? .05 : .1));
      if (p.kick) { p.kick *= Math.exp(-dt * 3); p.twist = (p.twist || 0) + dt * p.kick * 9; if (p.kick < .01) p.kick = 0; }
      if (v > .02) {
        const d = Math.hypot(s.x - wx, s.y - wy) || 1;
        const light = [mix((s.x - wx) / d * .8, -.55, g2), mix(-(s.y - wy) / d * .8, .5, g2), .72];
        draw({ x: sx, y: sy, r: r * (hot === p ? 1.08 : 1), key: p.key, glow: s.color, style: p.style, colors: p.colors, seed: p.seed, spin: time * .14 + p.seed + (p.twist || 0), tilt: p.tilt, rings: p.rings, light, alpha: v });
      }
      const near = sys === s ? clamp(1 - Math.abs(Math.log(S / sysS)) * 1.9, 0, 1) : 0;
      setLabel(p.el, sx, sy + r * (p.rings ? 1.35 : 1.12) + 6, near, hot === p);
    }
  }

  const view = { cx, cy, S, W, H };
  toScreen = [X, Y, S, time]; lastView = view;
  fun.frame(now, dt, view, calm.matches || !hd ? null : level < 2 && !rocket.scene, calm.matches);
  if ($('party').getAttribute('aria-pressed') !== String(fun.party)) $('party').setAttribute('aria-pressed', fun.party);
  rocket.update(now, dt, () => berth(level, sys, planet, time, X, Y, S), view, calm.matches);
  rocket.drawFx(view, dt, Math.min(dpr, 2), now); stage.classList.toggle('scene', rocket.scene);
  if (!hd) return rocket.drawPlain(Math.min(dpr, 2));
  const glow = sys ? sys.color : [.7, .8, 1];
  const actor = (kind, k, ext, more) => renderer.special(kind, { x: k.x * bodyScale, y: k.y * bodyScale, r: (k.size ?? k.r) * bodyScale }, ext, { uTime: time, uHead: k.head, uPitch: k.pitch, uRoll: k.roll, uAlpha: k.alpha ?? 1, uLight: [-.5, .55, .7], uGlow: glow, ...more });
  const flame = k => k.thrust * (.9 + .1 * Math.sin(time * 47));
  for (const k of fun.extras) {
    if (k.kind === 'rock') draw({ x: k.x, y: k.y, r: k.r, key: k.food.key, style: k.food.style, colors: k.food.colors, seed: k.food.seed, spin: k.spin, tilt: k.tilt, light: [-.5, .55, .7], glow, alpha: k.alpha });
    else if (k.kind === 'tunnel') renderer.special('tunnel', { x: k.x * bodyScale, y: k.y * bodyScale, r: k.r * bodyScale }, 1, { uTime: k.speed, uAlpha: k.alpha });
    else if (k.kind === 'cow') actor('cow', k, 1.05);
    else actor('ship', k, 2.3, { uThrust: flame(k), uPolice: 1 });
  }
  if (rocket.ship.alpha > 0) actor('ship', rocket.ship, 2.3, { uThrust: flame(rocket.ship), uPolice: 0 });
  if (rocket.ufo.alpha > 0) actor('ufo', rocket.ufo, 1.5, { uThrust: flame(rocket.ufo) });
}
let toScreen = null, lastView = null;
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
// Trip between neighbors: pull back until both are in view, glide across, dive in.
function hopPath([x0, y0, w0], [x1, y1, w1]) {
  const far = Math.hypot(x1 - x0, y1 - y0) / Math.max(w0, w1), lift = Math.log(level === 1 ? clamp(far * 1.45, 1.7, 2.6) : clamp(far * 1.5, 2.4, 4.6));
  return t => {
    const e = t * t * t * (t * (t * 6 - 15) + 10), side = Math.sin(Math.PI * e) * .1;   // slight curve, so it feels flown
    return [mix(x0, x1, e) - (y1 - y0) * side, mix(y0, y1, e) + (x1 - x0) * side, Math.exp(mix(Math.log(w0), Math.log(w1), e) + Math.sin(Math.PI * t) ** 1.5 * lift)];
  };
}
function flyCam(target, out, ms, hop) {
  const to = [target.ox, target.oy, W / target.s];
  if (hop && !calm.matches) { flight = { path: hopPath([cam.ox, cam.oy, W / cam.s], to), to, hop, ease: t => t, t0: performance.now(), ms: level === 1 ? 2000 : 1800 }; return; }
  const path = zoomPath([cam.ox, cam.oy, W / cam.s], to);
  flight = { path, to, out, t0: performance.now(), ms: calm.matches ? 1 : ms || clamp(path.length_ * 1000, 380, 1500) };
}
function go(lv, s, p, opt = {}) {
  const [x0, y0] = level === 0 || sys ? anchor() : [0, 0];
  const moved = lv !== level || s !== sys || p !== planet, was = [level, sys, planet], kind = lv > level ? 'in' : lv < level ? 'out' : 'hop';
  spinning++;
  level = lv; sys = lv > 0 ? s : null; planet = lv > 1 ? p : null; hot = null;
  if (planet) renderer?.sharpen(planet, side || W * dpr > 1000 ? 768 : 512);
  const [x1, y1] = anchor();
  cam.ox += x0 - x1; cam.oy += y0 - y1;
  if (opt.jump) { flight = null; Object.assign(cam, home()); }
  else {
    const far = Math.abs(lv - was[0]) > 1 || (lv === 2 && was[0] === 2 && !opt.hop);   // across the whole galaxy
    flyCam(home(), opt.out, opt.ms || (moved && !opt.hop ? (far ? 3000 : opt.out ? 1250 : 1750) : 0), opt.hop);
    if (moved) {
      const extra = lv === 2 ? 1000 : 450, fate = !calm.matches && toScreen && rocket.fate(renderer && !renderer.failed());
      flight.late = flight.ms * .1;
      if (fate) { const rest = Math.max(1200, flight.ms * .65); Object.assign(flight, { hold: fate.hold, ms: fate.hold + rest, late: rest * .1 }); }
      rocket.start(toScreen && (() => berth(...was, toScreen[3], ...toScreen.slice(0, 3))), flight.ms + extra, kind, fate, fate && flight.ms - flight.hold + extra);
    }
  }
  if (opt.jump) rocket.skip();
  if (moved || opt.jump) showUI(opt);
}
const goHome = () => go(level, sys, planet, { out: true });
function up(opt) { if (level === 2) go(1, sys, null, opt); else if (level === 1) go(0, null, null, opt); }
function sibling(step, opt) {
  const list = level === 2 ? sys.planets : systems, i = (level === 2 ? planet : sys).i;
  if (!level) return;
  if (list.length < 2) return goHome();
  const next = list[(i + step + list.length) % list.length];
  opt = { ...opt, hop: true };
  level === 2 ? go(2, sys, next, opt) : go(1, next, null, opt);
}

// Picks a restaurant: the galaxy flickers between categories, then the rocket goes for it.
function surprise() {
  const all = systems.flatMap(s => s.planets).filter(p => p !== planet); if (!all.length) return;
  const pick = all[Math.floor(Math.random() * all.length)], ticket = ++spinning;
  const leave = () => { hot = null; go(2, pick.sys, pick, { hop: level === 2 && pick.sys === sys }); };
  if (level || calm.matches || systems.length < 2) return leave();
  flight = null; Object.assign(cam, home());
  let i = pick.sys.i - 10 + systems.length * 10, n = 0;
  (function tick() {
    if (ticket !== spinning) { hot = null; return; }           // the visitor went somewhere else
    hot = systems[i % systems.length]; hot.kick = 1; rocket.tone(420 + n * 45, .1, .09, 'triangle');
    n++ < 10 ? (i++, setTimeout(tick, 70 + n * n * 2.6)) : setTimeout(() => ticket === spinning && leave(), 420);
  })();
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
  <defs>
    <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050f14"/><stop offset=".55" stop-color="${sun}" stop-opacity=".45"/><stop offset=".85" stop-color="${sun}"/></linearGradient>
    <radialGradient id="g2"><stop offset="0" stop-color="${sun}" stop-opacity=".75"/><stop offset="1" stop-color="${sun}" stop-opacity="0"/></radialGradient>
    <radialGradient id="g3" cx=".32" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#02080b" stop-opacity=".9"/></radialGradient>
    <linearGradient id="g4" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".3" stop-color="#02080b" stop-opacity="0"/><stop offset="1" stop-color="#02080b" stop-opacity=".62"/></linearGradient>
    <linearGradient id="g5" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#b9b3ab"/></linearGradient>
    <linearGradient id="g6" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d2"/><stop offset="1" stop-color="#ffb84d"/></linearGradient>
    <filter id="f1" x="-50%" y="-80%" width="200%" height="260%"><feGaussianBlur stdDeviation="7"/></filter><filter id="f2" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="2.4"/></filter>
  </defs>
  <rect width="400" height="200" fill="#050f14"/><rect width="400" height="200" fill="url(#g1)"/><g fill="#fff">${dots}</g>
  <circle cx="338" cy="58" r="25" fill="${d}"/><circle cx="338" cy="58" r="25" fill="url(#g3)"/>
  <path d="M0 146Q60 120 118 138T236 126T330 138T400 128V200H0z" fill="${b}" opacity=".55"/><path d="M0 146Q60 120 118 138T236 126T330 138T400 128V200H0z" fill="#050f14" opacity=".35"/>
  <path d="M0 158Q70 128 150 150T300 144T400 154V200H0z" fill="${b}"/><path d="M0 158Q70 128 150 150T300 144T400 154V200H0z" fill="url(#g4)"/>
  <path d="M0 176Q200 150 400 176V200H0z" fill="${a}"/><path d="M0 176Q200 150 400 176V200H0z" fill="url(#g4)"/>
  <ellipse cx="200" cy="172" rx="150" ry="20" fill="url(#g2)"/><ellipse cx="185" cy="174" rx="70" ry="9" fill="#ffd98a" opacity=".5" filter="url(#f2)"/>
  <path d="M132 167h136l26 8H112z" fill="#02080b" opacity=".45" filter="url(#f2)"/>
  <rect x="136" y="96" width="128" height="72" rx="5" fill="url(#g5)"/><rect x="136" y="162" width="128" height="6" rx="2" fill="#02080b" opacity=".3"/>
  <rect x="146" y="124" width="66" height="31" rx="3" fill="#ffc65c" filter="url(#f1)" opacity=".8"/><rect x="146" y="126" width="66" height="28" rx="3" fill="url(#g6)" stroke="#2b3338" stroke-width="1.6"/><path d="M179 126v28" stroke="#2b3338" stroke-width="1.6"/><path d="M150 152l12-24h7l-12 24zM184 152l12-24h4l-12 24z" fill="#fff" opacity=".45"/>
  <rect x="224" y="126" width="28" height="42" rx="3" fill="${sun}"/><rect x="224" y="126" width="28" height="42" rx="3" fill="url(#g4)"/><rect x="229" y="131" width="18" height="16" rx="2" fill="url(#g6)"/><circle cx="247" cy="152" r="1.7" fill="#fff"/>
  <path d="M130 131h140v5H130z" fill="#02080b" opacity=".28" filter="url(#f2)"/>${awning}<path d="M130 118h140v13H130z" fill="url(#g4)" opacity=".7"/>
  <path d="M170 96V80M230 96V80" stroke="#1b262b" stroke-width="4"/>
  <rect x="${200 - w / 2}" y="44" width="${w}" height="40" rx="12" fill="${sun}" filter="url(#f1)" opacity=".85"/>
  <rect x="${200 - w / 2}" y="44" width="${w}" height="40" rx="12" fill="#081419" stroke="${sun}" stroke-width="2.4"/><rect x="${200 - w / 2 + 3}" y="47" width="${w - 6}" height="34" rx="9.5" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width=".7"/>
  <g text-anchor="middle" font-family="Titan One, Arial Rounded MT Bold, sans-serif" font-size="${fs}"><text x="200" y="${64 + fs * .35}" fill="${sun}" filter="url(#f2)">${esc(n)}</text><text x="200" y="${64 + fs * .35}" fill="#fffaf0">${esc(n)}</text></g></svg>`;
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
  if (opt.hop && level === 1 && !calm.matches) $('heading').animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 0, offset: .55 }, { opacity: 1, transform: 'none' }], { duration: 1500, easing: 'ease-out' });
  h1.textContent = level ? sys.name : data.title || 'Our food galaxy';
  p.textContent = (level ? sys.description : data.subtitle) || '';
  $('heading').classList.toggle('off', level === 2);
  $('back').hidden = !level; $('back').lastElementChild.textContent = level === 2 ? sys.name : 'Galaxy';
  $('hint').textContent = touch ? 'Tap or pinch a system to zoom in' : 'Click or scroll on a system to zoom in';
  $('hint').hidden = level > 0;
  for (const n of [0, 1, 2]) stage.classList.toggle('l' + n, n === level);
  const list = level === 2 ? sys.planets : systems, me = level === 2 ? planet : sys;
  $('siblings').hidden = !level || list.length < 2;
  $('prev').hidden = list.length === 2;  // with two, both ways lead to the same place
  if (level) {
    $('prev').lastElementChild.textContent = list[(me.i - 1 + list.length) % list.length].name;
    $('next').firstElementChild.textContent = list[(me.i + 1) % list.length].name;
  }
  clearTimeout(sheetTimer);
  const arrive = () => { fillSheet(planet); sheet.classList.add('on'); sheet.inert = false; if (!opt.keepFocus) $('name').focus({ preventScroll: true }); };
  const glide = !opt.jump && !calm.matches;
  if (level !== 2 || glide) { sheet.classList.remove('on'); sheet.inert = true; }
  if (level === 2) { if (glide) sheetTimer = setTimeout(arrive, flight.ms - flight.late); else arrive(); }
  const key = level === 2 ? planet.key : level ? sys.key : '';
  if (location.hash.slice(1) !== key) location.hash = key;  // so the phone's Back button zooms out
}
function readHash(jump) {
  const key = location.hash.slice(1);
  if (key === (level === 2 ? planet.key : level ? sys.key : '') && !jump) return;
  const p = systems.flatMap(s => s.planets).find(q => q.key === key), s = p ? p.sys : systems.find(q => q.key === key);
  const lv = p ? 2 : s ? 1 : 0;
  go(lv, s || null, p || null, { jump, hop: !jump && lv > 0 && lv === level && (lv === 1 || p.sys === sys) });
}

// ---------- gestures ----------
function screenPos(x, y) { const [bx, by] = anchor(); return [(x - bx - cam.ox) * cam.s + W / 2, (y - by - cam.oy) * cam.s + H / 2]; }
function nearest(px, py) { // closest thing one level in, with its distance in body-sizes
  let best = null, dist = 1e9;
  for (const b of level === 0 ? systems : level === 1 ? sys.planets : []) {
    const [x, y] = level ? screenPos(...bodyPos(b)) : screenPos(b.x, b.y);
    const r = level ? Math.max(planetR(b) * cam.s + 10, 32) : Math.max(Rg * cam.s * 1.12, 40);
    const d = level ? Math.min(Math.hypot(px - x, py - y) / r, Math.hypot((px - x) / 56, (py - y - r - 6) / 18)) : Math.hypot((px - x) / ax, (py - y) / ay) / r;
    const n = b.el._show && b.el.getBoundingClientRect();   // the name counts too
    if (n && px > n.left - 8 && px < n.right + 8 && py > n.top - 6 && py < n.bottom + 8) return { best: b, hit: b };
    if (d < dist) { dist = d; best = b; }
  }
  return { best, hit: dist <= 1 ? best : null };
}
const overHole = (px, py) => { const [x, y] = screenPos(0, 0); return level === 0 && holeOpen() && Math.hypot(px - x, py - y) < Math.max(34, holeR() * cam.s * 2.4); };
// Tapping something that is not a destination: the cow moos, suns flare, the planet you are at spins.
function poke(px, py) {
  if (!lastView) return false;
  const { fun } = rocket, rgb = c => c.map(v => Math.round(v * 255)).join();
  if (fun.overCow(px, py)) { fun.pokeCow(lastView); return true; }
  if (calm.matches || rocket.scene || !level) return false;
  const [x, y] = level === 1 ? screenPos(sys.x, sys.y) : screenPos(...bodyPos(planet)), r = (level === 1 ? sunR() * 1.25 : planetR(planet)) * cam.s;
  if (Math.hypot(px - x, py - y) > r) return false;
  if (level === 1) { sys.kick = 1; fun.burst(lastView, x, y, rgb(sys.color), 44, 9, 260); [0, 4, 7, 12].forEach((n, i) => rocket.tone(220 * 2 ** ((n + [0, 2, 4, 7, 9][sys.i % 5]) / 12), .13, .9, 'triangle', 1, i * .05)); }
  else { planet.kick = 1; for (const c of planet.colors.slice(0, 3)) fun.burst(lastView, px, py, rgb(c), 9, 6, 150); rocket.tone(190, .35, .3, 'sine', 2.4); rocket.tone(420, .12, .18, 'triangle', .5, .1); }
  return true;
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
  if (!p) { if (e.pointerType === 'mouse' && systems.length) { hot = e.target.closest('#sheet, button') ? null : nearest(e.clientX, e.clientY).hit; stage.style.cursor = hot || (!e.target.closest('#sheet, button') && (overHole(e.clientX, e.clientY) || rocket.fun.overCow(e.clientX, e.clientY))) ? 'pointer' : ''; } return; }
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
  if (e.type === 'pointerup' && q.far < 8) { if (rocket.fun.overCow(q.x, q.y)) { poke(q.x, q.y); return settle(q.x, q.y, 1); } const { hit } = nearest(q.x, q.y); if (!hit) poke(q.x, q.y); return hit ? enter(hit) : overHole(q.x, q.y) ? surprise() : settle(q.x, q.y, 1); }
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
$('spin').onclick = surprise;
$('party').onclick = () => { if (!rocket.scene) rocket.fun.toggleParty(); };
$('sound').setAttribute('aria-pressed', rocket.soundOn);
$('sound').onclick = e => { const on = rocket.sound(); e.currentTarget.setAttribute('aria-pressed', on); };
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
  renderer?.prepare(systems.flatMap(s => s.planets)); rocket.fun.menu = systems.flatMap(s => s.planets);
  resize();
  if (location.hash.length > 1) readHash(true);
  else { showUI(); cam.s = .22; Object.assign(rocket.ship, { x: W / 2, y: H * 1.15, size: 60 }); flyCam(home(), true, 2200); if (!calm.matches) rocket.start(null, 2800, 'in'); }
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
