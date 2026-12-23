// The rocket: where it is, how it flies, its smoke and its sound.
// app.js calls start() when a trip begins and update() every frame.
function createRocket(fx) {
  const g = fx.getContext('2d'), TAU = Math.PI * 2;
  const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const turn = (a, b, t) => a + ((((b - a) % TAU) + TAU * 1.5) % TAU - Math.PI) * t;   // shortest way round
  const ship = { x: 0, y: 0, size: 16, head: 0, pitch: 0, roll: 0, thrust: 0, alpha: 0 };
  let trip = null, puffs = [], shake = 0, spare = 0;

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

  // ---------- sound (off until asked for; everything is synthesized) ----------
  let audio = null, on = false;
  function sound() {
    on = !on;
    if (on && !audio) {
      const c = new (window.AudioContext || window.webkitAudioContext)(), len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      let b = 0; for (let i = 0; i < len; i++) { b = b * .97 + (Math.random() * 2 - 1) * .03; d[i] = b * 6; }
      const noise = c.createBufferSource(); noise.buffer = buf; noise.loop = true;
      const low = c.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 200;
      const engine = c.createGain(), master = c.createGain(); engine.gain.value = 0; master.gain.value = .5;
      noise.connect(low).connect(engine).connect(master).connect(c.destination); noise.start();
      audio = { c, low, engine, master };
    }
    if (audio) on ? audio.c.resume() : audio.c.suspend();
    if (on) tone(660, .12, .12);
    return on;
  }
  function tone(freq, vol, len, type = 'sine', slide = 1, wait = 0) {
    if (!on) return;
    const { c, master } = audio, t = c.currentTime + wait, o = c.createOscillator(), v = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * slide, t + len);
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(v).connect(master); o.start(t); o.stop(t + len);
  }

  function touchdown(view, B) {
    shake = 1;
    const fx_ = B.x - B.nx * B.size * .74, fy = B.y - B.ny * B.size * .74;   // under the fins
    for (let i = 0; i < 34; i++) {
      const side = i % 2 ? 1 : -1, v = (25 + Math.random() * 95) * side;
      puff(view, fx_, fy, -B.ny * v + B.nx * Math.random() * 22, B.nx * v + B.ny * Math.random() * 22, B.size * (.12 + Math.random() * .2), .7 + Math.random() * .9, i % 3 ? B.dust : '255,244,226', false, 3);
    }
    tone(95, .7, .35, 'sine', .4); [523, 659, 784, 1047].forEach((f, i) => tone(f, .1, .5, 'triangle', 1, .12 + i * .09));
  }

  return {
    ship, sound, tone,
    get flying() { return !!trip; },
    // from: function giving the live pose of the place being left. kind: 'in', 'out' or 'hop'.
    start(from, ms, kind) {
      const now = performance.now(), frozen = { ...ship, nx: 0, ny: -1, land: false };
      trip = { from: trip || !from ? () => frozen : from, kind, t0: now, ms };
    },
    skip() { trip = null; puffs = []; shake = 0; },
    shake: time => shake > .02 ? [Math.sin(time * 71) * shake * 3.5, Math.cos(time * 59) * shake * 3.5] : [0, 0],
    // to(): live pose of the destination. view: { cx, cy, S, W, H }
    update(now, dt, to, view, still) {
      const B = to(), { W, H } = view; shake *= Math.exp(-dt * 5);
      if (trip && still) trip = null;
      if (!trip) {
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
      // exhaust trail
      if (ship.thrust > .1 && !still) {
        const c = Math.cos(ship.pitch), ux = -Math.sin(ship.head) * c, uy = -Math.cos(ship.head) * c;   // nose direction on screen
        spare += dt * (trip ? 75 : 16);
        for (; spare > 1; spare--) {
          const j = () => (Math.random() - .5) * ship.size * .16, hot = Math.random() < .55, v = ship.size * (trip ? 3.4 : 1.2);
          puff(view, ship.x - ux * ship.size * .95 + j(), ship.y - uy * ship.size * .95 + j(), -ux * v + j() * 6, -uy * v + j() * 6, ship.size * (hot ? .1 : .13), trip ? (hot ? .5 : 1.1) : .7, hot ? (Math.random() < .5 ? '255,170,70' : '255,226,160') : '176,196,205', hot, hot ? .6 : 2.6);
        }
      }
      if (on && audio) { const t = audio.c.currentTime; audio.engine.gain.setTargetAtTime(trip ? ship.thrust * .9 : 0, t, .08); audio.low.frequency.setTargetAtTime(140 + ship.thrust * 620, t, .1); }
      ship.alpha = Math.min(1, ship.alpha + dt * 1.5);
    },
    drawFx: drawPuffs,
    drawPlain(dpr) { // simple outline when WebGL is missing
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.translate(ship.x, ship.y); g.rotate(-ship.head); g.scale(ship.size, ship.size);
      g.fillStyle = '#ed3a26'; g.beginPath(); g.moveTo(0, -.1); g.lineTo(.5, .8); g.lineTo(-.5, .8); g.fill();
      g.fillStyle = '#f7efe2'; g.beginPath(); g.moveTo(0, -1); g.quadraticCurveTo(.55, 0, .2, .6); g.lineTo(-.2, .6); g.quadraticCurveTo(-.55, 0, 0, -1); g.fill();
      g.setTransform(1, 0, 0, 1, 0, 0);
    },
  };
}
