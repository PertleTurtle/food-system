// Surprises: things that can happen on a flight, the disco party and the space cow.
// rocket.js owns the ships and the sound and calls in here.
// Chance that a flight without an abduction runs into something else (0 is never, 1 is always).
const ENCOUNTER_CHANCE = .5;

function createFun({ g, puff, tone, tune, hush, moo, bump, mix, clamp, ease }) {
  const TAU = Math.PI * 2, rgb = c => c.map(v => Math.round(v * 255)).join();
  let extras = [], menu = [], last = '', party = null, cow = null, cowAt = 0, rings = [], shots = [], calm = false;

  function burst(view, x, y, color, n = 26, size = 6, speed = 200) {
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = speed * (.3 + Math.random()); puff(view, x, y, Math.cos(a) * v, Math.sin(a) * v, size * (.5 + Math.random()), .5 + Math.random() * .7, i % 3 ? color : '255,244,220', true, 1.1); }
  }
  const boom = big => { tone(140, big ? .5 : .3, .3, 'triangle', .25); tone(60, .4, .35, 'sine', .5); };

  // ---------- flight encounters ----------
  // run() gets the ms since the start and returns where the ship should be; it also places its own actors.
  const shows = {
    // Flying through a field of food, blasting what gets in the way.
    meteors: {
      hold: 4400,
      begin(s) {
        s.rocks = Array.from({ length: 15 }, (_, i) => ({ at: 500 + i * 200, hit: i % 2 === 0, side: i % 4 < 2 ? 1 : -1, food: menu[Math.floor(Math.random() * menu.length)], a: Math.random(), b: Math.random(), spin: 2 + Math.random() * 4 }));
        tune(chase);
      },
      run(s, el, view, me) {
        const { W, H } = view, m = Math.min(W, H); let aim = null;
        for (const r of s.rocks) {
          const k = (el - r.at) / 1500; if (k < 0 || k > 1 || r.gone || !r.food) continue;
          const p = k ** 2.2, endX = W / 2 + (r.hit ? (r.a - .5) * W * .5 : r.side * W * (.42 + r.a * .3)), x = mix(W * (.42 + r.b * .16), endX, p), y = mix(H * .2, H * 1.25, p), size = m * (.16 + r.b * .08) * (.05 + p);
          if (r.hit && k > .4 && !aim) aim = { x, y };
          if (r.hit && k > .56 && !r.shot) { r.shot = true; tone(s.ufo ? 700 : 1500, .16, .16, 'square', s.ufo ? 2.6 : .12); }
          if (r.shot) shots.push({ x: mix(me.x, x, .08), y: mix(me.y, y, .08) - me.size * .4, tx: x, ty: y, rgb: s.ufo ? '140,255,110' : '255,150,60', a: 1 });
          if (r.hit && k > .64) { r.gone = true; burst(view, x, y, rgb(r.food.colors[0]), 22, size * .45, m * .5); burst(view, x, y, rgb(r.food.colors[1] || r.food.colors[0]), 10, size * .3, m * .7); bump(.9); boom(); continue; }
          extras.push({ kind: 'rock', food: r.food, x, y, r: size, spin: el / 1000 * r.spin, tilt: r.a * 6, alpha: clamp(k * 8, 0, 1) });
        }
        if (el > 3900 && !s.won) { s.won = true; [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .1, .35, 'triangle', 1, i * .07)); }
        return { x: W / 2 + Math.sin(el / 330) * W * .15, y: H * .75 + Math.cos(el / 410) * H * .015, aim, pitch: -.55 };
      },
    },
    // A short cut through a hole in space.
    wormhole: {
      hold: 3400,
      begin() { tune(whirl); },
      run(s, el, view) {
        const { W, H } = view, a = ease(300, 1000, el) * (1 - ease(2800, 3350, el));
        extras.push({ kind: 'tunnel', x: W / 2, y: H / 2, r: Math.hypot(W, H) / 2, alpha: a, speed: el / 1000 });
        s.spin = ease(500, 3000, el) * TAU * 3; bump(a * .35);
        return { x: W / 2 + Math.sin(el / 260) * W * .08 * a, y: H * .58 + Math.cos(el / 330) * H * .04 * a, size: 1 - .35 * a, head: Math.sin(el / 300) * .45 * a, pitch: -1.05, spin: s.spin };
      },
    },
    // Two patrol ships want a word with the aliens.
    police: {
      hold: 5200, needsUfo: true,
      begin() { tune(siren); },
      run(s, el, view, me, dt) {
        const { W, H } = view, m = Math.min(W, H), wide = Math.min(W, 900), path = t => W / 2 + Math.sin(t / 340) * wide * .24 * ease(700, 1500, t), size = clamp(m * .125, 40, 88);
        const zap = el > 3700, k = clamp((el - 3780) / 1300, 0, 1);
        if (zap && !s.zapped) { s.zapped = true; rings.push({ x: me.x, y: me.y, age: 0, rgb: '150,255,120' }); burst(view, me.x, me.y, '140,255,110', 34, 9, m * .8); bump(1.8); tone(1800, .22, .7, 'sawtooth', .05); boom(true); }
        const lights = Math.floor(el / 400) % 2;
        for (const side of [-1, 1]) {
          const x = path(el - 260) + side * wide * .19 + side * k ** 1.4 * W * .9, y = mix(H * 1.2, H * .74, ease(400, 1300, el)) + Math.sin(el / 290 + side) * H * .015 + k * k * H * .3;
          const vx = (path(el - 260) - path(el - 276)) / 16, head = -clamp(vx * .5, -.5, .5) - side * k * 11;
          extras.push({ kind: 'ship', police: 1, x, y, size, head, pitch: -.42 + k * .8, roll: el / 900, thrust: k > 0 ? 0 : 1 });
          const c = Math.cos(head), sn = Math.sin(head);
          for (const eye of [-1, 1]) shots.push({ glow: size * .62, x: x + c * eye * size * .3 - sn * size * .05, y: y - sn * eye * size * .3 - c * size * .05, rgb: eye < 0 ? '255,50,50' : '60,120,255', a: (eye < 0) === (lights === 0) ? .95 : .12 });
          if (k === 0 && Math.random() < dt * 34) puff(view, x + sn * size * .95, y + c * size * .95, 0, size * 3, size * .13, .6, Math.random() < .5 ? '120,190,255' : '225,240,255', true, .8);
        }
        s.tint = [lights ? '40,90,255' : '255,40,50', .22 * ease(500, 1300, el) * (1 - k)];
        if (Math.random() < dt * 40) puff(view, me.x + (Math.random() - .5) * me.size, me.y, 0, 60, me.size * .08, .7, '130,255,110', true, .8);
        return { x: path(el), y: H * .36 + Math.sin(el / 230) * H * .05, pitch: .3 };
      },
    },
  };
  function pick(taken) {
    const names = Object.keys(shows).filter(n => n !== last && (taken || !shows[n].needsUfo) && (n !== 'meteors' || menu.length));
    return last = names[Math.floor(Math.random() * names.length)];
  }

  // ---------- music ----------
  const note = n => 440 * 2 ** ((n - 69) / 12);   // piano key number to pitch
  function pluck({ gain, play }, out, type, t, len, n, vol, detune = 0) { const v = gain([[t, vol], [t + len, .001]]); v.connect(out); play(type, t, t + len + .02, [[t, note(n)]], v, detune); }
  function chase(k) { // meteor shower: driving bass and a climbing hook, 150 beats a minute
    const { c, bus, filter, kick, snare } = k, low = filter('lowpass', [[0, 500], [3.8, 2600]], 5), high = c.createGain(); low.connect(bus); high.gain.value = .8; high.connect(bus);
    const root = [40, 43, 45], hook = [0, 7, 12, 15, 12, 7, 10, 7];
    for (let i = 0; i < 40; i++) {
      const t = i * .1, r = root[Math.min(2, i >> 4)];
      pluck(k, low, 'sawtooth', t, .1, r + (i % 4 === 2 ? 12 : 0), .3); if (i > 7) pluck(k, high, 'square', t, .09, r + 24 + hook[i % 8], .035 + i * .0008);
      if (i % 4 === 0) kick(t, .8); if (i % 8 === 4) snare(t, .32); if (i % 2) snare(t, .05);
    }
    for (const n of [40, 52, 59, 64, 68]) pluck(k, bus, 'sawtooth', 4, .9, n, .1, n % 7); kick(4, 1.1); snare(4, .4);
  }
  function whirl({ c, bus, filter, gain, play, rush, kick }) { // wormhole: endless rise, shimmering bells, a slam at the exit
    const wind = gain([[0, .01], [.8, .3], [2.8, .4], [3.1, .001]]), band = filter('bandpass', [[0, 200], [1.6, 2400], [3, 7000]], 2); band.connect(wind).connect(bus); rush(0, 3.1, band);
    for (let i = 0; i < 4; i++) { const v = gain([[0, .001], [.7 + i * .2, .08], [2.7, .08], [3.05, .001]]); v.connect(bus); play('sawtooth', 0, 3.1, [[0, 55 * 2 ** i], [3, 55 * 2 ** (i + 1.5)]], v, i * 7); }
    for (let i = 0; i < 28; i++) { const t = .35 + i * .095, v = gain([[t, .06], [t + .3, .001]]), pan = c.createStereoPanner?.(); if (pan) { pan.pan.value = Math.sin(i * .9); v.connect(pan).connect(bus); } else v.connect(bus); play('sine', t, t + .32, [[t, note([76, 80, 83, 87, 88, 92][i % 6] + (i > 14 ? 5 : 0))]], v); }
    kick(3, 1.2); const crash = gain([[3, .3], [3.9, .001]]), air = filter('highpass', [[3, 3000]]); air.connect(crash).connect(bus); rush(3, 3.9, air);
  }
  function siren(k) { // police chase: two-tone siren over a running bass
    const { bus, filter, gain, play, kick, snare } = k, wail = gain([[0, .001], [1, .075], [3.6, .1], [3.9, .001]]), soft = filter('lowpass', [[0, 1800]]); soft.connect(wail).connect(bus);
    for (let i = 0; i < 10; i++) play('square', i * .4, i * .4 + .4, [[i * .4, i % 2 ? 932 : 698]], soft);
    const low = filter('lowpass', [[0, 700], [3.6, 2200]], 4), run = [0, 0, 12, 0, 3, 5, 6, 7, 0, 0, 12, 10, 7, 6, 5, 3]; low.connect(bus);
    for (let i = 0; i < 37; i++) { const t = i * .1; pluck(k, low, 'sawtooth', t, .11, 38 + run[i % 16], .32); if (i % 16 === 6 || i % 16 === 14) for (const n of [62, 65, 69]) pluck(k, bus, 'sawtooth', t, .14, n, .06); if (i % 4 === 0) kick(t, .8); if (i % 8 === 4) snare(t, .35); snare(t, .035); }
    [70, 69, 68, 67].forEach((n, i) => pluck(k, low, 'sawtooth', 4 + i * .28, i === 3 ? .8 : .26, n - 12, .3));   // sad trombone for the officers
  }
  const PARTY = 16000;
  function disco(k) { // eight bars at 120 beats a minute
    const { c, bus, filter, kick, snare } = k, bass = filter('lowpass', [[0, 900]], 3), keys = filter('lowpass', [[0, 1200], [8, 3800], [16, 3000]], 1), lead = c.createGain(); bass.connect(bus); keys.connect(bus); lead.gain.value = .75; lead.connect(bus);
    const chords = [[45, 60, 64, 67], [45, 60, 64, 69], [41, 60, 65, 69], [43, 59, 62, 67]], tune1 = [76, 0, 76, 74, 72, 0, 74, 76, 0, 69, 72, 74, 76, 0, 79, 76];
    for (let b = 0; b < 8; b++) {
      const [r, ...ch] = chords[b % 4], T = b * 2;
      for (let q = 0; q < 4; q++) { kick(T + q * .5, .95); if (q % 2) snare(T + q * .5, .3); snare(T + q * .5 + .25, .12); }
      for (let e = 0; e < 16; e++) {
        const t = T + e * .125; if (e % 2 === 0) pluck(k, bass, 'sawtooth', t, .2, r + (e % 4 ? 12 : 0), .3);
        if ([2, 5, 8, 11, 14].includes(e)) for (const n of ch) pluck(k, keys, 'sawtooth', t, .16, n, .06, (n * 7) % 13 - 6);
        if (b > 1 && tune1[e]) for (const d of [-8, 8]) pluck(k, lead, b > 5 ? 'square' : 'triangle', t, .22, tune1[e] + (b % 4 === 2 ? -4 : b % 4 === 3 ? -2 : 0) + (b > 5 ? 12 : 0), b > 5 ? .035 : .09, d);
      }
    }
  }

  // ---------- the party ----------
  const level = now => party ? ease(0, 500, now - party) * (1 - ease(PARTY - 900, PARTY, now - party)) : 0;
  const beat = now => party ? Math.exp(-(((now - party) / 500) % 1) * 4.5) * level(now) : 0;
  function toggleParty() { if (party) { party = null; hush(.3); } else { party = performance.now(); tune(disco); } return !!party; }

  // ---------- the space cow ----------
  function moveCow(now, dt, view, welcome) {
    const { W, H } = view, size = clamp(Math.min(W, H) * .115, 42, 76);
    if (!cow) {
      if (!cowAt) cowAt = now + 6000;
      if (now < cowAt || !welcome) return;
      const d = Math.random() < .5 ? 1 : -1; cow = { x: d > 0 ? -size : W + size, y: H * (.25 + Math.random() * .4), d, v: W * .045 + 12, spin: 0, head: 0, wave: Math.random() * 6, alpha: 1 };
    }
    cow.size = size; cow.x += cow.d * cow.v * dt; cow.wave += dt; cow.v = mix(cow.v, W * .045 + 12, dt * .8); cow.spin *= Math.exp(-dt * 1.3); cow.head += dt * (.16 + cow.spin) * cow.d;
    cow.alpha = clamp(cow.alpha + (welcome ? dt : -dt) * 3, 0, 1);
    if (cow.x < -size * 1.5 || cow.x > W + size * 1.5 || cow.y < -H) { cow = null; cowAt = now + 14000 + Math.random() * 14000; return; }
    if (cow.alpha > 0) extras.push({ kind: 'cow', x: cow.x, y: cow.y + Math.sin(cow.wave * .9) * 14, size, head: Math.sin(cow.head) * .5 + (cow.spin > .3 ? cow.head : 0), pitch: Math.sin(cow.wave * .5) * .25, roll: (cow.d > 0 ? 0 : Math.PI) + Math.sin(cow.wave * .6) * .4, alpha: cow.alpha });
  }
  const overCow = (x, y) => !!cow && cow.alpha > .5 && Math.hypot(x - cow.x, y - cow.y - Math.sin(cow.wave * .9) * 14) < Math.max(34, cow.size * 1.1);
  function pokeCow(view) { cow.spin = 8; cow.v = view.W * .35; moo(); burst(view, cow.x, cow.y, '255,255,255', 22, 7, 150); burst(view, cow.x, cow.y, '255,150,190', 8, 7, 120); }

  // ---------- drawn over everything: lasers, lights, shock waves ----------
  function paint(view, now, dt, s) {
    const { W, H } = view; g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    if (s?.tint && s.tint[1] > .01) { const r = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.hypot(W, H) * .55); r.addColorStop(0, `rgba(${s.tint[0]},0)`); r.addColorStop(1, `rgba(${s.tint[0]},${s.tint[1]})`); g.fillStyle = r; g.fillRect(0, 0, W, H); }
    for (const b of shots) {
      if (b.glow) { const r = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.glow); r.addColorStop(0, `rgba(255,255,255,${b.a})`); r.addColorStop(.18, `rgba(${b.rgb},${b.a})`); r.addColorStop(1, `rgba(${b.rgb},0)`); g.fillStyle = r; g.fillRect(b.x - b.glow, b.y - b.glow, b.glow * 2, b.glow * 2); continue; }
      for (const [w, a] of [[11, .25], [5, .7], [2, 1]]) { g.strokeStyle = w === 2 ? '#fff' : `rgba(${b.rgb},${a})`; g.lineWidth = w; g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.tx, b.ty); g.stroke(); }
    }
    shots = [];
    rings = rings.filter(r => (r.age += dt) < .8);
    for (const r of rings) { const k = r.age / .8; g.strokeStyle = `rgba(${r.rgb},${(1 - k) * .9})`; g.lineWidth = 14 * (1 - k) + 1; g.beginPath(); g.ellipse(r.x, r.y, k * Math.max(W, H) * .8, k * Math.max(W, H) * .5, 0, 0, TAU); g.stroke(); }
    const L = calm ? 0 : level(now);   // reduced motion: music only
    if (L > .01) {
      const t = (now - party) / 1000, hue = i => ['255,70,160', '70,200,255', '255,210,70', '150,90,255', '80,255,150'][i % 5], pulse = .55 + .45 * beat(now);
      for (let i = 0; i < 5; i++) { // sweeping spotlights
        const x = W * (.1 + i * .2), a = Math.sin(t * .9 + i * 1.3) * .5, len = H * 1.05, tx = x + Math.sin(a) * len, ty = Math.cos(a) * len, w = Math.min(W, 900) * .09;
        const r = g.createLinearGradient(x, 0, tx, ty); r.addColorStop(0, `rgba(${hue(i)},${.42 * L * pulse})`); r.addColorStop(1, `rgba(${hue(i)},0)`);
        g.fillStyle = r; g.beginPath(); g.moveTo(x - 5, -10); g.lineTo(x + 5, -10); g.lineTo(tx + w, ty); g.lineTo(tx - w, ty); g.fill();
      }
      for (let i = 0; i < 34; i++) { // flecks from the mirror ball
        const a = i * 2.4 + t * .5, d = ((i * 37) % 34 / 34) ** .5 * Math.hypot(W, H) * .52, x = W / 2 + Math.cos(a) * d, y = H / 2 + Math.sin(a) * d;
        g.fillStyle = `rgba(${hue(i)},${.4 * L * pulse})`; g.beginPath(); g.ellipse(x, y, 4 + d * .016, 3 + d * .007, a + 1.57, 0, TAU); g.fill();
      }
    }
    g.globalCompositeOperation = 'source-over';
  }

  return {
    shows, pick, paint, beat, level, toggleParty, burst, overCow, pokeCow,
    get extras() { return extras; }, set menu(m) { menu = m; },
    get party() { return !!party; }, stopParty() { party = null; },
    frame(now, dt, view, welcome, still) { // start of every frame
      extras = []; calm = still; if (party && now - party > PARTY) party = null;
      if (welcome !== null) moveCow(now, dt, view, welcome); else cow = null;
    },
  };
}
