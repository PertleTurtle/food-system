// Draws suns, planets and nebulae with WebGL 2.
// Each planet "style" is a food-inspired surface. It is baked once into a detailed cube map
// (colour + bumps), so the per-frame work is only lighting and stays fast on phones.
// How shiny a surface is, and how lumpy its outline is.
const SHINE = { glaze: .9, pancakes: .6, pizza: .45, bowl: .7, egg: .5, continents: .35, burger: .3, curd: .28, marble: .4, swirl: .4 };
const LUMPS = { curd: .3, crispy: .16, craters: .03 };

const QUAD = `#version 300 es
in vec2 a;
uniform vec2 uRes, uPos;
uniform float uRad, uExt;
out vec2 p;
void main(){
  p = a * uExt;
  vec2 px = uPos + vec2(p.x, -p.y) * uRad;
  gl_Position = vec4(px.x / uRes.x * 2. - 1., 1. - px.y / uRes.y * 2., 0., 1.);
}`;
const FULL = `#version 300 es
in vec2 a; out vec2 p; void main(){ p = a; gl_Position = vec4(a, 0., 1.); }`;

const NOISE = `
float hash(vec3 q){ q = fract(q * .1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
vec3 hash3(vec3 q){ return vec3(hash(q), hash(q + 17.3), hash(q + 41.7)); }
float noise(vec3 q){
  vec3 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 q){ float s = 0., a = .5; for(int i = 0; i < OCT; i++){ s += a * noise(q); q = q * 2.03 + 7.1; a *= .5; } return s; }
// nearest scattered point: x = distance, y = random id
vec2 cell(vec3 q){
  vec3 i = floor(q); vec2 best = vec2(9.);
  for(int x = -1; x <= 1; x++) for(int y = -1; y <= 1; y++) for(int z = -1; z <= 1; z++){
    vec3 g = i + vec3(x, y, z); vec3 o = g + .15 + .7 * hash3(g + uSeed);
    float d = length(q - o); if(d < best.x) best = vec2(d, hash(g + 5.5));
  }
  return best;
}
`;
const ROT = `
mat3 rx(float a){ float c = cos(a), s = sin(a); return mat3(1,0,0, 0,c,s, 0,-s,c); }
mat3 ry(float a){ float c = cos(a), s = sin(a); return mat3(c,0,-s, 0,1,0, s,0,c); }
mat3 rz(float a){ float c = cos(a), s = sin(a); return mat3(c,s,0, -s,c,0, 0,0,1); }

`;

// rgb = colour, a = height. s is the seeded position, n is general-purpose noise.
const SURFACES = {
  bands: `
    float y = q.y + (n - .5) * .16;
    float w = .5 + .5 * sin(y * 15. + uSeed);
    vec3 c = mix(c1, c4, smoothstep(.35, .6, fbm(vec3(q.x * 2., y * 14., q.z * 2.) + uSeed)));
    c = mix(c, c2, smoothstep(.55, .68, w));
    c = mix(c, c1, smoothstep(.55, .68, w) * smoothstep(.62, .7, .5 + .5 * sin((q.x + y * .8) * 26. + n * 5.)) * .55);
    float belt = 1. - smoothstep(.09, .115, abs(y + .12));
    c = mix(c, c3, belt);
    return vec4(c * (.86 + .28 * n), w * .02 + belt * .02);`,
  craters: `
    float h = 0.; vec3 c = mix(c1, c3, smoothstep(.4, .7, n));
    for(int i = 0; i < 2; i++){
      float k = i == 0 ? 2.6 : 6.; vec2 v = cell(q * k + uSeed);
      float r = .22 + .2 * v.y, d = v.x / r;
      c = mix(c, c2, (1. - smoothstep(.75, 1., d)) * .75);
      c = mix(c, c3, smoothstep(.8, 1., d) * (1. - smoothstep(1., 1.25, d)) * .6);
      h += (smoothstep(.6, 1., d) - 1. + .4 * (1. - smoothstep(1., 1.3, d))) * .16 / k;
    }
    c = mix(c, c4, smoothstep(.62, .72, fbm(s * 5. + 9.)) * .8);
    return vec4(c * (.8 + .4 * fbm(s * 12.)), h + n * .04);`,
  swirl: `
    vec3 w = vec3(fbm(s * 1.6), fbm(s * 1.6 + 4.), fbm(s * 1.6 + 8.)) * 3.;
    float m = fbm(s * 1.3 + w), l = .5 + .5 * sin(m * 40.);
    vec3 c = mix(c2, c1, smoothstep(.15, .55, l)); c = mix(c, c3, smoothstep(.75, 1., l) * .7);
    c = mix(c, c4, smoothstep(.56, .68, fbm(s * 1.8 + 3.)) * .75);
    return vec4(c, l * .03);`,
  marble: `
    float w = fbm(s * 2.) * 2.4;
    float v = abs(noise(s * 2.6 + w) - .5) * 2., v2 = abs(noise(s * 6. + w * 2.) - .5) * 2.;
    vec3 c = mix(c2, c1, smoothstep(.25, .65, n));
    c = mix(c, c4, (1. - smoothstep(.03, .16, v2)) * .55);
    c = mix(c, c3, 1. - smoothstep(.04, .13, v));
    return vec4(c * (.85 + .3 * fbm(s * 14.)), (1. - smoothstep(.0, .2, v)) * .02);`,
  continents: `
    float h = fbm(s * 1.9 + fbm(s * 3.) * .7), land = smoothstep(.55, .575, h);
    vec3 c = mix(c1 * .72, c1 * 1.12, smoothstep(.3, .55, h));
    c = mix(c, mix(c2, c3, smoothstep(.6, .72, h + (n - .5) * .25)), land);
    float cl = smoothstep(.56, .74, fbm(vec3(s.x * 2., s.y * 4.5, s.z * 2.) + 20.));
    c = mix(c, c4, cl * .8);
    return vec4(c, land * h * .07 * (1. - cl) + cl * .02);`,
  waffle: `
    float lat = asin(clamp(q.y, -1., 1.)), lon = atan(q.x, q.z);
    vec2 g = abs(fract(vec2(lon, lat) * 14. / 6.28318) - .5);
    float pit = (1. - smoothstep(.28, .38, max(g.x, g.y))) * (1. - smoothstep(1.2, 1.35, abs(lat)));
    vec3 c = mix(mix(c1, c3, n * .4), c2, pit * .8);
    float syrup = smoothstep(.5, .54, fbm(s * 1.5 + 2.) + q.y * .16);
    c = mix(c, c4 * (1.1 - .35 * pit), syrup * .85);
    return vec4(c * (.8 + .4 * fbm(s * 9.)), -pit * .05 * (1. - syrup * .4));`,
  glaze: `
    float lon = atan(q.x, q.z);
    float edge = -.18 + .13 * sin(lon * 5. + uSeed) + .07 * sin(lon * 11. + 2.);
    float gl = smoothstep(edge, edge + .03, q.y);
    vec3 c = mix(c1 * (.8 + .4 * n), c2, gl);
    vec2 v = cell(q * 6.5 + uSeed);
    float sp = (1. - smoothstep(.17, .2, v.x)) * smoothstep(edge + .1, edge + .15, q.y);
    c = mix(c, v.y < .45 ? c3 : v.y < .75 ? c4 : c1 * 1.2, sp);
    return vec4(c, smoothstep(edge - .04, edge + .08, q.y) * .06 + (1. - smoothstep(.08, .22, v.x)) * .02 * gl);`,
  pizza: `
    float m = fbm(s * 3.5 + fbm(s * 5.));
    vec3 c = mix(c2, c1, smoothstep(.3, .48, m)); c = mix(c, c1 * 1.12, smoothstep(.5, .62, m));
    c = mix(c, c4, smoothstep(.62, .72, fbm(s * 6. + 3.)) * .6);
    vec2 v = cell(q * 2.3 + uSeed);
    float d = v.x / (.3 + .05 * v.y), pep = 1. - smoothstep(.92, 1., d);
    vec3 pc = mix(c3 * 1.15, c3 * .62, smoothstep(.72, .98, d)) * (.75 + .5 * fbm(s * 11.));
    c = mix(c * mix(.6, 1., smoothstep(1., 1.25, d)), pc, pep);
    vec2 h = cell(q * 6. + uSeed + 8.);
    c = mix(c, c4 * .85, (1. - smoothstep(.13, .17, h.x)) * step(.6, h.y) * (1. - pep));
    return vec4(c, m * .04 + (1. - smoothstep(.6, 1.05, d)) * .04);`,
  egg: `                                    // fried eggs on toast
    vec2 v = cell(q * 1.55 + uSeed);
    float d = v.x + (n - .5) * .22, white = 1. - smoothstep(.56, .6, d), yolk = 1. - smoothstep(.2, .215, v.x);
    vec3 c = mix(c3 * .75, c3 * 1.15, fbm(s * 9.));
    c = mix(c, mix(c1, c4 * .8, smoothstep(.47, .6, d) * .7), white);
    c = mix(c, mix(c2, c4, smoothstep(.2, .0, v.x) * .5), yolk);
    return vec4(c, white * .03 + sqrt(max(0., 1. - v.x * v.x / .046)) * .09 * yolk + (1. - white) * fbm(s * 9.) * .04);`,
  crispy: `                                   // craggy fried chicken
    float w = fbm(s * 3.), a = 1. - abs(noise(s * 5. + w * 3.) * 2. - 1.), b = 1. - abs(noise(s * 11. + w * 4.) * 2. - 1.);
    float h = a * .6 + b * .4;
    vec3 c = mix(c2, c1, smoothstep(.3, .65, h)); c = mix(c, c3, smoothstep(.72, .95, h) * .8);
    c = mix(c, c4, smoothstep(.6, .7, fbm(s * 7. + 5.)) * .7);
    return vec4(c, h * .085);`,
  pancakes: `                                   // pancake stack with syrup and butter
    float lo = atan(q.x, q.z), y = q.y + .02 * sin(lo * 3. + 1.), k = y * 4.6, f = fract(k);
    float seam = smoothstep(.0, .16, f) * (1. - smoothstep(.84, 1., f)), top = smoothstep(.6, .63, q.y);
    vec3 c = mix(c2 * .55, mix(c1, c2, smoothstep(.3, .0, min(f, 1. - f)) * .8), seam);
    c = mix(c, mix(c2, c1, smoothstep(.55, .75, n) * .5), top);
    float edge = .42 + .34 * sin(lo * 4. + uSeed) * sin(lo * 3. + 1.) - .12 * sin(lo * 9.);
    float syr = smoothstep(edge, edge + .025, q.y);
    c = mix(c, c4 * (.85 + .3 * n), syr * .93);
    vec2 bp = abs(q.xz - vec2(.05, .02)); float butter = (1. - smoothstep(.19, .2, max(bp.x, bp.y))) * step(0., q.y);
    c = mix(c, c3, butter);
    return vec4(c, mix(seam * .05, .06, top) + syr * .02 + butter * .05);`,
  bowl: `                                   // acai bowl: fruit slices and granola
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
    return vec4(c, n * .03 + gr * .03 + fr * .05);`,
  curd: `                                   // cheese curd: craggy golden batter, melted cheese in the cracks
    float lump = fbm(s * 2.2), a = noise(s * 7. + lump * 4.), b = noise(s * 17. + lump * 5.), g = fbm(s * 26.);
    float h = lump * .9 + a * .3 + b * .16 + g * .12;
    vec3 c = mix(c2, c1, smoothstep(.55, .85, h)); c = mix(c, c4, smoothstep(.8, 1.08, h) * .85);
    c *= .84 + .32 * g;
    float o = fbm(s * 1.7 + 12.) + (a - .5) * .12, open = smoothstep(.575, .6, o);
    vec3 ch = mix(c3 * vec3(1., .93, .76), c3, smoothstep(.6, .68, o + .05 * noise(s * 9.)));
    c = mix(c * mix(1., .72, smoothstep(.54, .575, o)), ch, open);
    return vec4(c, mix(h * .16, .125 + .03 * noise(s * 5.), open));`,
  burger: `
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
  return vec4(c, h);`,
};

// ---------- baking: one cube face at a time ----------
const bakeShader = code => `#version 300 es
precision highp float;
precision highp int;
#define OCT 7
in vec2 p;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outNormal;
uniform float uSeed, uTexel;
uniform int uFace;
uniform vec3 c1, c2, c3, c4;
${NOISE}
vec4 surface(vec3 q){
  vec3 s = q + uSeed * 3.7; float n = fbm(s * 3.);
  ${code}
}
vec3 dir(vec2 t){
  if(uFace == 0) return vec3(1., -t.y, -t.x); if(uFace == 1) return vec3(-1., -t.y, t.x);
  if(uFace == 2) return vec3(t.x, 1., t.y);   if(uFace == 3) return vec3(t.x, -1., -t.y);
  if(uFace == 4) return vec3(t.x, -t.y, 1.);  return vec3(-t.x, -t.y, -1.);
}
void main(){
  vec3 q = normalize(dir(p)), t1 = normalize(cross(q, abs(q.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), t2 = cross(q, t1);
  float e = uTexel * 1.4;
  vec4 s0 = vec4(0.); vec2 g = vec2(0.);
  for(int k = 0; k < 3; k++){ // here, then one step along each axis, to find the slope
    vec4 v = surface(normalize(q + (k == 1 ? t1 * e : k == 2 ? t2 * e : vec3(0.))));
    if(k == 0) s0 = v; else if(k == 1) g.x = v.a - s0.a; else g.y = v.a - s0.a;
  }
  g *= .85 / e; g *= 1. / max(1., length(g) / 1.5);
  outColor = vec4(clamp(s0.rgb, 0., 1.), 1.);
  outNormal = vec4(normalize(q - t1 * g.x - t2 * g.y) * .5 + .5, 1.);
}`;

// ---------- drawing ----------
const BODY = `#version 300 es
precision highp float;
precision highp int;
#define OCT 5
in vec2 p;
out vec4 outColor;
uniform float uRad, uTime, uSeed, uSpin, uTilt, uRings, uAlpha, uShine, uLump, uReady;
uniform int uSun;
uniform vec3 uLight, uGlow, c1, c3;
uniform samplerCube uCol, uNor;
${NOISE}
${ROT}
vec3 lin(vec3 c){ return c * c * (c * .305 + .695); }
vec3 film(vec3 c){ c = c * (1. + c * .11) / (1. + c * .42); return pow(clamp(c * 1.22, 0., 1.), vec3(1. / 2.15)); }

void main(){
  float d = length(p), aa = 1.2 / uRad;
  if(uSun == 1){
    vec3 col = vec3(0.); float ang = atan(p.y, p.x);
    vec2 u = p / max(d, .001);
    float ray = noise(vec3(u * 2.6, uTime * .2 + uSeed)) * .6 + noise(vec3(u * 9., uTime * .3 + uSeed)) * .4;
    float fall = max(0., 1. - (d - .92) / 2.05);
    col = c1 * pow(fall, 3.4) * (.36 + .4 * ray) + mix(c1, vec3(1.), .55) * pow(fall, 14.) * .55;
    float disc = 1. - smoothstep(1. - aa, 1. + aa, d);
    if(disc > 0.){
      float z = sqrt(max(0., 1. - d * d)); vec3 q = ry(uTime * .05) * vec3(p, z);
      vec3 w = vec3(fbm(q * 2.6 + uSeed), fbm(q * 2.6 + 5.), uTime * .05);
      float n = fbm(q * 4. + w * 2.2 + vec3(0., 0., uTime * .07)), gr = 1. - abs(noise(q * 15. + w * 5.) * 2. - 1.);
      float heat = n * .85 + gr * .16 + z * .26;
      vec3 s = mix(c1 * .72, c1 * 1.05, smoothstep(.35, .6, heat));
      s = mix(s, vec3(1., .985, .93), smoothstep(.56, .92, heat));
      s = mix(s, mix(c1, vec3(1.), .35), pow(1. - z, 3.) * .8);
      col = mix(col, s, disc);
    }
    col += (hash(vec3(gl_FragCoord.xy, 1.)) - .5) / 200.;           // hides banding in the glow
    float a = max(disc, clamp(max(col.r, max(col.g, col.b)), 0., 1.));
    outColor = vec4(clamp(col, 0., a), a) * uAlpha; return;
  }
  mat3 R = rz(uTilt) * rx(.36), S = ry(uSpin), O = S * transpose(R);
  vec3 L = normalize(uLight); vec4 res = vec4(0.);
  vec2 b = p;
  if(uLump > 0.){                                                   // uneven outline that turns with the body
    vec3 rim = O * vec3(p / max(d, .001), 0.);
    float k = fbm(rim * 2.1 + uSeed) + .35 * noise(rim * 7. + uSeed) - .68;
    b = p / (1. + uLump * k * smoothstep(.0, 1., d));
  }
  float bd = length(b), disc = 1. - smoothstep(1. - aa, 1. + aa, bd);
  vec3 lamp = vec3(1.9, 1.82, 1.7);
  vec3 air = mix(c1, vec3(.75, .9, 1.), .45);
  if(disc > 0.){
    float z = sqrt(max(0., 1. - bd * bd)); vec3 N = vec3(b, z), q = O * N;
    vec3 col = lin(mix(c1 * .8, texture(uCol, q).rgb, uReady));
    vec3 B = normalize(mix(N, transpose(O) * (texture(uNor, q).xyz * 2. - 1.), uReady));
    float raw = dot(N, L), dif = max(0., dot(B, L)), term = smoothstep(-.12, .32, raw);
    float shade = dif * term;
    if(uRings > 0.){                                                // soft shadow cast by the rings
      vec3 n = R * vec3(0., 1., 0.); float t = -dot(n, N) / dot(n, L), rd = length(N + L * t);
      if(t > 0.) shade *= 1. - .62 * smoothstep(1.36, 1.46, rd) * (1. - smoothstep(1.98, 2.08, rd));
    }
    vec3 dusk = mix(vec3(1., .55, .32), vec3(1.), smoothstep(-.05, .45, raw));   // warm light at the day/night line
    vec3 lit = col * (lamp * dusk * shade + vec3(.02, .028, .034) + lin(uGlow) * .09 * (.6 + .4 * dot(B, vec3(-L.xy, .2))));
    vec3 V = vec3(0., 0., 1.), Hf = normalize(L + V);
    float nh = max(0., dot(B, Hf)), fr = pow(1. - max(0., B.z), 5.);
    lit += lamp * shade * uShine * (pow(nh, 90.) * .75 + pow(nh, 18.) * .1) + lamp * shade * fr * .1;
    float rim = pow(1. - z, 3.2);
    lit = mix(lit, lin(air) * 1.5 * term, rim * .55 * step(uLump, .1));
    res = vec4(film(lit), 1.) * disc;
  }
  float g = max(0., 1. - (d - 1.) / .17);
  float halo = pow(g, 3.4) * step(1., d) * .55 * smoothstep(-.5, .8, dot(normalize(vec3(p, .15)), L)) * step(uLump, .1);
  res += vec4(air * halo, halo) * (1. - res.a);
  if(uRings > 0.){
    vec3 n = R * vec3(0., 1., 0.); float z = -(n.x * p.x + n.y * p.y) / n.z;
    vec3 X = vec3(p, z); float r = length(X);
    float a = smoothstep(1.38, 1.41, r) * (1. - smoothstep(2.03, 2.08, r));
    if(a > 0.){
      float fine = noise(vec3(r * 34., uSeed, 1.)) * .5 + noise(vec3(r * 110., uSeed, 2.)) * .35 + noise(vec3(r * 260., uSeed, 3.)) * .15;
      a *= .22 + .85 * fine; a *= 1. - .88 * (1. - smoothstep(.0, .025, abs(r - 1.79))); a *= 1. - .5 * (1. - smoothstep(.0, .008, abs(r - 1.96)));
      float bk = dot(X, L), sh = length(X - L * bk);
      float lr = bk < 0. ? mix(.06, 1., smoothstep(.96, 1.03, sh)) : 1.;
      vec3 rc = film(lin(mix(c1, c3, smoothstep(1.4, 2., r)) * (.75 + .4 * fine)) * lr * 1.55);
      vec4 ring = vec4(rc * a, a);
      if(z > 0.) res = ring + res * (1. - ring.a); else res += ring * (1. - res.a);
    }
  }
  outColor = min(res, 1.) * uAlpha;
}`;

// ---------- nebula backdrop (uKind 0) and galaxy dust (uKind 1), painted once ----------
const DUST = `#version 300 es
precision highp float;
#define OCT 7
in vec2 p;
out vec4 outColor;
uniform float uSeed, uAspect;
uniform int uKind;
uniform vec3 c1, c2, c3;
${NOISE}
void main(){
  if(uKind == 0){
    vec3 q = vec3(p * vec2(uAspect, 1.) * 1.15 + 20.37, uSeed);
    vec3 w = vec3(fbm(q * 1.2), fbm(q * 1.2 + 9.), fbm(q * 1.2 + 17.));
    float a = fbm(q * 1.5 + w * 1.7), b = fbm(q * 1.9 + w * 1.4 + 30.), dark = fbm(q * 3.2 + w * 2.6 + 60.);
    vec3 col = vec3(.020, .055, .072);
    col += vec3(.03, .20, .24) * pow(smoothstep(.42, .85, a), 1.5) * 1.1;
    col += vec3(.22, .09, .25) * pow(smoothstep(.46, .85, b), 1.6) * 1.1;
    col += vec3(.36, .15, .12) * pow(smoothstep(.55, .9, a * .5 + b * .55), 2.);
    col *= mix(1., .38, smoothstep(.48, .72, dark));
    col += (hash(vec3(gl_FragCoord.xy, 3.)) - .5) / 160.;
    outColor = vec4(max(col, 0.), 1.); return;
  }
  vec2 u = vec2(p.x, -p.y); float r = length(u), a = atan(u.y, u.x);
  vec3 q = vec3(p * vec2(uAspect, 1.) * 2.2 + 40.37, uSeed);
  vec3 w = vec3(fbm(q * 1.3), fbm(q * 1.3 + 9.), 0.) - .48;
  float ph = 3. * (a - r / .84 * 4.6) + w.x * 3.4, arm = .5 + .5 * cos(ph), cloud = fbm(q * 2.4 + w * 2.);
  float edge = 1. - smoothstep(.55, 1., r + w.y * .35);
  float gas = pow(arm, 1.7) * smoothstep(.25, .75, cloud) * edge * (1.15 - r * .6);
  float lane = smoothstep(.5, .66, fbm(q * 4.5 + w * 3. + 20.)) * smoothstep(.12, .3, r);
  float core = exp(-r * r * 260.) * .9 + exp(-r * 9.) * .42;
  float k = mod(floor((ph + 3.14159) / 6.28318), 3.);
  vec3 tint = k < .5 ? c1 : k < 1.5 ? c2 : c3;
  vec3 col = mix(vec3(1., .86, .74), mix(tint, vec3(1.), .12), smoothstep(.08, .5, r)) * gas * 1.05 * smoothstep(.0, .16, r) * (1. - .75 * lane);
  col += vec3(1., .85, .72) * core + vec3(1., .35, .45) * pow(max(0., noise(q * 9.) - .72) * 3.6, 2.) * gas * 1.3;
  float al = clamp(max(col.r, max(col.g, col.b)), 0., 1.) * (1. - smoothstep(.9, 1., max(abs(p.x), abs(p.y))));
  outColor = vec4(min(col, vec3(al)), al);
}`;

// ---------- the rocket: a small ray-marched 3D model. Nose is +y, fins end at y = -.82 ----------
const SHIP = `#version 300 es
precision highp float;
#define OCT 3
in vec2 p;
out vec4 outColor;
uniform float uRad, uTime, uSeed, uHead, uPitch, uRoll, uThrust, uAlpha, uPolice;
uniform vec3 uLight, uGlow;
${NOISE}
${ROT}
vec2 model(vec3 q){
  float rr = length(q.xz), t = clamp((q.y + .55) / 1.55, 0., 1.);
  float rad = .31 * pow(max(sin(3.14159 * (.2 + .8 * t)), 0.), .8);
  vec2 res = vec2(max((rr - rad) * .7, max(q.y - 1., -.55 - q.y)), 1.);
  float nz = max(rr - (.12 + (-.55 - q.y) * .45), max(q.y + .53, -.69 - q.y)) * .9;
  if(nz < res.x) res = vec2(nz, 2.);
  float sec = 2.0944, a = mod(atan(q.x, q.z), sec) - sec * .5; vec2 f = rr * vec2(cos(a), sin(a));
  float fin = max(max(abs(f.y) - .026, dot(vec2(f.x - .2, q.y - .02), vec2(.857, .514))), max(f.x - .5, dot(vec2(f.x - .5, q.y + .82), vec2(-.6, -.8))));
  if(fin * .85 < res.x) res = vec2(fin * .85, 3.);
  return res;
}
void main(){
  mat3 M = transpose(rz(uHead) * rx(uPitch) * ry(uRoll));
  vec3 ro = M * vec3(p, 2.4), rd = M * vec3(0., 0., -1.);
  float t = .6, best = 9., bt = 0.;
  for(int i = 0; i < 56; i++){
    float d = model(ro + rd * t).x;
    if(d < best){ best = d; bt = t; }
    if(d < .0015 || t > 4.2) break;
    t += d;
  }
  float cover = clamp(1.2 - best * uRad, 0., 1.); vec3 col = vec3(0.);
  if(cover > 0.){
    vec3 q = ro + rd * bt; float m = model(q).y; vec3 n = vec3(0.);
    for(int i = 0; i < 4; i++){ vec3 e = i == 0 ? vec3(1., -1., -1.) : i == 1 ? vec3(-1., -1., 1.) : i == 2 ? vec3(-1., 1., -1.) : vec3(1.); n += e * model(q + e * .004).x; }
    n = normalize(n);
    vec3 L = M * normalize(uLight), V = -rd, base = vec3(.96, .92, .84); float gloss = .55;
    vec3 red = mix(vec3(.93, .19, .12), vec3(.08, .2, .72), uPolice);
    if(m > 2.5) base = red; else if(m > 1.5){ base = vec3(.3, .33, .36); gloss = .9; }
    else {
      if(q.y > .56) base = red;
      if(abs(q.y + .2) < .05) base = red;
      if(abs(q.y - .53) < .025 || abs(q.y + .5) < .03) { base = vec3(.62, .66, .7); gloss = 1.; }
      float w = length(vec2(q.x, q.y - .2));
      if(q.z > 0. && w < .15){ base = vec3(.7, .73, .76); gloss = 1.; if(w < .108){ base = mix(vec3(.03, .16, .24), vec3(.45, .85, 1.), smoothstep(-.1, .12, q.y - .2 + q.x * .5)); gloss = 1.6; } }
      base *= 1. - .22 * (1. - smoothstep(.0, .012, abs(q.y - .02)));
    }
    float dif = max(0., dot(n, L)), back = max(0., dot(n, normalize(vec3(-L.x, L.y * .3, -L.z))));
    col = base * base * (1.75 * dif + .13 + uGlow * .35 * back);
    col += base * vec3(1., .45, .12) * uThrust * smoothstep(-.1, -.8, q.y) * 1.1 * (.35 + .65 * max(0., -n.y));
    col += gloss * (pow(max(0., dot(reflect(-L, n), V)), 40.) * .9 + pow(1. - max(0., dot(n, V)), 4.) * .22 * (uGlow + .4));
    col = sqrt(clamp(col / (1. + col * .22), 0., 1.));
  }
  // exhaust: glowing gas behind the nozzle
  vec3 fire = vec3(0.); float len = .3 + 1.15 * uThrust, stop = cover > .5 ? bt : 4.6;
  if(uThrust > .01) for(int i = 0; i < 22; i++){
    float tt = .3 + float(i) * .195 + hash(vec3(gl_FragCoord.xy, 2.)) * .19; if(tt > stop) break;
    vec3 q = ro + rd * tt; float k = (-.64 - q.y) / len; if(k < 0. || k > 1.) continue;
    float w = .055 + .1 * sin(3.14159 * min(1., k * 1.25 + .28)), r = length(q.xz);
    float d = exp(-r * r / (w * w)) * (1. - k) * (.55 + .9 * noise(vec3(q.x * 9., q.y * 6. + uTime * 17., q.z * 9.)));
    fire += d * mix(vec3(1., .93, .72), mix(vec3(1., .5, .1), vec3(.95, .16, .06), smoothstep(.35, .9, k)), smoothstep(.0, .35, k));
  }
  fire *= uThrust * .75; fire = fire / (1. + fire * .35);
  float fa = clamp(max(fire.r, max(fire.g, fire.b)), 0., 1.);
  outColor = vec4(min(col * cover + fire, vec3(1.)), max(cover, fa)) * uAlpha;
}`;

// ---------- the alien ship: silver saucer, glass dome, pilot. +y is up, the rim is at radius 1 ----------
const SAUCER = `#version 300 es
precision highp float;
in vec2 p;
out vec4 outColor;
uniform float uRad, uTime, uHead, uPitch, uRoll, uThrust, uAlpha;
uniform vec3 uLight, uGlow;
${ROT}
vec2 model(vec3 q){
  float r = length(q.xz);
  vec2 res = vec2(max(length(vec2(r, q.y + 2.163)), length(vec2(r, q.y - 2.163))) - 2.36, 1.);
  float d = length(vec2(r - .94, q.y)) - .05; if(d < res.x) res = vec2(d, 2.);
  d = length(vec2(r - .43, q.y - .17)) - .045; if(d < res.x) res = vec2(d, 2.);
  d = length(q - vec3(0., .17, 0.)) - .41; if(d < res.x) res = vec2(d, 3.);
  d = length(vec2(max(r - .26, 0.), q.y + .2)) - .05; if(d < res.x) res = vec2(d, 4.);
  return res;
}
float blob(vec3 o, vec3 d, vec3 c, vec3 r){ o = (o - c) / r; d /= r; float a = dot(d, d), b = dot(o, d), h = b * b - a * (dot(o, o) - 1.); return h < 0. ? -1. : (-b - sqrt(h)) / a; }
void main(){
  mat3 M = transpose(rz(uHead) * rx(uPitch));
  vec3 ro = M * vec3(p, 2.4), rd = M * vec3(0., 0., -1.), L = M * normalize(uLight);
  float t = .6, best = 9., bt = 0.;
  for(int i = 0; i < 56; i++){
    float d = model(ro + rd * t).x;
    if(d < best){ best = d; bt = t; }
    if(d < .0015 || t > 4.2) break;
    t += d;
  }
  float cover = clamp(1.2 - best * uRad, 0., 1.); vec3 col = vec3(0.), lime = vec3(.45, 1., .35);
  if(cover > 0.){
    vec3 q = ro + rd * bt, n = vec3(0.), V = -rd; float m = model(q).y, r = length(q.xz);
    for(int i = 0; i < 4; i++){ vec3 e = i == 0 ? vec3(1., -1., -1.) : i == 1 ? vec3(-1., -1., 1.) : i == 2 ? vec3(-1., 1., -1.) : vec3(1.); n += e * model(q + e * .004).x; }
    n = normalize(n);
    float dif = max(0., dot(n, L)), fres = pow(1. - max(0., dot(n, V)), 3.), spec = pow(max(0., dot(reflect(-L, n), V)), 50.);
    if(m > 3.5) col = mix(vec3(.25, .8, .3), vec3(.9, 1., .8), smoothstep(.3, .0, r)) * (.5 + 1.5 * uThrust);
    else if(m > 2.5){ // look through the glass at the pilot
      col = mix(vec3(.01, .05, .06), vec3(.05, .22, .2), smoothstep(.1, .6, q.y));
      vec3 hc = vec3(0., .33 + .012 * sin(uTime * 2.3), 0.), hr = vec3(.19, .17, .16), sk = vec3(.42, .85, .25), g; float k = blob(q, rd, vec3(0., .06, 0.), vec3(.2, .16, .13));
      if(k > 0.){ g = normalize((q + rd * k - vec3(0., .06, 0.)) / vec3(.2, .16, .13)); col = sk * sk * (.12 + .7 * max(0., dot(g, L))); }
      k = blob(q, rd, hc, hr);
      if(k > 0.){
        g = (q + rd * k - hc) / hr; col = sk * sk * (.2 + 1.1 * max(0., dot(g, L)) + .3 * pow(1. - max(0., dot(g, V)), 2.));
        vec2 e = vec2(abs(g.x) - .42, g.y + .08); e = vec2(e.x * .86 + e.y * -.5, e.x * .5 + e.y * .86);
        if(g.z > 0.){ float eye = length(e / vec2(.2, .34)); col = mix(col, vec3(.004, .008, .012), smoothstep(1.06, .92, eye)); col += smoothstep(.09, .05, length(vec2(abs(g.x) - .38, g.y - .06))) * .9; }
      }
      col = mix(col, vec3(.5, .8, .85), .1 + .55 * fres) + spec * 1.6;
    } else {
      float a = atan(q.z, q.x) + uRoll, y = reflect(rd, n).y;
      vec3 base = vec3(.6, .66, .74);
      if(m < 1.5) base *= 1. - .3 * smoothstep(.02, .0, abs(fract(a * 12. / 6.2832) - .5) * .52 * r) - .25 * smoothstep(.012, .004, abs(r - .6));
      col = base * base * (1.5 * dif + .16) + mix(vec3(.02, .03, .05), vec3(.32, .36, .5) + uGlow * .25, smoothstep(-.3, .9, y)) * .45;
      col += spec * .9 + fres * (uGlow + .4) * .35;
      if(q.y < 0.) col += lime * .35 * uThrust * smoothstep(1., .2, r);
      float cell = a * 14. / 6.2832, id = floor(cell), d = length(vec2((fract(cell) - .5) * .4488 * r, r - .76));
      vec3 lamp = mod(id, 2.) < .5 ? lime : vec3(1., .3, .85); float lit = .3 + .9 * pow(.5 + .5 * sin(uTime * 5. - id * .898), 2.);
      if(m < 1.5) col = mix(col, lamp * lit * 2.2, smoothstep(.06, .045, d)) + lamp * lit * exp(-d * d * 150.) * .55;
    }
    col = sqrt(clamp(col / (1. + col * .22), 0., 1.));
  }
  vec3 halo = lime * exp(-max(best, 0.) * 8.) * (.15 + .45 * uThrust) * smoothstep(1.5, 1.2, length(p)) * (1. - cover);
  outColor = vec4(min(col * cover + halo, vec3(1.)), max(cover, halo.g)) * uAlpha;
}`;

// ---------- the space cow: spotted, floating, in a glass helmet. Faces +x ----------
const COW = `#version 300 es
precision highp float;
#define OCT 2
in vec2 p;
out vec4 outColor;
uniform float uRad, uSeed, uHead, uPitch, uRoll, uAlpha;
uniform vec3 uLight, uGlow;
${NOISE}
${ROT}
float egg(vec3 q, vec3 r){ float a = length(q / r); return a * (a - 1.) / length(q / (r * r)); }
float rod(vec3 q, vec3 a, vec3 b, float r){ vec3 u = q - a, v = b - a; return length(u - v * clamp(dot(u, v) / dot(v, v), 0., 1.)) - r; }
vec2 model(vec3 q){
  vec3 m = vec3(q.xy, abs(q.z)), l = vec3(abs(q.x + .03), m.yz); vec2 res = vec2(egg(q, vec3(.45, .29, .27)), 1.); float d;
  d = egg(q - vec3(.5, .22, 0.), vec3(.17, .18, .15)); d = min(d, rod(q, vec3(.3, .1, 0.), vec3(.48, .2, 0.), .13)); if(d < res.x) res = vec2(d, 1.);
  d = egg(q - vec3(.64, .15, 0.), vec3(.1, .085, .12)); if(d < res.x) res = vec2(d, 2.);
  d = min(egg(m - vec3(-.14, -.26, .0), vec3(.13, .1, .1)), length(m - vec3(-.14, -.36, .04)) - .025); if(d < res.x) res = vec2(d, 2.);
  d = egg(m - vec3(.45, .3, .18), vec3(.05, .035, .09)); if(d < res.x) res = vec2(d, 3.);
  d = rod(m, vec3(.47, .36, .07), vec3(.48, .45, .1), .022); if(d < res.x) res = vec2(d, 4.);
  d = rod(l, vec3(.25, -.15, .14), vec3(.32, -.46, .16), .065); if(d < res.x) res = vec2(d, q.y < -.42 ? 3. : 1.);
  d = rod(q, vec3(-.42, .1, 0.), vec3(-.6, -.12, 0.), .02); if(d < res.x) res = vec2(d, 1.);
  d = length(q - vec3(-.61, -.15, 0.)) - .05; if(d < res.x) res = vec2(d, 3.);
  return res;
}
void main(){
  mat3 M = transpose(rz(uHead) * rx(uPitch) * ry(uRoll));
  vec3 ro = M * vec3(p, 2.4), rd = M * vec3(0., 0., -1.), L = M * normalize(uLight), V = -rd;
  float t = 1.2, best = 9., bt = 0.;
  for(int i = 0; i < 56; i++){ float d = model(ro + rd * t).x; if(d < best){ best = d; bt = t; } if(d < .002 || t > 3.6) break; t += d * .9; }
  float cover = clamp(1.2 - best * uRad, 0., 1.); vec3 col = vec3(0.);
  if(cover > 0.){
    vec3 q = ro + rd * bt, n = vec3(0.); float m = model(q).y;
    for(int i = 0; i < 4; i++){ vec3 e = i == 0 ? vec3(1., -1., -1.) : i == 1 ? vec3(-1., -1., 1.) : i == 2 ? vec3(-1., 1., -1.) : vec3(1.); n += e * model(q + e * .004).x; }
    n = normalize(n);
    vec3 base = vec3(.96, .94, .9), ink = vec3(.09, .08, .1);
    if(m > 3.5) base = vec3(.85, .74, .55); else if(m > 2.5) base = ink; else if(m > 1.5) base = vec3(.96, .58, .62);
    else base = mix(base, ink, smoothstep(.55, .58, noise(q * 4.2 + 3.7)));
    vec2 eye = vec2(length((q - vec3(.615, .27, .1 * sign(q.z))) * vec3(1., .8, 1.)), length(q - vec3(.64, .295, .11 * sign(q.z))));
    if(m < 1.5) base = mix(base, vec3(1.), smoothstep(.062, .055, eye.x)); if(m < 1.5) base = mix(base, vec3(.02), smoothstep(.04, .034, eye.x));
    if(m > 1.5 && m < 2.5 && q.x > .5) base = mix(base, vec3(.45, .18, .22), smoothstep(.026, .02, length(vec2(q.y - .17, abs(q.z) - .045))) * step(.68, q.x));
    float dif = max(0., dot(n, L)), rim = pow(1. - max(0., dot(n, V)), 3.);
    col = base * base * (1.5 * dif + .22) + rim * (uGlow * .5 + .1) + pow(max(0., dot(reflect(-L, n), V)), 24.) * .18;
    col += smoothstep(.016, .01, eye.y) * step(m, 1.5);
    col = sqrt(clamp(col / (1. + col * .22), 0., 1.));
  }
  // helmet
  vec3 o = ro - vec3(.54, .24, 0.); float b = dot(o, rd), h = b * b - dot(o, o) + .115, ga = 0.; vec3 glass = vec3(0.);
  if(h > 0.){ vec3 n = normalize(o + rd * (-b - sqrt(h))); float f = pow(1. - max(0., dot(n, V)), 2.5); ga = (.1 + .6 * f) * smoothstep(0., .02, h); glass = vec3(.6, .85, 1.) * ga + pow(max(0., dot(reflect(-L, n), V)), 60.) * 1.2; }
  float a = max(cover, clamp(max(ga, glass.r), 0., 1.));
  outColor = vec4(min(col * cover * (1. - ga * .5) + glass, vec3(1.)), a) * uAlpha;
}`;

// ---------- mirror ball ----------
const BALL = `#version 300 es
precision highp float;
#define OCT 2
in vec2 p;
out vec4 outColor;
uniform float uRad, uSeed, uTime, uAlpha, uBeat;
uniform vec3 uGlow;
${NOISE}
${ROT}
void main(){
  float r = length(p), cover = clamp((1. - r) * uRad + .5, 0., 1.); vec3 col = vec3(0.);
  if(cover > 0.){
    vec3 n = vec3(p, sqrt(max(0., 1. - r * r))), q = ry(uTime * .7) * rx(-.25) * n;
    float rows = 15., lat = asin(clamp(q.y, -1., 1.)) / 3.14159 * rows, row = floor(lat) + .5, cl = cos(row / rows * 3.14159), num = max(3., floor(cl * rows * 2.)), lon = atan(q.z, q.x) / 6.28318 * num, id = floor(lon) + .5;
    vec2 e = abs(vec2(fract(lat), fract(lon)) - .5); float gap = smoothstep(.5, .43, max(e.x, e.y));
    float la = row / rows * 3.14159, lo = id / num * 6.28318; vec3 tn = transpose(ry(uTime * .7) * rx(-.25)) * vec3(cos(la) * cos(lo), sin(la), cos(la) * sin(lo));
    vec3 R = reflect(vec3(0., 0., -1.), tn); float k = hash(vec3(row, id, 3.)), sky = noise(R * 3. + vec3(0., uTime * .4, 0.));
    vec3 hue = .5 + .5 * cos(6.28318 * (sky + k * .35 + uTime * .12) + vec3(0., 2.1, 4.2));
    col = mix(vec3(.16, .18, .24), hue, .55) * (.35 + 1.1 * smoothstep(.3, .8, sky)) + uGlow * .15;
    col += pow(max(0., dot(R, normalize(vec3(-.5, .6, .65)))), 14.) * 1.6 + step(.93, fract(k * 7. + uTime * .45)) * .9;
    col *= gap * (.55 + .45 * n.z) * (.85 + .4 * uBeat); col = sqrt(clamp(col / (1. + col * .2), 0., 1.));
  }
  float halo = exp(-max(r - 1., 0.) * 5.) * (.22 + .4 * uBeat) * smoothstep(1.7, 1.2, r) * (1. - cover);
  float star = exp(-abs(p.x + .42) * 26.) * exp(-abs(p.y - .5) * 3.4) + exp(-abs(p.y - .5) * 26.) * exp(-abs(p.x + .42) * 3.4);
  col = col * cover + (uGlow * .6 + .4) * halo + star * (.35 + .65 * uBeat) * smoothstep(1.7, 1.1, r);
  outColor = vec4(min(col, vec3(1.)), clamp(max(cover, max(col.r, max(col.g, col.b))), 0., 1.)) * uAlpha;
}`;

// ---------- inside the wormhole ----------
const TUNNEL = `#version 300 es
precision highp float;
#define OCT 3
in vec2 p;
out vec4 outColor;
uniform float uSeed, uTime, uAlpha;
${NOISE}
void main(){
  vec2 q = p - vec2(sin(uTime * 1.7), cos(uTime * 1.3)) * .07 * (1. - length(p)); float r = length(q) + .002, z = .32 / r + uTime * 2.6, a = atan(q.y, q.x) + z * .32 + uTime * .5;
  vec2 c = vec2(cos(a), sin(a)); float cloud = fbm(vec3(c * 1.6, z * .9)), lines = pow(noise(vec3(c * 8., z * .35)), 3.), hoop = pow(.5 + .5 * sin(z * 3.2), 6.);
  vec3 col = mix(vec3(.10, .02, .30), vec3(.95, .18, .55), smoothstep(.3, .7, cloud)); col = mix(col, vec3(.10, .65, .95), smoothstep(.45, .85, noise(vec3(c * 1.2 + 4., z * .5))));
  col = col * (.35 + cloud) + vec3(1., .75, .4) * lines * 1.1 + vec3(.5, .8, 1.) * hoop * .18;
  col *= smoothstep(.0, .28, r) * (1.15 - .5 * r); col += vec3(1., .93, .85) * exp(-r * 8.) * 1.5;
  outColor = vec4(min(col / (1. + col * .25), vec3(1.)), 1.) * uAlpha;
}`;

// ---------- black hole: light bent around a dark disc, with a hot ring of gas ----------
const HOLE = `#version 300 es
precision highp float;
#define OCT 4
in vec2 p;
out vec4 outColor;
uniform float uTime, uSeed, uAlpha;
uniform vec3 c1, c2;
${NOISE}
${ROT}
void main(){
  float b = length(p), rs = .385;
  mat3 M = transpose(rz(-.32) * rx(.30));
  vec3 x = M * vec3(p, 6.), v = M * vec3(0., 0., -1.);
  vec3 hv = cross(x, v); float h2 = dot(hv, hv), a = 0.; vec3 col = vec3(0.); bool gone = false;
  for(int i = 0; i < 90; i++){
    float r = length(x); if(r < rs){ gone = true; break; } if(r > 6.6 && dot(x, v) > 0.) break;
    float dt = clamp(r * .11, .03, .42); vec3 y = x;
    v += -1.5 * rs * h2 * x / (r * r * r * r * r) * dt; x += v * dt;
    if(y.y * x.y < 0.){
      vec3 c = mix(y, x, y.y / (y.y - x.y)); float d = length(c.xz);
      if(d > 1.02 && d < 3.7){
        float an = atan(c.z, c.x) - uTime * 1.5 / pow(d, 1.5), k = (d - 1.02) / 2.68;
        float swirl = noise(vec3(cos(an) * 2.2, sin(an) * 2.2, d * 4.5)) * .6 + noise(vec3(cos(an) * 5., sin(an) * 5., d * 13.)) * .5;
        float glow = pow(1. - k, 1.7) * smoothstep(0., .06, k) * (.35 + 1.1 * swirl);
        vec3 dir = normalize(vec3(-c.z, 0., c.x)); float beam = pow(1. + .62 * dot(dir, M * vec3(-1., 0., 0.)), 2.2);   // the side moving toward us is brighter
        vec3 hot = mix(vec3(1., .96, .9), mix(vec3(1., .62, .28), c1, smoothstep(.25, .9, k) * .75), smoothstep(.0, .32, k));
        float o = clamp(glow * 1.15, 0., 1.);
        col += (1. - a) * hot * glow * beam * 1.5; a += (1. - a) * o * .85;
      }
    }
  }
  if(gone) a = 1.;
  float ring = exp(-pow((b - 1.035) / .035, 2.)) * .75; col += vec3(1., .88, .74) * ring;
  float fade = 1. - smoothstep(3.2, 4.1, b);
  col = col / (1. + col * .3) * fade; a = clamp(max(a * fade, max(col.r, max(col.g, col.b))), 0., 1.);
  outColor = vec4(min(col, vec3(a)), a) * uAlpha;
}`;

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = parseInt(m ? m[1] : 'cccccc', 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// Returns the renderer, or null when WebGL 2 is missing.
function createPlanetRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  let body, bakes, dust, extra, fbo, maps, jobs, sharp;
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  // Programs compile in the background; ready() says when one can be used without stalling the page.
  function program(vert, frag) {
    const prog = gl.createProgram(), shaders = [];
    gl.bindAttribLocation(prog, 0, 'a');
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh); shaders.push(sh);
    }
    gl.linkProgram(prog);
    const p = { prog, ok: false, failed: false, u: new Proxy({}, { get: (t, k) => t[k] ?? (t[k] = gl.getUniformLocation(prog, k)) }) };
    p.ready = () => {
      if (p.ok || p.failed) return p.ok;
      if (parallel && !gl.getProgramParameter(prog, parallel.COMPLETION_STATUS_KHR)) return false;
      p.ok = gl.getProgramParameter(prog, gl.LINK_STATUS);
      if (!p.ok && !gl.isContextLost()) { p.failed = true; console.error(shaders.map(x => gl.getShaderInfoLog(x)).join('\n') || gl.getProgramInfoLog(prog)); }
      return p.ok;
    };
    return p;
  }
  function setup() {
    body = program(QUAD, BODY); bakes = {}; dust = program(FULL, DUST); extra = { ship: program(QUAD, SHIP), ufo: program(QUAD, SAUCER), hole: program(QUAD, HOLE), cow: program(QUAD, COW), ball: program(QUAD, BALL), tunnel: program(QUAD, TUNNEL) };
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    fbo = gl.createFramebuffer(); maps = new Map(); jobs = []; sharp = [];
    blank = makeMap(1);
  }
  let blank;
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  function makeMap(size) {
    const levels = Math.floor(Math.log2(size)) + 1;
    const tex = [0, 1].map(() => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
      gl.texStorage2D(gl.TEXTURE_CUBE_MAP, levels, gl.RGBA8, size, size);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (aniso) gl.texParameterf(gl.TEXTURE_CUBE_MAP, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      return t;
    });
    return { tex, size, ready: false };
  }
  const freeMap = m => m.tex.forEach(t => gl.deleteTexture(t));

  // Bakes are cut into strips and done a little per frame, so flights stay smooth.
  function request(b, size, urgent) {
    bakes[b.style] ??= program(FULL, bakeShader(SURFACES[b.style]));
    const map = makeMap(size), strips = Math.max(1, Math.round(size / 128)), list = [];
    for (let face = 0; face < 6; face++) for (let i = 0; i < strips; i++) list.push({ b, map, face, y: Math.floor(i * size / strips), h: Math.ceil(size / strips), last: face === 5 && i === strips - 1 });
    urgent ? jobs.unshift(...list) : jobs.push(...list);
    return map;
  }
  function runJob({ b, map, face, y, h, last }) {
    if (map.dead) return;
    const { u, prog } = bakes[b.style];
    gl.useProgram(prog); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    map.tex.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, t, 0));
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.viewport(0, 0, map.size, map.size); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y, map.size, h);
    gl.uniform1i(u.uFace, face); gl.uniform1f(u.uSeed, b.seed); gl.uniform1f(u.uTexel, 2 / map.size);
    for (let i = 0; i < 4; i++) gl.uniform3fv(u['c' + (i + 1)], b.colors[i] || b.colors[0]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (last) { for (const t of map.tex) { gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); } map.ready = true; }
  }
  try { setup(); } catch (e) { console.error(e); return null; }
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', setup);

  return {
    prepare(planets) { for (const b of planets) if (!maps.has(b.key)) maps.set(b.key, { low: request(b, 192) }); },
    // Full-detail surface for the planet being visited. Keeps the last three.
    sharpen(b, size) {
      const m = maps.get(b.key); if (!m || m.high) return;
      m.high = request(b, size, true); sharp.push(m);
      if (sharp.length > 3) { const old = sharp.shift(); old.high.dead = true; freeMap(old.high); old.high = null; }
    },
    busy: () => jobs.length || !body.ok,
    failed: () => body.failed,
    artReady: () => dust.ready(),
    paint(kind, w, h, colors, seed) { // returns a 2D canvas
      const c = document.createElement('canvas'), k = Math.min(1, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) / Math.max(w, h));
      const keep = [canvas.width, canvas.height];
      canvas.width = c.width = Math.round(w * k); canvas.height = c.height = Math.round(h * k);
      gl.useProgram(dust.prog); gl.disable(gl.BLEND); gl.viewport(0, 0, c.width, c.height);
      gl.uniform1i(dust.u.uKind, kind); gl.uniform1f(dust.u.uSeed, seed); gl.uniform1f(dust.u.uAspect, w / h);
      for (let i = 0; i < 3; i++) gl.uniform3fv(dust.u['c' + (i + 1)], colors[i % colors.length]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      c.getContext('2d').drawImage(canvas, 0, 0);
      [canvas.width, canvas.height] = keep;
      return c;
    },
    begin(time) {
      for (let i = 0, work = 0; i < jobs.length && work < 9e4;) {
        if (!bakes[jobs[i].b.style].ready()) { i++; continue; }
        const [job] = jobs.splice(i, 1); runJob(job); work += job.map.size * job.h;
      }
      if (!body.ready()) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(body.prog); gl.enable(gl.BLEND);
      const u = body.u;
      gl.uniform2f(u.uRes, canvas.width, canvas.height); gl.uniform1f(u.uTime, time);
      gl.uniform1i(u.uCol, 0); gl.uniform1i(u.uNor, 1);
    },
    // Extra objects with a shader of their own. Returns false until it has compiled.
    special(kind, b, ext, set) {
      const p = extra[kind]; if (!p.ready()) return false;
      const { u } = p; gl.useProgram(p.prog);
      gl.uniform2f(u.uRes, canvas.width, canvas.height); gl.uniform2f(u.uPos, b.x, b.y);
      gl.uniform1f(u.uRad, b.r); gl.uniform1f(u.uExt, ext); gl.uniform1f(u.uSeed, 1);
      for (const k in set) set[k].length ? gl.uniform3fv(u[k], set[k]) : gl.uniform1f(u[k], set[k]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (body.ok) gl.useProgram(body.prog);
      return true;
    },
    draw(b) { // x, y, r in device pixels
      if (!body.ok) return;
      const u = body.u, sun = b.style === 'sun', ext = sun ? 3 : b.rings ? 2.15 : 1.2;
      if (b.x + b.r * ext < 0 || b.y + b.r * ext < 0 || b.x - b.r * ext > canvas.width || b.y - b.r * ext > canvas.height) return;
      const m = maps.get(b.key), map = m?.high?.ready ? m.high : m?.low?.ready ? m.low : null;
      for (let i = 0; i < 2; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_CUBE_MAP, (map || blank).tex[i]); }
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform2f(u.uPos, b.x, b.y); gl.uniform1f(u.uRad, b.r); gl.uniform1f(u.uExt, ext);
      gl.uniform1i(u.uSun, sun ? 1 : 0); gl.uniform1f(u.uReady, map ? 1 : 0);
      gl.uniform1f(u.uSeed, b.seed); gl.uniform1f(u.uSpin, b.spin || 0); gl.uniform1f(u.uTilt, b.tilt || 0);
      gl.uniform1f(u.uRings, b.rings ? 1 : 0); gl.uniform1f(u.uAlpha, b.alpha ?? 1);
      gl.uniform1f(u.uShine, SHINE[b.style] ?? .15); gl.uniform1f(u.uLump, LUMPS[b.style] ?? 0);
      gl.uniform3fv(u.uLight, b.light || [0, 0, 1]); gl.uniform3fv(u.uGlow, b.glow || [0, 0, 0]);
      gl.uniform3fv(u.c1, b.colors[0]); gl.uniform3fv(u.c3, b.colors[2] || b.colors[0]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
