// Draws the suns and planets with WebGL. Each planet "style" is a food-inspired surface.
const STYLES = { bands: 0, craters: 1, swirl: 2, marble: 3, continents: 4, waffle: 5, glaze: 6, pizza: 7, burger: 8, egg: 9, crispy: 10, pancakes: 11, bowl: 12 };

const VERT = `#version 300 es
in vec2 a;
uniform vec2 uRes, uPos;
uniform float uRad, uExt;
out vec2 p;
void main(){
  p = a * uExt;
  vec2 px = uPos + vec2(p.x, -p.y) * uRad;
  gl_Position = vec4(px.x / uRes.x * 2. - 1., 1. - px.y / uRes.y * 2., 0., 1.);
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp int;
in vec2 p;
out vec4 outColor;
uniform float uRad, uTime, uSeed, uSpin, uTilt, uRings, uAlpha;
uniform int uStyle;
uniform vec3 uLight, c1, c2, c3, c4;

float hash(vec3 q){ q = fract(q * .1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
vec3 hash3(vec3 q){ return vec3(hash(q), hash(q + 17.3), hash(q + 41.7)); }
float noise(vec3 q){
  vec3 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 q){ float s = 0., a = .5; for(int i = 0; i < 5; i++){ s += a * noise(q); q = q * 2.03 + 7.1; a *= .5; } return s; }
// nearest scattered point: x = distance, y = random id
vec2 cell(vec3 q){
  vec3 i = floor(q); vec2 best = vec2(9.);
  for(int x = -1; x <= 1; x++) for(int y = -1; y <= 1; y++) for(int z = -1; z <= 1; z++){
    vec3 g = i + vec3(x, y, z); vec3 o = g + .15 + .7 * hash3(g + uSeed);
    float d = length(q - o); if(d < best.x) best = vec2(d, hash(g + 5.5));
  }
  return best;
}
mat3 rx(float a){ float c = cos(a), s = sin(a); return mat3(1,0,0, 0,c,s, 0,-s,c); }
mat3 ry(float a){ float c = cos(a), s = sin(a); return mat3(c,0,-s, 0,1,0, s,0,c); }
mat3 rz(float a){ float c = cos(a), s = sin(a); return mat3(c,s,0, -s,c,0, 0,0,1); }

// rgb = colour, a = height for bump shading
vec4 surface(vec3 q){
  vec3 s = q + uSeed * 3.7;
  float n = fbm(s * 3.);
  if(uStyle == 0){
    float y = q.y + (n - .5) * .16;
    float w = .5 + .5 * sin(y * 15. + uSeed);
    vec3 c = mix(c1, c4, smoothstep(.35, .6, fbm(vec3(q.x * 2., y * 14., q.z * 2.) + uSeed)));
    c = mix(c, c2, smoothstep(.55, .68, w));
    c = mix(c, c1, smoothstep(.55, .68, w) * smoothstep(.62, .7, .5 + .5 * sin((q.x + y * .8) * 26. + n * 5.)) * .55);
    float belt = 1. - smoothstep(.09, .115, abs(y + .12));
    c = mix(c, c3, belt);
    return vec4(c * (.86 + .28 * n), w * .02 + belt * .02);
  }
  if(uStyle == 1){
    float h = 0.; vec3 c = mix(c1, c3, smoothstep(.4, .7, n));
    for(int i = 0; i < 2; i++){
      float k = i == 0 ? 2.6 : 6.; vec2 v = cell(q * k + uSeed);
      float r = .22 + .2 * v.y, d = v.x / r;
      c = mix(c, c2, (1. - smoothstep(.75, 1., d)) * .75);
      c = mix(c, c3, smoothstep(.8, 1., d) * (1. - smoothstep(1., 1.25, d)) * .6);
      h += (smoothstep(.6, 1., d) - 1. + .4 * (1. - smoothstep(1., 1.3, d))) * .16 / k;
    }
    c = mix(c, c4, smoothstep(.62, .72, fbm(s * 5. + 9.)) * .8);
    return vec4(c * (.8 + .4 * fbm(s * 12.)), h + n * .04);
  }
  if(uStyle == 2){
    vec3 w = vec3(fbm(s * 1.6), fbm(s * 1.6 + 4.), fbm(s * 1.6 + 8.)) * 3.;
    float m = fbm(s * 1.3 + w), l = .5 + .5 * sin(m * 62.);
    vec3 c = mix(c2, c1, smoothstep(.15, .55, l)); c = mix(c, c3, smoothstep(.75, 1., l) * .7);
    c = mix(c, c4, smoothstep(.56, .68, fbm(s * 1.8 + 3.)) * .75);
    return vec4(c, l * .025);
  }
  if(uStyle == 3){
    float w = fbm(s * 2.) * 2.4;
    float v = abs(noise(s * 2.6 + w) - .5) * 2., v2 = abs(noise(s * 6. + w * 2.) - .5) * 2.;
    vec3 c = mix(c2, c1, smoothstep(.25, .65, n));
    c = mix(c, c4, (1. - smoothstep(.03, .16, v2)) * .55);
    c = mix(c, c3, 1. - smoothstep(.04, .13, v));
    return vec4(c * (.85 + .3 * fbm(s * 14.)), (1. - smoothstep(.0, .2, v)) * .02);
  }
  if(uStyle == 4){
    float h = fbm(s * 1.9 + fbm(s * 3.) * .7), land = smoothstep(.55, .575, h);
    vec3 c = mix(c1 * .72, c1 * 1.12, smoothstep(.3, .55, h));
    c = mix(c, mix(c2, c3, smoothstep(.6, .72, h + (n - .5) * .25)), land);
    float cl = smoothstep(.56, .74, fbm(vec3(s.x * 2., s.y * 4.5, s.z * 2.) + vec3(uTime * .012, 0., 0.) + 20.));
    c = mix(c, c4, cl * .8);
    return vec4(c, land * h * .07 * (1. - cl) + cl * .02);
  }
  if(uStyle == 5){
    float lat = asin(clamp(q.y, -1., 1.)), lon = atan(q.x, q.z);
    vec2 g = abs(fract(vec2(lon, lat) * 14. / 6.28318) - .5);
    float pit = (1. - smoothstep(.28, .38, max(g.x, g.y))) * (1. - smoothstep(1.2, 1.35, abs(lat)));
    vec3 c = mix(mix(c1, c3, n * .4), c2, pit * .8);
    float syrup = smoothstep(.5, .54, fbm(s * 1.5 + 2.) + q.y * .16);
    c = mix(c, c4 * (1.1 - .35 * pit), syrup * .85);
    return vec4(c * (.8 + .4 * fbm(s * 9.)), -pit * .05 * (1. - syrup * .4));
  }
  if(uStyle == 6){
    float lon = atan(q.x, q.z);
    float edge = -.18 + .13 * sin(lon * 5. + uSeed) + .07 * sin(lon * 11. + 2.);
    float gl = smoothstep(edge, edge + .03, q.y);
    vec3 c = mix(c1 * (.8 + .4 * n), c2, gl);
    vec2 v = cell(q * 6.5 + uSeed);
    float sp = (1. - smoothstep(.17, .2, v.x)) * smoothstep(edge + .1, edge + .15, q.y);
    c = mix(c, v.y < .45 ? c3 : v.y < .75 ? c4 : c1 * 1.2, sp);
    return vec4(c, smoothstep(edge - .04, edge + .08, q.y) * .06 + (1. - smoothstep(.08, .22, v.x)) * .02 * gl);
  }
  if(uStyle == 7){
    float m = fbm(s * 3.5 + fbm(s * 5.));
    vec3 c = mix(c2, c1, smoothstep(.3, .48, m)); c = mix(c, c1 * 1.12, smoothstep(.5, .62, m));
    c = mix(c, c4, smoothstep(.62, .72, fbm(s * 6. + 3.)) * .6);
    vec2 v = cell(q * 2.3 + uSeed);
    float d = v.x / (.3 + .05 * v.y), pep = 1. - smoothstep(.92, 1., d);
    vec3 pc = mix(c3 * 1.15, c3 * .62, smoothstep(.72, .98, d)) * (.75 + .5 * fbm(s * 11.));
    c = mix(c * mix(.6, 1., smoothstep(1., 1.25, d)), pc, pep);
    vec2 h = cell(q * 6. + uSeed + 8.);
    c = mix(c, c4 * .85, (1. - smoothstep(.13, .17, h.x)) * step(.6, h.y) * (1. - pep));
    return vec4(c, m * .04 + (1. - smoothstep(.6, 1.05, d)) * .04);
  }
  if(uStyle == 9){                                    // fried eggs on toast
    vec2 v = cell(q * 1.55 + uSeed);
    float d = v.x + (n - .5) * .22, white = 1. - smoothstep(.56, .6, d), yolk = 1. - smoothstep(.2, .215, v.x);
    vec3 c = mix(c3 * .75, c3 * 1.15, fbm(s * 9.));
    c = mix(c, mix(c1, c4 * .8, smoothstep(.47, .6, d) * .7), white);
    c = mix(c, mix(c2, c4, smoothstep(.2, .0, v.x) * .5), yolk);
    return vec4(c, white * .03 + sqrt(max(0., 1. - v.x * v.x / .046)) * .09 * yolk + (1. - white) * fbm(s * 9.) * .04);
  }
  if(uStyle == 10){                                   // craggy fried chicken
    float w = fbm(s * 3.), a = 1. - abs(noise(s * 5. + w * 3.) * 2. - 1.), b = 1. - abs(noise(s * 11. + w * 4.) * 2. - 1.);
    float h = a * .6 + b * .4;
    vec3 c = mix(c2, c1, smoothstep(.3, .65, h)); c = mix(c, c3, smoothstep(.72, .95, h) * .8);
    c = mix(c, c4, smoothstep(.6, .7, fbm(s * 7. + 5.)) * .7);
    return vec4(c, h * .085);
  }
  if(uStyle == 11){                                   // pancake stack with syrup and butter
    float lo = atan(q.x, q.z), y = q.y + .02 * sin(lo * 3. + 1.), k = y * 4.6, f = fract(k);
    float seam = smoothstep(.0, .16, f) * (1. - smoothstep(.84, 1., f)), top = smoothstep(.6, .63, q.y);
    vec3 c = mix(c2 * .55, mix(c1, c2, smoothstep(.3, .0, min(f, 1. - f)) * .8), seam);
    c = mix(c, mix(c2, c1, smoothstep(.55, .75, n) * .5), top);
    float edge = .42 + .34 * sin(lo * 4. + uSeed) * sin(lo * 3. + 1.) - .12 * sin(lo * 9.);
    float syr = smoothstep(edge, edge + .025, q.y);
    c = mix(c, c4 * (.85 + .3 * n), syr * .93);
    vec2 bp = abs(q.xz - vec2(.05, .02)); float butter = (1. - smoothstep(.19, .2, max(bp.x, bp.y))) * step(0., q.y);
    c = mix(c, c3, butter);
    return vec4(c, mix(seam * .05, .06, top) + syr * .02 + butter * .05);
  }
  if(uStyle == 12){                                   // acai bowl: fruit slices and granola
    vec3 c = c1 * (.55 + .9 * n);
    vec2 g = cell(q * 8. + uSeed + 3.);
    float gr = (1. - smoothstep(.26, .32, g.x)) * smoothstep(.45, .5, fbm(s * 2.2));
    c = mix(c, mix(vec3(.62, .38, .16), vec3(.9, .68, .36), g.y), gr);
    vec2 v = cell(q * 2.5 + uSeed); float d = v.x / .36, fr = 1. - smoothstep(.95, 1., d);
    vec3 fc = v.y < .36 ? mix(vec3(1., .86, .82), c2, smoothstep(.1, .6, d))
            : v.y < .68 ? mix(c3 * .82, mix(c3, vec3(1.), .35), smoothstep(.12, .4, d))
            : mix(vec3(.97, 1., .82), c4, smoothstep(.2, .42, d));
    if(v.y >= .68) fc = mix(fc, vec3(.08, .1, .05), (1. - smoothstep(.12, .16, cell(q * 15.).x)) * smoothstep(.25, .35, d) * (1. - smoothstep(.6, .7, d)));
    fc *= mix(1., .78, smoothstep(.86, .97, d));
    c = mix(c * mix(.6, 1., smoothstep(1., 1.25, d)), fc, fr);
    return vec4(c, n * .03 + gr * .03 + fr * .05);
  }
  float lon = atan(q.x, q.z), wob = .035 * sin(lon * 7.) + .025 * sin(lon * 13. + 1.) + (n - .5) * .06;
  float y = q.y;
  vec3 c = c1 * (.88 + .24 * n); float h = .06;
  if(y < .3 && y > -.42){
    if(y > .17 + wob){ c = c3 * (.7 + .6 * fbm(s * 8.)); h = .08 + wob * .3; }
    else if(y > .06 + wob * 2.2){ c = c4; h = .075; }
    else if(y > -.3){ c = c2 * (.55 + .95 * fbm(s * 9.)); h = .05 + n * .04; }
    else if(y > -.36 + wob){ c = vec3(.78, .16, .1); h = .055; }
    else c = c1 * .92;
  } else if(y > .3){
    c = mix(c, c1 * .72, smoothstep(.5, .95, y) * .5);
    vec2 v = cell(q * vec3(7.5) + uSeed);
    float sd = (1. - smoothstep(.15, .19, v.x)) * smoothstep(.42, .5, y);
    c = mix(c, vec3(1., .93, .75), sd); h += sd * .025;
  }
  return vec4(c, h);
}

void main(){
  float d = length(p), aa = 1.5 / uRad;
  if(uStyle == 100){                                   // sun
    vec3 col = vec3(0.); float a = 0.;
    float ang = atan(p.y, p.x);
    float ray = noise(vec3(cos(ang) * 3., sin(ang) * 3., uTime * .25 + uSeed));
    float glow = pow(max(0., 1. - (d - .9) / 2.1), 3.2) * (.42 + .3 * ray);
    col = c1 * glow;
    float disc = 1. - smoothstep(1. - aa, 1. + aa, d);
    if(disc > 0.){
      float z = sqrt(max(0., 1. - d * d)); vec3 q = ry(uTime * .06) * vec3(p, z);
      float n = fbm(q * 3.5 + vec3(0., 0., uTime * .09) + uSeed + fbm(q * 6.) * .8);
      vec3 s = mix(c1 * .9, mix(c1, vec3(1., .97, .88), .82), smoothstep(.32, .72, n + z * .22));
      s += c1 * pow(1. - z, 2.) * .5;
      col = mix(col, s, disc);
    }
    a = max(disc, clamp(max(col.r, max(col.g, col.b)), 0., 1.));
    outColor = vec4(min(col, 1.), a) * uAlpha; return;
  }
  mat3 R = rz(uTilt) * rx(.36), S = ry(uSpin);
  vec3 L = normalize(uLight); vec4 res = vec4(0.);
  float disc = 1. - smoothstep(1. - aa, 1. + aa, d);
  if(disc > 0.){
    float z = sqrt(max(0., 1. - d * d)); vec3 N = vec3(p, z);
    vec4 sf = surface(S * (transpose(R) * N));
    vec3 col = sf.rgb;
    // bump: tilt the normal by the screen-space slope of the height
    vec2 g = vec2(dFdx(sf.a), -dFdy(sf.a)) * uRad * vec2(1., -1.);
    vec3 B = normalize(N - vec3(clamp(g * .7, -.8, .8), 0.) * z);
    float dif = max(0., dot(B, L)), term = smoothstep(-.15, .5, dot(N, L));
    vec3 lit = col * (.10 + 1.12 * dif * term);
    lit += pow(max(0., dot(reflect(-L, B), vec3(0., 0., 1.))), 28.) * .16;
    lit += mix(c1, vec3(1.), .35) * pow(1. - z, 3.) * .75 * (.15 + term);
    if(uRings > 0.){                                    // soft shadow from the rings
      vec3 n = R * vec3(0., 1., 0.); float t = -dot(n, N) / dot(n, L);
      float rd = length(N + L * t);
      if(t > 0.) lit *= 1. - .5 * smoothstep(1.35, 1.5, rd) * (1. - smoothstep(1.95, 2.1, rd));
    }
    res = vec4(lit, 1.) * disc;
  }
  float halo = pow(max(0., 1. - (d - 1.) / .16), 3.) * step(1., d) * .5 * (.35 + .65 * max(0., dot(normalize(vec3(p, .2)), L)));
  res += vec4(mix(c1, vec3(1.), .3) * halo, halo) * (1. - res.a);
  if(uRings > 0.){
    vec3 n = R * vec3(0., 1., 0.); float z = -(n.x * p.x + n.y * p.y) / n.z;
    vec3 X = vec3(p, z); float r = length(X);
    float a = smoothstep(1.38, 1.42, r) * (1. - smoothstep(2.02, 2.08, r));
    if(a > 0.){
      a *= .35 + .6 * noise(vec3(r * 26., uSeed, 1.)); a *= 1. - .8 * (1. - smoothstep(.0, .03, abs(r - 1.78)));
      float b = dot(X, L), sh = length(X - L * b);
      float lightR = b < 0. ? mix(.18, 1., smoothstep(.95, 1.05, sh)) : 1.;
      vec4 ring = vec4(mix(c1, c3, smoothstep(1.4, 2., r)) * lightR * a, a);
      if(z > 0. ) res = ring + res * (1. - ring.a); else res += ring * (1. - res.a);
    }
  }
  outColor = min(res, 1.) * uAlpha;
}`;

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = parseInt(m ? m[1] : 'cccccc', 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// Returns { resize, begin, draw } or null when WebGL 2 is missing.
function createPlanetRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  let u;
  function setup() {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    u = new Proxy({}, { get: (t, k) => t[k] ?? (t[k] = gl.getUniformLocation(prog, k)) });
  }
  try { setup(); } catch (e) { console.error(e); return null; }
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', setup);

  return {
    begin(time) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(u.uRes, canvas.width, canvas.height); gl.uniform1f(u.uTime, time);
    },
    draw(b) { // x, y, r in device pixels
      const sun = b.style === 'sun', ext = sun ? 3 : b.rings ? 2.15 : 1.18;
      if (b.x + b.r * ext < 0 || b.y + b.r * ext < 0 || b.x - b.r * ext > canvas.width || b.y - b.r * ext > canvas.height) return;
      gl.uniform2f(u.uPos, b.x, b.y); gl.uniform1f(u.uRad, b.r); gl.uniform1f(u.uExt, ext);
      gl.uniform1i(u.uStyle, sun ? 100 : STYLES[b.style] ?? 4);
      gl.uniform1f(u.uSeed, b.seed); gl.uniform1f(u.uSpin, b.spin || 0); gl.uniform1f(u.uTilt, b.tilt || 0);
      gl.uniform1f(u.uRings, b.rings ? 1 : 0); gl.uniform1f(u.uAlpha, b.alpha ?? 1);
      gl.uniform3fv(u.uLight, b.light || [0, 0, 1]);
      for (let i = 0; i < 4; i++) gl.uniform3fv(u['c' + (i + 1)], b.colors[i] || b.colors[0]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
