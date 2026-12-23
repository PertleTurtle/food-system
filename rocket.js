// The rocket: where it is, how it flies, its smoke and its sound.
// On any flight aliens may take it (ABDUCTION_CHANCE); from then on their ship does the flying.
const ABDUCTION_CHANCE = .5;
// app.js calls start() when a trip begins and update() every frame.
function createRocket(fx) {
  const g = fx.getContext('2d'), TAU = Math.PI * 2;
  const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const turn = (a, b, t) => a + ((((b - a) % TAU) + TAU * 1.5) % TAU - Math.PI) * t;   // shortest way round
  const ship = { x: 0, y: 0, size: 16, head: 0, pitch: 0, roll: 0, thrust: 0, alpha: 0 };
  const ufo = { x: 0, y: 0, size: 60, head: 0, pitch: .3, roll: 0, thrust: .4, alpha: 0 };
  let trip = null, puffs = [], shake = 0, spare = 0;
  // The abduction, in ms. It matches four bars of the music: two of build-up, two in the beam.
  const HOLD = 6400, LEAD = 3200, GULP = 5600;
  let scene = null, taken = false, flash = 0, beam = null;

  // ---------- smoke, sparks and dust ----------
  const sprites = {};
  function sprite(rgb) {
    if (sprites[rgb]) return sprites[rgb];
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const q = c.getContext('2d'), r = q.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, `rgba(${rgb},1)`); r.addColorStop(.4, `rgba(${rgb},.45)`); r.addColorStop(1, `rgba(${rgb},0)`);
    q.fillStyle = r; q.fillRect(0, 0, 64, 64);
    return sprites[rgb] = c;
  }
  // Positions are kept in world units, so trails stay behind as the camera moves on.
  function puff(view, sx, sy, vx, vy, r, life, rgb, glow, grow = 2.5) {
    if (puffs.length > 260) puffs.shift();
    puffs.push({ x: view.cx + (sx - view.W / 2) / view.S, y: view.cy + (sy - view.H / 2) / view.S, vx: vx / view.S, vy: vy / view.S, r: r / view.S, age: 0, life, rgb, glow, grow });
  }
  function drawPuffs(view, dt, dpr) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, view.W, view.H);
    puffs = puffs.filter(p => (p.age += dt) < p.life);
    for (const p of puffs) {
      const drag = Math.exp(-dt * 1.6), k = p.age / p.life; p.vx *= drag; p.vy *= drag; p.x += p.vx * dt; p.y += p.vy * dt;
      const x = (p.x - view.cx) * view.S + view.W / 2, y = (p.y - view.cy) * view.S + view.H / 2, r = Math.min(80, p.r * view.S * (1 + p.grow * k));
      if (r < .3 || x < -r || y < -r || x > view.W + r || y > view.H + r) continue;
      g.globalCompositeOperation = p.glow ? 'lighter' : 'source-over'; g.globalAlpha = (1 - k) ** 1.5 * (p.glow ? .9 : .4);
      g.drawImage(sprite(p.rgb), x - r, y - r, r * 2, r * 2);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  // ---------- sound (everything is synthesized; browsers allow it only after the first tap) ----------
  const KEY = 'food-galaxy-sound';
  let audio = null, on = true, score = null;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch { /* storage blocked: sound stays on */ }
  function unlock() {
    if (!on || document.hidden) return;
    if (!audio) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = new AC(), len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), hiss = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0), w = hiss.getChannelData(0);
      let b = 0; for (let i = 0; i < len; i++) { w[i] = Math.random() * 2 - 1; b = b * .97 + w[i] * .03; d[i] = b * 6; }
      const noise = c.createBufferSource(); noise.buffer = buf; noise.loop = true;
      const low = c.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 200;
      const engine = c.createGain(), master = c.createGain(); engine.gain.value = 0; master.gain.value = .5;
      noise.connect(low).connect(engine).connect(master).connect(c.destination); noise.start();
      const hum = c.createGain(), pitch = c.createGain(), wob = c.createOscillator(); hum.gain.value = 0; pitch.gain.value = 26; wob.frequency.value = 7; wob.connect(pitch); wob.start();
      const hums = [220, 331].map(f => { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f; pitch.connect(o.frequency); o.connect(hum); o.start(); return o; });
      hum.connect(master);
      audio = { c, low, engine, master, hiss, hum, hums };
    }
    if (audio.c.state !== 'running') audio.c.resume();
  }
  for (const e of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, unlock, true);
  document.addEventListener('visibilitychange', () => { if (!audio) return; if (document.hidden) { hush(0); audio.c.suspend(); } else if (on) audio.c.resume(); });
  function sound() {
    on = !on;
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* not remembered */ }
    if (on) { unlock(); tone(660, .12, .12); } else { hush(0); audio?.c.suspend(); }
    return on;
  }
  function hush(fade = .15) { // cut the music
    if (!score) return;
    const { bus } = score, t = audio.c.currentTime; score = null;
    bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(bus.gain.value, t); bus.gain.linearRampToValueAtTime(0, t + fade);
    if (fade) setTimeout(() => bus.disconnect(), fade * 1000 + 50); else bus.disconnect();
  }
  // Plays a piece of music; compose() gets the instruments. Times are in seconds from now.
  function tune(compose) {
    hush(0); if (!on || !audio) return;
    const { c, master, hiss } = audio, T = c.currentTime + .02;
    const bus = c.createGain(), squash = c.createDynamicsCompressor(); bus.gain.value = 1.03; squash.threshold.value = -16; squash.ratio.value = 5;
    bus.connect(squash).connect(master); score = { bus };
    const filter = (type, points, q = 1) => { const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; line(f.frequency, points); return f; };
    const line = (param, points) => points.forEach(([t, v], i) => i ? param.exponentialRampToValueAtTime(Math.max(v, .0001), T + t) : param.setValueAtTime(Math.max(v, .0001), T + t));
    const gain = points => { const v = c.createGain(); line(v.gain, points); return v; };
    const play = (type, t, stop, pitch, out, detune = 0) => { const o = c.createOscillator(); o.type = type; o.detune.value = detune; line(o.frequency, pitch); o.connect(out); o.start(T + t); o.stop(T + stop); return o; };
    const rush = (t, stop, out) => { const n = c.createBufferSource(); n.buffer = hiss; n.loop = true; n.connect(out); n.start(T + t, Math.random()); n.stop(T + stop); };

    const kick = (t, vol) => { const v = gain([[t, vol], [t + .32, .001]]); v.connect(bus); play('sine', t, t + .33, [[t, 125], [t + .12, 45], [t + .32, 36]], v); };
    const snare = (t, vol) => { const v = gain([[t, vol], [t + .14, .001]]); const hp = filter('highpass', [[t, 1300]]); hp.connect(v).connect(bus); rush(t, t + .15, hp); };
    compose({ c, T, bus, filter, gain, play, rush, kick, snare });
    // a tap on a page that was still silent may start the clock late; then stay quiet instead of out of step
    const mine = score, wall = performance.now(); setTimeout(() => { if (score === mine && c.currentTime - T < (performance.now() - wall) / 1000 - .5) hush(0); }, 1200);
  }
  // The abduction. Four bars at 150 beats a minute, so a sixteenth note is .1 s. Build-up, then the beam hits at 3.2 s.
  function doom({ c, T, bus, filter, gain, play, rush, kick, snare }) {
    const hit = LEAD / 1000, end = GULP / 1000;
    // low drone that opens up, with a clashing half step on top
    const drone = gain([[0, .02], [hit, .2], [end, .2], [end + .15, .0001]]); drone.connect(bus);
    const droneIn = c.createGain(), open = filter('lowpass', [[0, 130], [hit, 1500], [end, 2400]], 4); droneIn.connect(open).connect(drone);
    for (const [f, d] of [[36.71, -9], [73.42, 8], [77.78, 0]]) play('sawtooth', 0, end + .2, [[0, f]], droneIn, d);

    // racing strings
    const strings = c.createGain(), bite = filter('lowpass', [[0, 500], [hit, 3600], [end, 5200]], 3); strings.connect(bite).connect(bus);
    const riff = [0, 0, 1, 0, 3, 0, 1, 0, 0, 0, 1, 0, 6, 0, 3, 1], shift = [0, 1, 3, 4];
    for (let i = 0; i < 56; i++) {
      const t = i * .1, f = 146.83 * 2 ** ((riff[i % 16] + shift[i >> 4]) / 12), vol = (.035 + .1 * Math.min(1, i / 32)) * (i % 4 ? .7 : 1);
      const v = gain([[t, vol], [t + .09, .001]]); v.connect(strings);
      play('sawtooth', t, t + .1, [[t, f]], v); if (i >= 32) play('sawtooth', t, t + .1, [[t, f * 2]], v, 7);
    }
    // drums: a heartbeat that turns into a charge
    for (const [i, v] of [[0, .6], [2, .35], [8, .65], [10, .4], [16, .7], [18, .45], [20, .7], [22, .5], [24, .7], [26, .6], [28, .75], [29, .6], [30, .8], [31, .8]]) kick(i * .1, v);
    for (let i = 32; i < 56; i++) { if ([0, 3, 6, 8, 11, 14].includes(i % 16)) kick(i * .1, .85); if (i % 8 === 4) snare(i * .1, .4); }
    for (let i = 24; i < 31; i++) snare(i * .1, .04 + (i - 24) * .04);
    // rising wind and siren
    const wind = gain([[0, .002], [hit - .1, .32], [hit - .02, .0001]]), band = filter('bandpass', [[0, 250], [hit, 6500]], 1.6); band.connect(wind).connect(bus); rush(0, hit, band);
    const siren = gain([[1.6, .001], [hit - .08, .11], [hit, .0001]]); siren.connect(bus);
    for (const d of [0, 95]) play('sawtooth', 1.6, hit, [[1.6, 196], [hit, 880]], siren, d);
    // the giant horn
    const horn = (t, root, len) => {
      const v = gain([[t, .001], [t + .03, .4], [t + len * .5, .22], [t + len, .001]]), f = filter('lowpass', [[t, 2600], [t + len, 170]], 2); f.connect(v).connect(bus);
      for (const [m, d] of [[1, -14], [1, 13], [1.498, 5], [2, -8], [2.119, 6]]) play('sawtooth', t, t + len, [[t, root * m]], f, d);
      kick(t, 1.1);
    };
    horn(hit, 36.71, 1.5); horn(hit + 1.6, 43.65, .85);
    // eerie voice of the beam, climbing as the rocket does
    const voice = gain([[hit, .001], [hit + .5, .12], [end - .1, .17], [end, .0001]]); voice.connect(bus);
    const wail = play('sine', hit, end, [[hit, 294], [hit + .8, 466], [end, 1760]], voice), vib = c.createOscillator(), deep = c.createGain(); vib.frequency.value = 7.5; deep.gain.value = 24; vib.connect(deep).connect(wail.frequency); vib.start(T + hit); vib.stop(T + end);
    // swallowed: one last blow, ringing out
    const boom = gain([[end, 1.2], [end + 1.5, .001]]); boom.connect(bus); play('sine', end, end + 1.5, [[end, 95], [end + .5, 30]], boom);
    const crash = gain([[end, .4], [end + 1.3, .001]]), air = filter('highpass', [[end, 2500]]); air.connect(crash).connect(bus); rush(end, end + 1.3, air);
    const ring = gain([[end, .09], [end + 1.8, .001]]); ring.connect(bus); for (const f of [587.3, 622.3, 830.6, 1174.7]) play('triangle', end, end + 1.8, [[end, f]], ring);
  }
  function tone(freq, vol, len, type = 'sine', slide = 1, wait = 0) {
    if (!on || !audio) return;
    const { c, master } = audio, t = c.currentTime + wait, o = c.createOscillator(), v = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * slide, t + len);
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(v).connect(master); o.start(t); o.stop(t + len);
  }

  function moo() {
    if (!on || !audio) return;
    const { c, master } = audio, t = c.currentTime, o = c.createOscillator(), v = c.createGain(); o.type = 'sawtooth';
    [[0, 118], [.18, 165], [.6, 158], [1.15, 104]].forEach(([d, f], i) => i ? o.frequency.linearRampToValueAtTime(f, t + d) : o.frequency.setValueAtTime(f, t));
    v.gain.setValueAtTime(.0001, t); v.gain.linearRampToValueAtTime(.9, t + .16); v.gain.setValueAtTime(.9, t + .75); v.gain.linearRampToValueAtTime(.0001, t + 1.2);
    for (const [a, b, q] of [[260, 560, 5], [700, 980, 8]]) { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(a, t); f.frequency.linearRampToValueAtTime(b, t + .35); f.frequency.linearRampToValueAtTime(a, t + 1.1); o.connect(f).connect(v); }
    v.connect(master); o.start(t); o.stop(t + 1.25);
  }

  const fun = createFun({ g, puff, tone, tune, hush, moo, mix, clamp, ease, bump: v => { shake = Math.max(shake, v); } });

  function touchdown(view, B) {
    shake = 1;
    const fx_ = B.x - B.nx * B.size * .74, fy = B.y - B.ny * B.size * .74;   // under the fins
    for (let i = 0; i < 34; i++) {
      const side = i % 2 ? 1 : -1, v = (25 + Math.random() * 95) * side;
      puff(view, fx_, fy, -B.ny * v + B.nx * Math.random() * 22, B.nx * v + B.ny * Math.random() * 22, B.size * (.12 + Math.random() * .2), .7 + Math.random() * .9, i % 3 ? B.dust : '255,244,226', false, 3);
    }
    tone(95, .7, .35, 'sine', .4); [523, 659, 784, 1047].forEach((f, i) => tone(f, .1, .5, 'triangle', 1, .12 + i * .09));
  }

  // ---------- the alien ship ----------
  // It hovers where the rocket would park: a little bigger, upright, bobbing.
  function dock(B, now) {
    if (!taken) return B;
    const bob = B.size * .09 * Math.sin(now / 430), size = B.size * (B.land ? 1.35 : 1.5);
    return { ...B, x: B.x + B.nx * bob, y: B.y + B.ny * bob, size, head: B.land ? B.head : Math.sin(now / 700) * .12, pitch: .36 };
  }
  function endScene() { // the rocket is aboard; the aliens carry on with the trip
    const s = scene; scene = null;
    if (s.show) { trip = { from: frozen(taken ? ufo : ship), kind: s.kind, t0: s.t0 + s.hold, ms: s.exit, raw: true }; return; }
    taken = true; ufo.alpha = 1; beam = null;
    trip = { from: frozen(ufo), kind: s.kind, t0: s.t0 + HOLD, ms: s.exit, raw: true };
  }
  const frozen = k => { const f = { ...k, nx: 0, ny: -1, land: false }; return () => f; };

  // Any other encounter: fun.js says where the ship should be, this flies it there.
  function encounter(now, dt, view) {
    const { W, H } = view, el = now - scene.t0, me = taken ? ufo : ship, A = scene.raw ? scene.from() : dock(scene.from(), now), k = 1 - Math.exp(-dt * 9);
    const to = fun.shows[scene.show].run(scene, el, view, me, dt), big = taken ? clamp(Math.min(W, H) * .19, 58, 125) : clamp(Math.min(W, H) * .15, 46, 100), leave = ease(A.land ? .08 : 0, 1, el / 1000);
    const lift = A.land ? ease(0, .5, el / 1000) * A.size * 1.4 : 0, x = mix(A.x + A.nx * lift, to.x, leave), y = mix(A.y + A.ny * lift, to.y, leave), vx = (x - me.x) / Math.max(dt, .004);
    const want = to.head ?? (to.aim && !taken ? clamp(Math.atan2(me.x - to.aim.x, me.y - to.aim.y), -.9, .9) : -clamp(vx / (taken ? 1000 : 600), -.5, .5));
    me.head = turn(turn(A.head, me.head, leave), want, el < 60 ? 0 : k); me.x = x; me.y = y; me.alpha = 1; me.thrust = 1;
    me.size = Math.exp(mix(Math.log(A.size), Math.log(big * (to.size ?? 1)), leave)); me.pitch = mix(me.pitch, to.pitch, k); me.roll = taken ? me.roll + dt * 4 : A.roll + el / 900 + (to.spin || 0);
  }

  function abduct(now, dt, view) {
    const { W, H } = view, el = now - scene.t0, A = scene.from(), big = clamp(Math.min(W, H) * .15, 46, 100), wide = clamp(Math.min(W, H) * .29, 88, 190);
    const leave = ease(A.land ? .1 : 0, 1, el / 1100), fear = ease(700, LEAD, el), q = clamp((el - LEAD) / (GULP - LEAD), 0, 1), rise = ease(.22, 1, q) ** 1.5;
    // the saucer drops in from above, late in the build-up
    const fall = 1 - (1 - clamp((el - 1700) / (LEAD - 1700), 0, 1)) ** 3, gulp = clamp((el - GULP) / 350, 0, 1);
    ufo.size = wide * mix(1.25, 1, fall) * (1 + Math.sin(Math.PI * gulp) * .14); ufo.alpha = 1; ufo.roll += dt * (1.2 + q * 5);
    ufo.x = W / 2 + Math.sin(now / 800) * W * .035; ufo.y = mix(-wide * 1.7, H * .29, fall) + Math.sin(now / 380) * 5;
    ufo.head = Math.sin(now / 640) * .1; ufo.pitch = mix(.1, -.3, fall) + gulp * .6; ufo.thrust = .4 + .6 * (el > LEAD ? 1 - gulp * .6 : 0);
    // the rocket cruises, starts to swerve, then loses the fight
    const lift = A.land ? ease(0, .5, el / 1100) * A.size * 1.4 : 0, dodge = Math.sin(now / 210) * W * .055 * fear * (1 - q);
    const Cx = W / 2 + Math.sin(now / 420) * W * .018 + dodge, Cy = H * .7 + Math.cos(now / 510) * H * .012, swirl = Math.sin(rise * Math.PI) * big * .7;
    const x = mix(mix(A.x + A.nx * lift, Cx, leave), ufo.x + Math.sin(q * 17) * swirl, ease(0, .5, q)), y = mix(mix(A.y + A.ny * lift, Cy, leave), ufo.y, rise);
    const aim = clamp(-(x - ship.x) / Math.max(dt, .004) / 420, -.7, .7);
    ship.x = x; ship.y = y; scene.spin += dt * (q > .25 && q < 1 ? 2 + rise * 11 : 0);
    ship.head = turn(turn(A.head, aim, leave), Math.sin(q * 9) * .5 + scene.spin, ease(.1, .3, q)); ship.roll = A.roll + el / 900 + scene.spin; ship.pitch = mix(mix(A.pitch, -.6, leave), Math.sin(scene.spin) * .7, ease(.2, .5, q));
    ship.size = mix(mix(A.size, big, leave), big * .16, rise);
    ship.thrust = q > .5 ? 0 : 1 - (q > .08 ? .55 * (.5 + .5 * Math.sin(now / 70)) : 0) - q * .6; ship.alpha = el > GULP ? 0 : 1;
    shake = Math.max(shake, el < LEAD ? fear * .45 : el < GULP ? .75 : 0);
    beam = el > LEAD && el < HOLD ? { a: ease(0, .06, q) * (1 - gulp), len: Math.max(H * .72 - ufo.y, 60) + big, w: big * 1.15 } : null;
    if (beam && el < GULP) for (let i = 0; i < 2; i++) { const k = Math.random(); puff(view, ufo.x + (Math.random() - .5) * beam.w * 1.6 * k, ufo.y + beam.len * k, 0, -260, 2 + Math.random() * 3, .7, i ? '170,255,150' : '230,255,220', true, .3); }
    if (el > LEAD && !scene.hit) { scene.hit = true; shake = 1.8; }
    if (el > GULP && !scene.gulped) {
      scene.gulped = true; shake = 2.2; flash = 1;
      for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, v = 160 + Math.random() * 260; puff(view, ufo.x, ufo.y, Math.cos(a) * v, Math.sin(a) * v * .55, 7 + Math.random() * 10, .5 + Math.random() * .6, i % 3 ? '140,255,120' : '255,130,225', true, 1.2); }
    }
    scene.dread = fear * (1 - gulp);
  }

  function saucer(now, dt, B, view, still) {
    const { W, H } = view, k = 1 - Math.exp(-dt * 8); ufo.roll += dt * (trip ? 4 : .9); ufo.alpha = 1; beam = null;
    if (!trip) {
      Object.assign(ufo, { x: B.x, y: B.y, size: B.size, head: still ? B.head : turn(ufo.head, B.head, k), pitch: mix(ufo.pitch, B.pitch, k), thrust: mix(ufo.thrust, .35, k) });
      if (B.land) beam = { a: .5, len: B.size * .72, w: B.size * .5 };
      return;
    }
    const t = clamp((now - trip.t0) / trip.ms, 0, 1), A = trip.raw ? trip.from() : dock(trip.from(), now), big = clamp(Math.min(W, H) * .19, 58, 125), leave = ease(0, .4, t), come = ease(.42, .95, t);
    const dart = Math.sin(t * TAU * 2) * Math.sin(Math.PI * t), Cx = W / 2 + clamp(B.x - W / 2, -W * .2, W * .2) + dart * Math.min(W, 700) * .2, Cy = H * .5 + Math.sin(t * TAU * 3) * H * .03;
    const x = mix(mix(A.x, Cx, leave), B.x, come), y = mix(mix(A.y, Cy, leave), B.y, come), lean = -clamp((x - ufo.x) / Math.max(dt, .004) / 1100, -.5, .5);
    ufo.head = turn(ufo.head, mix(lean, B.head, ease(.75, 1, t)), k); ufo.x = x; ufo.y = y; ufo.pitch = mix(ufo.pitch, B.pitch, k); ufo.thrust = .4 + .6 * Math.sin(Math.PI * t);
    ufo.size = Math.exp(mix(mix(Math.log(A.size), Math.log(big), leave), Math.log(B.size), come));
    for (spare += dt * 55; spare > 1; spare--) puff(view, x + (Math.random() - .5) * ufo.size * 1.5, y + ufo.size * .1, 0, 20, ufo.size * (.05 + Math.random() * .07), .8, Math.random() < .6 ? '130,255,110' : '255,120,220', true, .8);
    if (t === 1) {
      trip = null;
      if (B.land) { shake = .6; for (let i = 0; i < 20; i++) { const v = (i % 2 ? 1 : -1) * (25 + Math.random() * 80); puff(view, B.x - B.nx * B.size * .6, B.y - B.ny * B.size * .6, -B.ny * v, B.nx * v, B.size * .14, .9, i % 3 ? B.dust : '150,255,130', false, 3); } }
      [880, 1175, 932, 1397].forEach((f, i) => tone(f, .09, .22, 'sine', 1.06, i * .1));
    }
  }

  // Red dread before, green light during, and the beam itself.
  function drawScene(view, dt, now) {
    const { W, H } = view; flash *= Math.exp(-dt * 6);
    const tint = (rgb, a, inner) => { const r = g.createRadialGradient(W / 2, H * .45, Math.min(W, H) * inner, W / 2, H * .45, Math.hypot(W, H) * .56); r.addColorStop(0, `rgba(${rgb},0)`); r.addColorStop(1, `rgba(${rgb},${a})`); g.fillStyle = r; g.fillRect(0, 0, W, H); };
    if (scene?.dread > .01) { const el = now - scene.t0, beat = Math.exp(-((el % 800) / 260)); tint('2,4,8', scene.dread * .8, .2); tint(el < LEAD ? '190,16,30' : '50,210,80', scene.dread * (.22 + .3 * beat), .35); }
    if (beam && beam.a > .01) {
      const L = beam.len, w0 = ufo.size * .24, w1 = beam.w, y0 = ufo.size * .2;
      g.save(); g.translate(ufo.x, ufo.y); g.rotate(-ufo.head * (taken ? 1 : .3)); g.globalCompositeOperation = 'lighter';
      const cone = (k, a) => { const r = g.createLinearGradient(0, y0, 0, L); r.addColorStop(0, `rgba(190,255,160,${a})`); r.addColorStop(.7, `rgba(90,240,110,${a * .45})`); r.addColorStop(1, 'rgba(60,220,100,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(-w0 * k, y0); g.lineTo(w0 * k, y0); g.lineTo(w1 * k, L); g.lineTo(-w1 * k, L); g.fill(); };
      cone(1, beam.a * .3); cone(.55, beam.a * .24);
      if (!taken) for (let i = 0; i < 6; i++) { const k = 1 - ((now / 900 + i / 6) % 1), rx = mix(w0, w1, k); g.globalAlpha = beam.a * Math.sin(Math.PI * k) * .6; g.strokeStyle = '#c9ffb8'; g.lineWidth = 2; g.beginPath(); g.ellipse(0, mix(y0, L, k), rx, rx * .22, 0, 0, TAU); g.stroke(); }
      g.restore();
    }
    fun.paint(view, now, dt, scene);
    if (flash > .02) { g.fillStyle = `rgba(205,255,190,${flash * .55})`; g.fillRect(0, 0, W, H); }
  }

  return {
    ship, ufo, sound, tone, fun,
    get soundOn() { return on; },
    get scene() { return !!scene; },
    get taken() { return taken; },
    // Rolls the dice for a new trip: null, or what happens and for how long. extras: false without WebGL.
    fate(extras) {
      const lost = taken || (scene && !scene.show && performance.now() - scene.t0 > LEAD);
      if (!lost && Math.random() < ABDUCTION_CHANCE) return { hold: HOLD };
      if (!extras || Math.random() >= ENCOUNTER_CHANCE) return null;
      const show = fun.pick(lost); return show ? { show, hold: fun.shows[show].hold } : null;
    },
    // fate: what fate() rolled for this trip; exit: the ms then left to reach the destination.
    // from: function giving the live pose of the place being left. kind: 'in', 'out' or 'hop'.
    start(from, ms, kind, fate, exit) {
      const now = performance.now();
      if (scene) { if (!scene.show && now - scene.t0 > LEAD) endScene(); else trip = scene; scene = null; hush(); }   // going elsewhere: before the beam the rocket gets away
      const raw = !!trip || !from; from = raw ? frozen(taken ? ufo : ship) : from; trip = null; beam = null;
      if (fate) { scene = { ...fate, from, raw, kind, t0: now, exit, spin: 0, dread: 0, ufo: taken }; fun.stopParty(); fate.show ? fun.shows[fate.show].begin(scene) : tune(doom); if (!taken) ufo.alpha = 0; } else { trip = { from, kind, t0: now, ms, raw }; if (!taken) ufo.alpha = 0; }
    },
    skip() { if (scene) { taken ||= !scene.show && performance.now() - scene.t0 > LEAD; hush(); } scene = trip = beam = null; puffs = []; shake = flash = 0; if (!taken) ufo.alpha = 0; },
    shake: time => shake > .02 ? [Math.sin(time * 71) * shake * 3.5, Math.cos(time * 59) * shake * 3.5] : [0, 0],
    // to(): live pose of the destination. view: { cx, cy, S, W, H }
    update(now, dt, to, view, still) {
      if (still && scene) this.skip();
      if (scene && now - scene.t0 >= scene.hold) endScene();
      const B = dock(to(), now), { W, H } = view; shake *= Math.exp(-dt * 5);
      if (trip && still) trip = null;
      if (scene) scene.show ? encounter(now, dt, view) : abduct(now, dt, view);
      else if (taken) saucer(now, dt, B, view, still);
      else if (!trip) {
        Object.assign(ship, { x: B.x, y: B.y, size: B.size, head: B.head, pitch: B.pitch, roll: B.roll, thrust: mix(ship.thrust, B.land || still ? 0 : .34, 1 - Math.exp(-dt * 6)) });
      } else {
        const t = clamp((now - trip.t0) / trip.ms, 0, 1), A = trip.from(), big = clamp(Math.min(W, H) * .15, 46, 100);
        const leave = ease(A.land ? .1 : 0, .42, t), come = ease(.44, B.land ? .84 : .97, t);
        // cruise spot: low on the screen, leaning toward where we are going
        const Cx = W / 2 + clamp(B.x - W / 2, -W * .2, W * .2) + Math.sin(now / 420) * W * .018, Cy = H * (trip.kind === 'out' ? .56 : .66) + Math.cos(now / 510) * H * .012;
        const lift = A.land ? ease(0, .22, t) * A.size * 1.4 : 0, hover = B.land ? (1 - ease(.8, 1, t)) * B.size * 1.25 : 0;
        const bx = B.x + B.nx * hover, by = B.y + B.ny * hover;
        const x = mix(mix(A.x + A.nx * lift, Cx, leave), bx, come), y = mix(mix(A.y + A.ny * lift, Cy, leave), by, come);
        // point along the motion, or at the destination while cruising
        const mx = (x - ship.x) / Math.max(dt, .004) * .25 + (bx - x), my = (y - ship.y) / Math.max(dt, .004) * .25 + (by - y), far = Math.hypot(mx, my);
        const aim = far > 6 ? Math.atan2(-mx, -my) : ship.head;
        const want = turn(turn(A.head, aim, ease(.06, .34, t)), B.head, B.land ? ease(.6, .82, t) : ease(.72, 1, t));
        const lean = { in: -.95, out: .6, hop: -.42 }[trip.kind];
        ship.x = x; ship.y = y; ship.head = turn(ship.head, want, 1 - Math.exp(-dt * 14));
        ship.size = Math.exp(mix(mix(Math.log(A.size), Math.log(big), leave), Math.log(B.size), come));
        ship.pitch = mix(mix(A.pitch, lean, leave), B.pitch, B.land ? ease(.5, .82, t) : come);
        ship.roll = mix(A.roll, B.roll, t) + Math.sin(Math.PI * t) * 1.1;
        ship.thrust = B.land ? mix(1, .55, ease(.6, .85, t)) * (1 - ease(.965, 1, t)) : mix(1, .34, ease(.8, 1, t));
        if (A.land && t < .16) { // dust under the launch
          for (let i = 0; i < 2; i++) { const v = (Math.random() - .5) * 170; puff(view, A.x - A.nx * A.size * .75, A.y - A.ny * A.size * .75, -A.ny * v, A.nx * v, A.size * .2, .9, A.dust, false, 3); }
        }
        if (t === 1) { trip = null; if (B.land) { Object.assign(ship, { x: B.x, y: B.y, head: B.head, thrust: 0 }); touchdown(view, B); } }
      }
      const groove = trip || scene || still ? 0 : fun.level(now);   // everybody dances
      if (groove) { const me = taken ? ufo : ship, p = Math.sin(now / 1000 * Math.PI * 2); me.head += p * .3 * groove; me.x += B.nx * fun.beat(now) * me.size * .4 + (B.land ? 0 : p * me.size * .3 * groove); me.y += B.ny * fun.beat(now) * me.size * .4; }
      // exhaust trail
      if (!taken && ship.thrust > .1 && !still) {
        const c = Math.cos(ship.pitch), ux = -Math.sin(ship.head) * c, uy = -Math.cos(ship.head) * c;   // nose direction on screen
        const busy = trip || scene; spare += dt * (busy ? 75 : 16);
        for (; spare > 1; spare--) {
          const j = () => (Math.random() - .5) * ship.size * .16, hot = Math.random() < .55, v = ship.size * (busy ? 3.4 : 1.2);
          puff(view, ship.x - ux * ship.size * .95 + j(), ship.y - uy * ship.size * .95 + j(), -ux * v + j() * 6, -uy * v + j() * 6, ship.size * (hot ? .1 : .13), busy ? (hot ? .5 : 1.1) : .7, hot ? (Math.random() < .5 ? '255,170,70' : '255,226,160') : '176,196,205', hot, hot ? .6 : 2.6);
        }
      }
      if (on && audio) { const t = audio.c.currentTime; audio.engine.gain.setTargetAtTime(taken || !(trip || scene) ? 0 : ship.thrust * (scene ? .5 : .9), t, .08); audio.hum.gain.setTargetAtTime(taken && (trip || scene?.show) ? .07 * ufo.thrust : 0, t, .1); audio.hums.forEach((o, i) => o.frequency.setTargetAtTime([220, 331][i] * (1 + ufo.thrust * .7), t, .15)); audio.low.frequency.setTargetAtTime(140 + ship.thrust * 620, t, .1); }
      if (!scene) ship.alpha = taken ? 0 : Math.min(1, ship.alpha + dt * 1.5);
    },
    drawFx(view, dt, dpr, now) { drawPuffs(view, dt, dpr); drawScene(view, dt, now); },
    drawPlain(dpr) { // simple outline when WebGL is missing
      if (ship.alpha > 0 && !taken) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0); g.translate(ship.x, ship.y); g.rotate(-ship.head); g.scale(ship.size, ship.size);
        g.fillStyle = '#ed3a26'; g.beginPath(); g.moveTo(0, -.1); g.lineTo(.5, .8); g.lineTo(-.5, .8); g.fill();
        g.fillStyle = '#f7efe2'; g.beginPath(); g.moveTo(0, -1); g.quadraticCurveTo(.55, 0, .2, .6); g.lineTo(-.2, .6); g.quadraticCurveTo(-.55, 0, 0, -1); g.fill();
      }
      if (ufo.alpha > 0) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0); g.translate(ufo.x, ufo.y); g.rotate(-ufo.head); g.scale(ufo.size, ufo.size);
        g.fillStyle = '#8fe3d0'; g.beginPath(); g.arc(0, -.12, .4, Math.PI, 0); g.fill();
        g.fillStyle = '#aab4c0'; g.beginPath(); g.ellipse(0, 0, 1, .25, 0, 0, TAU); g.fill();
        g.fillStyle = '#7dff5e'; for (let i = -2; i < 3; i++) { g.beginPath(); g.arc(i * .34, .06, .06, 0, TAU); g.fill(); }
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
    },
  };
}
