// The 3D broccoli and its scans: materials, bones and the model itself.
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import broccoliModel from '../../assets/home/broccoli.glb?url';
import skeletonModel from '../../assets/home/skeleton.glb?url';
import nervesModel from '../../assets/home/nerves.glb?url';
import heartModel from '../../assets/home/heart.glb?url';
import lungsModel from '../../assets/home/lungs.glb?url';
import filmModel from '../../assets/home/film.glb?url';
import filmFrame from '../../assets/home/film-frame.webp?url';
import circuitModel from '../../assets/home/circuit.glb?url';
import digestionModel from '../../assets/home/digestion.glb?url';

const V = (x, y, z) => new T.Vector3(x, y, z);
const floorShadow = (y, w) => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(20,35,20,.42)'); g.addColorStop(.45, 'rgba(20,35,20,.2)'); g.addColorStop(1, 'rgba(20,35,20,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const m = new T.Mesh(new T.PlaneGeometry(w, w), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = y; return m;
};

// Each view is drawn only between two heights on the screen, so one can sweep in over another.
export const views = Object.fromEntries(['skin', 'xray', 'nerves', 'heart', 'lungs', 'digestion', 'muscle', 'circuit', 'film', 'fossil'].map(v => [v, { uSpan: { value: new T.Vector2(0, v === 'skin' ? 1e6 : 0) }, group: new T.Group() }]));
const SPAN = 'uniform vec2 uSpan;', CUT = 'if (gl_FragCoord.y < uSpan.x || gl_FragCoord.y >= uSpan.y) discard;';
// How wide the ink line is, as a share of the canvas.
export const ink = { uPx: { value: new T.Vector2(1, 1) } };
// Paint and light are worked out for every pixel instead of being blended between
// the model's corners, so every edge is one pixel soft at any zoom.
const PAINT = {
  Stalk: {
    vary: 'varying vec4 vAcross; varying vec2 vAlong;', pass: 'attribute vec4 _across; attribute vec2 _along;', set: 'vAcross = _across; vAlong = _along;',
    // [groove, from, to, half width]: heights are in the drawing's own units, downwards
    color: `
      vec4 across = vAcross * 60.; float y = vAlong.x * 512., ink = min(min(groove(across.x, y, 240., 397.), groove(across.y, y, 240., 376.)), groove(across.y, y, 400., 474.));
      float faint = min(groove(across.z, y, 240., 382.), groove(across.w, y, 251., 431.));
      float stripe = smoothstep(.5, .37, vAlong.y * 3.14159) * smoothstep(260., 302., y) * smoothstep(494., 484., y);
      vec3 paint = mix(LIME, LEMON, crisp(stripe - .5));
      paint = mix(paint, mix(LIME, INK, .54), crisp(5.5 - faint));
      paint = mix(paint, INK, crisp(5.6 - ink));`,
  },
  // The head and its ears. The hollow of each ear gets a soft shadow, darkest under the tip and
  // fading into the head, laid over where the model really dips in. In the drawing's own units.
  Head: {
    vary: 'varying float vUnder; varying vec4 vEar;', pass: 'attribute float _under;',
    set: 'vUnder = _under; vEar = vec4(position.xy * vec2(1., -1.) / .007669322 + vec2(247.5007, 261.48485), position.z, normal.z);',
    color: `
      vec3 paint = mix(LEAF, SHADE, crisp(vUnder));
      float hollow = vEar.x < 247. ? tri(vEar.xy, vec2(110., 53.), vec2(99., 96.), vec2(146., 80.)) - 6. : tri(vEar.xy, vec2(386., 56.), vec2(357., 75.), vec2(395., 90.)) - 6.;
      float front = step(.5, vEar.z) * step(0., vEar.w);
      paint = mix(paint, EAR, .8 * smoothstep(6., -8., hollow) * smoothstep(106., 62., vEar.y) * front);
      calm = smoothstep(34., 14., hollow) * front; // no shadow edges beside the hollow: they'd read as a second one`,
  },
};
const glsl = hex => { const c = new T.Color(hex); return `vec3(${[c.r, c.g, c.b].map(v => v.toFixed(5))})`; };
const CRISP = `
  #define LEAF ${glsl('#267a00')}\n #define SHADE ${glsl('#174900')}\n #define LIME ${glsl('#5cc10d')}\n #define LEMON ${glsl('#d6f957')}\n #define INK ${glsl('#0a0d08')}\n #define EAR ${glsl('#133e00')}
  float crisp(float d) { return clamp(d / max(fwidth(d), 1e-6) + .5, 0., 1.); }
  float groove(float across, float y, float from, float to) { return length(vec2(across, max(0., max(from - y, y - to)))); }
  float side(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
  float turn(vec2 p, vec2 a, vec2 b) { return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x); }
  float tri(vec2 p, vec2 a, vec2 b, vec2 c) { // distance to a triangle, negative inside
    float d = min(side(p, a, b), min(side(p, b, c), side(p, c, a))), u = turn(p, a, b), v = turn(p, b, c), w = turn(p, c, a);
    return (u < 0. && v < 0. && w < 0.) || (u > 0. && v > 0. && w > 0.) ? -d : d;
  }`;
const toon = part => {
  const m = new T.MeshToonMaterial(), { vary, pass, set, color } = PAINT[part];
  m.onBeforeCompile = sh => {
    sh.uniforms.uSpan = views.skin.uSpan;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + vary + pass)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n ${set}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n float calm = 0.; ${vary}\n${SPAN}\n${CRISP}`)
      .replace('#include <color_fragment>', `${CUT}\n${color}\n diffuseColor.rgb = paint;`)
      .replace('#include <gradientmap_pars_fragment>', 'vec3 getGradientIrradiance(vec3 n, vec3 l) { float d = dot(n, l) + calm; return vec3(.41 + .295 * crisp(d + .333) + .295 * crisp(d - .333)); }');
  };
  m.customProgramCacheKey = () => part;
  return m;
};
// The ink line is the same shape again, pushed out by a fixed number of pixels and seen from behind.
// back: how far behind its shape a line sits. Shapes that pass close to each other need 0, or a line slips behind its neighbor.
// It shrinks with distance, because on phones the broccoli is drawn farther away and depths there are packed closer together.
// ears: thicker round the ears, as in the icon. Only for a line drawn under everything else, so it shows just round the
// silhouette and never breaks up where the head hides part of an ear.
// meal: the line swells along with what travels through the gut (MEAL).
const inkLine = (color = '#0a0d08', width = 1, view, under = false, back = .0012, ears = under, meal = false) => {
  const m = new T.MeshBasicMaterial({ color, side: T.BackSide, depthTest: !under, depthWrite: !under });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, ink, view && { uSpan: views[view].uSpan }, meal && { uTime: clock });
    if (view) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + SPAN).replace('#include <color_fragment>', '#include <color_fragment>\n' + CUT);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `uniform vec2 uPx;${meal ? ` uniform float uTime; attribute float _run; ${MEAL}` : ''}\n#include <common>`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n ${meal ? BULGE('transformed') : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n vec3 vn = normalize(normalMatrix * normal); float edge = length(vn.xy); gl_Position.xy += vn.xy / max(edge, .001) * smoothstep(.35, .8, edge) * uPx * ${width.toFixed(2)}${ears ? ' * (1. + 1.1 * max(smoothstep(.56, .26, distance(position, vec3(-1.016, 1.468, .66))), smoothstep(.52, .24, distance(position, vec3(1.02, 1.468, .66)))))' : ''} * gl_Position.w; gl_Position.z += ${back.toFixed(5)} * min(1., 64. / (gl_Position.w * gl_Position.w)) * gl_Position.w;`);
  };
  m.customProgramCacheKey = () => `ink${width}${view}${back}${ears}${meal}`;
  return m;
};
// What you see inside: a back wall, bones, and a thin glassy skin in front.
const LOOK = {
  xray: { wall: ['#1d4d78', '#2c6494'], glass: '#a9def7', bone: ['#c3deef', '#f7fcff'], line: '#5fa3cf', hole: '#234d78' },
  nerves: { wall: ['#3f4499', '#5157b3'], glass: '#a9b2f5', line: '#3a3f92' },
  heart: { wall: ['#ffd3cd', '#ffe8e2'], glass: '#fffaf6', line: '#e0696d' },
  lungs: { wall: ['#bfe6d4', '#dff5ea'], glass: '#ffffff', line: '#cf6f85' },
  digestion: { wall: ['#fbe3bd', '#fff3de'], glass: '#ffffff', line: '#cd6876' },
  film: { wall: ['#b4d8e8', '#def0f7'], glass: '#f4fcff', line: '#2b303b' },
  fossil: { wall: ['#c4aa7c', '#dcc79f'], glass: '#fff3d6', bone: ['#e2cfa6', '#fdf6e4'], line: '#a98f61', hole: '#866c43' },
};
export const clock = { value: 0 }; // seconds, for the scans that move
// What travels through the gut: 1 in the middle of a bite, 0 away from it. s: how far along the gut, in the drawing's units (it is 2916 long).
// Four bites are on their way at a time. They fade in after the stomach and fade out at the end.
const MEAL = 'float meal(float s) { float d = (fract(s / 729. - uTime * .06) - .5) * 729.; return exp(-d * d / 620.) * smoothstep(20., 80., s) * smoothstep(2916., 2850., s); }';
const BULGE = at => `${at} += normal * ${(2.2 * .0076693222).toFixed(5)} * meal(_run * 2916.);`;
const flat = (view, opts, frag, extra = {}) => new T.ShaderMaterial({
  ...opts, uniforms: { uSpan: views[view].uSpan, ...extra },
  vertexShader: `${frag.pose ? 'uniform vec2 uLook; uniform vec3 uEyes[2];' : ''} ${frag.run ? 'uniform float uTime; attribute float _run; varying float vRun;' : ''} ${frag.meal ? MEAL : ''} ${frag.base ? 'attribute vec3 _base;' : ''} ${frag.cut ? 'attribute vec2 _cut; varying vec2 vCut;' : ''} ${frag.join ? 'attribute float _join; varying float vJoin;' : ''} ${frag.film ? 'uniform float uTime; attribute vec2 _film; varying vec2 vFilm;' : ''} varying vec3 vN, vP; varying vec3 vE; varying float vNear; void main() { vN = normalMatrix * normal; vP = ${frag.base ? '_base' : 'position'}; ${frag.run ? 'vRun = _run * 2000.;' : ''} ${frag.cut ? 'vCut = _cut * 100.;' : ''} ${frag.join ? 'vJoin = _join * 100.;' : ''} ${frag.film ? 'vFilm = _film * vec2(2000., 1.);' : ''} vec3 at = position; ${frag.meal ? BULGE('at') : ''} ${frag.pose ?? ''} vec4 e = modelViewMatrix * vec4(at, 1.); vE = -e.xyz; vNear = e.z - modelViewMatrix[3].z; gl_Position = projectionMatrix * e; }`,
  fragmentShader: `${frag.run ? 'uniform float uTime; varying float vRun;' : ''} ${frag.cut ? 'varying vec2 vCut;' : ''} ${frag.join ? 'varying float vJoin;' : ''} ${frag.film ? 'varying vec2 vFilm;' : ''} varying vec3 vN, vP, vE; varying float vNear; ${SPAN}\n float crisp(float d) { return clamp(d / max(fwidth(d), 1e-6) + .5, 0., 1.); }\n ${frag.pre ?? ''}\n void main() { ${CUT} vec3 n = normalize(vN), e = normalize(vE); float sun = dot(n, normalize(vec3(-3.2, 4.7, 4.4))); ${frag.main}\n #include <colorspace_fragment>\n }`,
});
const SMILE = [[228.0,240.0],[228.2,245.5],[229.7,250.3],[232.3,254.4],[235.9,257.6],[240.0,260.0],[244.5,261.4],[249.3,261.8],[253.9,261.0],[258.2,259.1],[262.0,256.0],[265.1,251.7],[267.6,247.0],[269.8,242.5],[271.8,239.3],[274.0,238.0],[276.5,239.2],[279.3,242.4],[282.5,246.5],[286.1,250.6],[290.0,254.0],[294.3,255.8],[298.8,256.1],[303.4,255.1],[307.9,253.0],[312.0,250.0],[315.7,246.4],[318.7,242.4],[320.8,238.2],[322.0,234.0],[322.0,230.0]];
const DRAW = ([x, y]) => `vec2(${((x - 247.50070674) * .0076693222).toFixed(4)}, ${((261.48485377 - y) * .0076693222).toFixed(4)})`;
const bone = view => {
  const { bone: [dim, lit], hole } = LOOK[view];
  return flat(view, {}, {
    pre: `float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
      // The eye sockets as they were carved, in the drawing's units: they lean in towards the nose as they get deeper.
      float socket(vec3 q, float x, float y, float r) { q = q * vec3(1., -1., 1.) / .007669322 + vec3(247.5007, 261.48485, -5.98715);
        float t = smoothstep(0., 1., (113. - q.z) / 96.), u = q.x - x + sign(x - 260.) * 8. * t, z = min(q.z - 39., 0.);
        return (length(vec3(u, (q.y - y) * 1.055, z)) - r + 5. * t - 2.2) * .007669322; }`,
    main: `vec3 c = mix(${glsl(dim)}, ${glsl(lit)}, crisp(sun + .18));
      if (vP.z > -.35 && vP.y > -.3 && abs(vP.x) < 1.35) { // sockets, nose and smile, seen from the front
        vec2 p = vP.xy; float s = 9.; ${SMILE.slice(1).map((q, i) => `s = min(s, seg(p, ${DRAW(SMILE[i])}, ${DRAW(q)}));`).join(' ')}
        float h = min(socket(vP, 176., 196., 34.5), socket(vP, 361., 185., 33.));
        if (vP.z > .28) h = min(h, min(s - .026, length((p - ${DRAW([270, 201])}) / vec2(1.15, .85)) - .052));
        c = mix(c, ${glsl(hole)}, crisp(-h));
      }
      gl_FragColor = vec4(c, 1.);`,
  });
};

// Muscles are painted straight onto the skin, in the drawing's units: x right, y down, z towards you.
// Each pad has a middle and a root that its fibres fan out from.
const PADS = [
  [[200,75,89],[235,190,163]], [[312,70,61],[290,185,163]], [[112,128,124],[190,185,157]], [[402,122,118],[335,180,155]], [[58,215,56],[165,215,144]], [[446,200,50],[365,205,142]],
  [[104,272,114],[180,225,144]], [[182,280,120],[222,220,155]], [[262,290,130],[268,225,157]], [[340,278,112],[318,215,155]], [[404,250,87],[350,210,146]], [[104,46,106],[135,100,108]], [[392,44,101],[368,95,114]],
  [[196,84,-128],[250,205,-167]], [[318,80,-136],[275,205,-156]], [[104,160,-132],[230,200,-173]], [[420,150,-118],[300,196,-148]], [[112,240,-132],[225,205,-173]], [[410,226,-99],[305,200,-150]], [[200,262,-128],[245,200,-171]], [[330,254,-134],[285,200,-152]],
];
const GRIN = [[222.0,232.0],[221.8,237.1],[223.0,242.1],[225.2,246.6],[228.2,250.7],[232.0,254.0],[236.2,256.4],[240.8,257.8],[245.4,258.0],[249.8,256.8],[254.0,254.0],[257.7,249.7],[261.0,244.5],[264.1,239.6],[267.0,235.7],[270.0,234.0],[273.2,235.0],[276.5,238.0],[280.1,242.2],[283.9,246.5],[288.0,250.0],[292.4,251.9],[296.9,252.2],[301.4,251.1],[305.8,249.0],[310.0,246.0],[313.8,242.4],[317.0,238.3],[319.5,234.1],[321.2,229.9],[322.0,226.0]];
// The muscles stand out from the body: each is a soft pad, highest in its middle and lowest in the groove round it.
// swell() moves the mesh, and the paint below uses the same height to shade every pixel. Both measure s, the distance to the nearest groove.
const RISE = { head: [11, 36], stalk: [7, 17] }; // how high a pad gets, and how far from its groove it stops rising
const swell = (geometry, stalk) => {
  const g = geometry.clone(), P = g.attributes.position, N = g.attributes.normal, base = new Float32Array(P.count * 3), out = new Float32Array(P.count * 3), [high, wide] = RISE[stalk ? 'stalk' : 'head'];
  const far = new Float64Array(PADS.length), gaps = PADS.map(([m]) => PADS.map(([o]) => 8 * Math.hypot(m[0] - o[0], m[1] - o[1], m[2] - o[2])));
  const soft = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < P.count; i++) {
    const p = [P.getX(i), P.getY(i), P.getZ(i)], x = p[0] / .007669322 + 247.5007, y = -p[1] / .007669322 + 261.48485, z = p[2] / .007669322 - 5.98715; let s, k = 1;
    if (stalk) {
      const t = (y - 390) / 100, dx = x - (((-9.26 * t - 2.69) * t + 26.61) * t + 284.01), dz = z - ((-11.41 * t + 9.58) * t + 6.73) * t, turn = Math.atan2(dx, dz) / 6.28318 * 11 + .5, f = turn - Math.floor(turn);
      s = Math.min(f, 1 - f) * Math.hypot(dx, dz) * 6.28318 / 11; k = soft(296, 326, y) * soft(470, 440, y);
    } else {
      let near = 0, sum = 0; for (let j = 0; j < PADS.length; j++) { const m = PADS[j][0], a = x - m[0], b = y - m[1], c = z - m[2]; far[j] = a * a + b * b + c * c; if (far[j] < far[near]) near = j; }
      for (let j = 0; j < PADS.length; j++) if (j !== near) sum += Math.exp((far[near] - far[j]) / gaps[near][j]);
      s = -4 * Math.log(sum + 1e-6); if (near === 11 || near === 12) k = .3; // the ears keep their points
      if (z > -20) {
        const away = Math.max(0, 60 - z) * 2, face = (Math.hypot((x - 268) / 142, (y - 212) / 64) - 1) * 64 + away, e = Math.min(Math.hypot(x - 174, y - 203), Math.hypot(x - 367, y - 190)) - 44 + away;
        let lip = 1e6; for (let j = 0; j < GRIN.length; j++) { const a = x - GRIN[j][0], b = y - GRIN[j][1]; lip = Math.min(lip, a * a + b * b); } lip = Math.sqrt(lip) + away - 27;
        s = lip < 0 && e > 0 ? Math.min(-lip, e) : e < 0 ? -e : face < 0 ? Math.min(-face, e, lip) : Math.min(s, face, e, lip);
      }
    }
    const h = high * .007669322 * k * (1 - (1 - Math.max(0, Math.min(1, s / wide))) ** 2), n = [N.getX(i), N.getY(i), N.getZ(i)];
    for (let j = 0; j < 3; j++) { base[i * 3 + j] = p[j]; out[i * 3 + j] = p[j] + n[j] * h; }
  }
  g.setAttribute('position', new T.BufferAttribute(out, 3)); g.setAttribute('_base', new T.BufferAttribute(base, 3));
  return g;
};
// Lean each pixel's normal along the slope of the pads, then shade it: a dark groove, a soft shadow beside it, and a light side.
const SHADE = ([high, wide]) => `float dome = 1. - clamp(s / ${wide}., 0., 1.), h = tall * (${high}. * (1. - dome * dome) + ridge) * .007669322;
      vec3 px = dFdx(-vE), py = dFdy(-vE), r1 = cross(py, n), r2 = cross(n, px); float det = dot(px, r1);
      n = normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2)); sun = dot(n, normalize(vec3(-3.2, 4.7, 4.4)));
      c *= mix(vec3(.93, .80, .79), vec3(1.), soft(.0, .26, sun));
      c = mix(c, ${glsl('#f7a89c')}, .55 * tall * soft(.7, 1., sun));
      c = mix(c, ${glsl('#b5464a')}, .5 * soft(9., 1., s));
      c = mix(${glsl('#a03b42')}, c, crisp(s - 1.3));`;
const muscle = stalk => {
  const v3 = p => `vec3(${p.map(n => n.toFixed(1))})`, v2 = p => `vec2(${p.map(n => n.toFixed(1))})`, N = PADS.length;
  return flat('muscle', {}, {
    base: true, pre: `const float FAR = 1e3;
      float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
      float soft(float a, float b, float x) { return smoothstep(a, b, x); }`,
    main: `vec3 q = vP * vec3(1., -1., 1.) / .007669322 + vec3(247.5007, 261.48485, -5.98715), c, pale = ${glsl('#f0948a')}, ink = ${glsl('#8e2f38')};
      vec3 tone[3]; tone[0] = ${glsl('#d9615e')}; tone[1] = ${glsl('#e0706a')}; tone[2] = ${glsl('#d05355')};
      float s = FAR, line = 20., ridge = 0., tall = 1.;` + (stalk ? `
      float t = (q.y - 390.) / 100., cx = ((-9.26 * t - 2.69) * t + 26.61) * t + 284.01, cz = ((-11.41 * t + 9.58) * t + 6.73) * t, turn = atan(q.x - cx, q.z - cz) / 6.28318 * 11. + .5, id = floor(turn), f = fract(turn);
      float wide = length(vec2(q.x - cx, q.z - cz)) * 6.28318 / 11.;
      s = min(f, 1. - f) * wide; int k = int(mod(id + 11., 11.)); c = tone[k - 3 * (k / 3)];
      float fibre = soft(.2, .45, cos((f - .5) * 12.56637 + 3.14159)) * soft(3., 9., s) * soft(296., 318., q.y) * soft(462., 444., q.y);
      ridge = (.5 - .5 * cos((f - .5) * 12.56637)) * soft(3., 9., s); tall = soft(296., 326., q.y) * soft(470., 440., q.y);
      c = mix(c, pale, .32 * fibre); c = mix(c, ${glsl('#a03b42')}, .85 * soft(350., 304., q.y));
      c = mix(c, ${glsl('#fff1e6')}, crisp(q.y - 468. - 5. * cos((f - .5) * 6.28318)));
      s = max(s, (q.y - 466.));` : `
      vec3 mid[${N}], root[${N}]; ${PADS.map(([m, r], i) => `mid[${i}] = ${v3(m)}; root[${i}] = ${v3(r)};`).join(' ')}
      int k = 0; float best = 1e9; for (int i = 0; i < ${N}; i++) { vec3 d = q - mid[i]; float e = dot(d, d); if (e < best) { best = e; k = i; } }
      vec3 M = mid[0], R = root[0]; for (int i = 0; i < ${N}; i++) if (i == k) { M = mid[i]; R = root[i]; }
      float sum = 0.; for (int i = 0; i < ${N}; i++) if (i != k) { vec3 d = q - mid[i]; sum += exp(-(dot(d, d) - best) / (2. * length(mid[i] - M)) / 4.); }
      s = -4. * log(sum + 1e-6);
      c = k - 3 * (k / 3) == 0 ? tone[0] : k - 3 * (k / 3) == 1 ? tone[1] : tone[2];
      vec3 up = normalize((M + R) * .5 - vec3(262., 190., -5.)), a = normalize(M - R), b = cross(up, a), d = q - R; float turn = atan(dot(d, b), dot(d, a)), rows = k == 11 || k == 12 ? 13. : 22.;
      float strip = soft(k == 11 || k == 12 ? 20. : 30., k == 11 || k == 12 ? 34. : 54., length(d)), fibre = soft(.1, .6, cos(turn * rows)) * strip; ridge = (.5 + .5 * cos(turn * rows)) * strip;
      if (q.z > -20.) { // the face: a calm pad, a ring round each closed eye, and the smile
        vec2 p = q.xy; float away = max(0., 60. - q.z) * 2., face = (length((p - vec2(268., 212.)) / vec2(142., 64.)) - 1.) * 64. + away, e1 = length(p - vec2(174., 203.)), e2 = length(p - vec2(367., 190.)), e = min(e1, e2) - 44. + away, lip = FAR;
        ${GRIN.slice(1).map((g, i) => `lip = min(lip, seg(p, ${v2(GRIN[i])}, ${v2(g)}));`).join(' ')}
        line = min(line, lip); lip += away - 27.;
        if (lip < 0. && e > 0.) { c = ${glsl('#d45b5a')}; fibre = ridge = 0.; s = min(-lip, e); }
        else if (e < 0.) { c = ${glsl('#dc6964')}; s = -e; float ring = min(e1, e2), in1 = soft(9., 16., ring); fibre = soft(.1, .6, cos(ring / 11.5 * 6.28318)) * in1; ridge = (.5 + .5 * cos(ring / 11.5 * 6.28318)) * in1; }
        else if (face < 0.) { c = ${glsl('#e47d75')}; fibre = ridge = 0.; s = min(-face, min(e, lip)); }
        else s = min(s, min(face, min(e, lip)));
        ${[[160, 204, 188, 204], [353, 191, 381, 191]].map(([x, y, X]) => `for (float i = 0.; i < 6.; i++) { float u = i / 6., w = (i + 1.) / 6.; line = min(line, seg(p, vec2(mix(${x}., ${X}., u), ${y}. + 20. * u * (1. - u)), vec2(mix(${x}., ${X}., w), ${y}. + 20. * w * (1. - w)))); }`).join(' ')}
      }
      ridge *= soft(3., 14., s); if (k == 11 || k == 12) tall = .3; c = mix(c, pale, .32 * fibre * soft(3., 14., s));`) + `
      ${SHADE(RISE[stalk ? 'stalk' : 'head'])}
      c = mix(c, ink, crisp(3.2 - line));
      gl_FragColor = vec4(c, 1.);`,
  });
};

const unpack = async file => {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(file), meshes = scene.children.slice();
  for (const m of meshes) {
    // The file stores small whole numbers; turn positions back into the model's own units.
    m.updateMatrix(); const p = m.geometry.attributes.position, at = new Float32Array(p.count * 3), v = new T.Vector3();
    for (let k = 0; k < p.count; k++) v.fromBufferAttribute(p, k).applyMatrix4(m.matrix).toArray(at, k * 3);
    m.geometry.setAttribute('position', new T.BufferAttribute(at, 3)); m.geometry.boundingSphere = m.geometry.boundingBox = null; m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1);
  }
  return meshes;
};

// The see-through body that every inside view shares: outline, back wall, and a glassy skin in front.
// wash: shader code that can change `a`, how much the glass covers.
const shell = (body, view, rim = [.05, .72], wash = '') => {
  const { wall: [dim, lit], glass } = LOOK[view], g = views[view].group;
  const edge = inkLine('#0a0d08', 1, view, true), wall = flat(view, { side: 2, depthWrite: false }, { main: `gl_FragColor = vec4(mix(${glsl(dim)}, ${glsl(lit)}, smoothstep(-1.8, 1.4, vP.y)), 1.);` });
  const front = flat(view, { transparent: true, colorWrite: false }, { main: 'gl_FragColor = vec4(1.);' }); // depth only, so just the nearest skin gets the glass
  const pane = stalk => flat(view, { transparent: true, depthWrite: false }, { pre: 'uniform float uTime;', main: `float rim = pow(1. - abs(dot(n, e)), 1.7)${stalk ? ' * smoothstep(-.18, -.36, vP.y)' : ''}; float a = ${rim[0]} + ${rim[1]} * rim; ${wash} gl_FragColor = vec4(${glsl(glass)}, a);` }, { uTime: clock });
  for (const m of body) for (const [mat, order] of [[edge, -2], [wall, -1], [front, 1], [pane(m.name === 'Stalk'), 2]]) { const o = new T.Mesh(m.geometry, mat); o.renderOrder = order; g.add(o); }
  return (geo, solid, ink) => [solid, ink].filter(Boolean).map(mat => { const o = new T.Mesh(geo, mat); g.add(o); return o; });
};

async function bones(body) {
  const meshes = await unpack(skeletonModel), SPINE = [[265.0, 295.0, -28.0], [267.0, 317.0, -41.0], [271.0, 339.0, -43.0], [276.0, 361.0, -40.0], [282.0, 383.0, -35.0], [288.0, 405.0, -28.0], [293.0, 428.0, -16.0]];
  const disc = new T.CapsuleGeometry(.074, .12, 8, 20); disc.rotateZ(Math.PI / 2);
  for (const view of ['xray', 'fossil']) {
    const add = shell(body, view, view === 'xray' ? ['.05', '.72'] : ['.04', '.5']), solid = bone(view), ink = inkLine(LOOK[view].line, .55, view, false, .00015);
    for (const m of meshes) add(m.geometry, solid, ink);
    for (const [x, y, z] of SPINE) for (const o of add(disc, solid, ink)) o.position.set((x - 247.5) * .0076693, (261.485 - y) * .0076693, (z + 14) * .0076693);
  }
}

// Two flat tones, and parts on the far side sink back into the body's color.
const SEG = 'float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }';
const part = (view, dim, lit, sink = 0, extra = '', pose, uniforms, join, meal) => flat(view, {}, { pose, join, meal, run: meal, pre: SEG + (meal ? MEAL : uniforms?.uTime ? ' uniform float uTime;' : ''), main: `vec3 c = mix(${glsl(dim)}, ${glsl(lit)}, crisp(sun + .05)); ${extra} c = mix(c, ${glsl(LOOK[view].wall[1])}, ${sink.toFixed(2)} * smoothstep(.15, -.75, vNear)); gl_FragColor = vec4(c, 1.);` }, uniforms);

// The folds of the brain, from the sketch.
const FOLDS = [[[262.0,63.1],[262.0,155.3]],[[208.2,75.9],[214.6,76.7],[219.8,78.7],[223.3,82.3],[225.4,87.4],[226.2,93.8]],[[187.8,116.9],[194.7,119.1],[200.8,119.3],[206.4,117.8],[211.6,114.4],[215.9,109.2]],[[223.6,150.2],[224.2,144.5],[226.0,139.9],[229.1,136.3],[233.5,133.8],[239.0,132.2]],[[241.5,86.2],[240.2,92.8],[240.8,98.4],[242.8,103.1],[246.4,106.6],[251.8,109.2]],[[198.0,132.2],[205.7,134.5],[211.7,137.9],[215.9,142.5]],[[315.8,75.9],[309.4,76.7],[304.2,78.7],[300.7,82.3],[298.6,87.4],[297.8,93.8]],[[336.2,116.9],[329.3,119.1],[323.2,119.3],[317.6,117.8],[312.4,114.4],[308.1,109.2]],[[300.4,150.2],[299.8,144.5],[298.0,139.9],[294.9,136.3],[290.5,133.8],[285.0,132.2]],[[282.5,86.2],[283.8,92.8],[283.2,98.4],[281.2,103.1],[277.6,106.6],[272.2,109.2]],[[326.0,132.2],[318.3,134.5],[312.3,137.9],[308.1,142.5]]];
// The eyes glance about: each pupil turns around the middle of its own eyeball.
const look = { uLook: { value: new T.Vector2() }, uEyes: { value: [V(), V()] } };
const GLANCE = `vec3 mid = position.x < .15 ? uEyes[0] : uEyes[1], d = position - mid; float a = uLook.x, b = uLook.y;
  d.yz = vec2(d.y * cos(b) + d.z * sin(b), d.z * cos(b) - d.y * sin(b)); d.xz = vec2(d.x * cos(a) + d.z * sin(a), d.z * cos(a) - d.x * sin(a)); at = mid + d;`;
let gaze = [0, 0], glance = 1;
export const lookAround = (dt, k) => {
  if ((glance -= dt) < 0) { const back = Math.random() < .3; gaze = back ? [0, 0] : [(Math.random() - .5) * .62, (Math.random() - .5) * .42]; glance = .7 + Math.random() * 1.6; }
  look.uLook.value.x += (gaze[0] - look.uLook.value.x) * k; look.uLook.value.y += (gaze[1] - look.uLook.value.y) * k;
};
async function nerves(body) {
  const add = shell(body, 'nerves', ['.05', '.6']), v = 'nerves', shine = [[174, 203], [367, 190]].map(([x, y]) => `c = mix(c, vec3(1.), max(crisp(.042 - length(vP.xy - ${DRAW([x - 6, y - 7])})), crisp(.02 - length(vP.xy - ${DRAW([x + 6, y + 7])}))));`).join(' ');
  const paint = {
    Brain: [part(v, '#f7b0d0', '#ffc3dd', .3, `float fold = 9.; ${FOLDS.flatMap(l => l.slice(1).map((q, i) => `fold = min(fold, seg(vP.xy, ${DRAW(l[i])}, ${DRAW(q)}));`)).join(' ')} c = mix(c, ${glsl('#d97fae')}, crisp(.016 - fold));`), inkLine('#d06fa2', .5, v)], Nerves: [part(v, '#9fdcf0', '#c8f4ff', .85)], Tips: [part(v, '#f2c662', '#ffe28a', .8)],
    EyeWhites: [part(v, '#d3e6fa', '#ffffff'), inkLine('#c8f4ff', .5, v)], Pupils: [part(v, '#23265c', '#23265c', 0, shine, GLANCE, look)],
  };
  const parts = await unpack(nervesModel);
  for (const [i, side] of [-1, 1].entries()) { // the middle of each eyeball
    const p = parts.find(m => m.name === 'EyeWhites').geometry.attributes.position, lo = V(9, 9, 9), hi = V(-9, -9, -9), q = V();
    for (let k = 0; k < p.count; k++) if ((p.getX(k) - .15) * side > 0) { q.fromBufferAttribute(p, k); lo.min(q); hi.max(q); }
    look.uEyes.value[i].addVectors(lo, hi).multiplyScalar(.5);
  }
  for (const m of parts) add(m.geometry, ...paint[m.name]);
}
const UNITS = 'vec3 q = vP * vec3(1., -1., 1.) / .007669322 + vec3(247.5007, 261.48485, -5.98715);';
// Heart and vessels. Only the heart swells, around its own middle: lub-dub, then a rest. The vessels stay put.
const beating = [];
export const beat = t => { const p = (t * 1.05) % 1, bump = (at, w) => Math.exp(-(((p - at) / w) ** 2)), s = 1 + .06 * bump(.12, .06) + .03 * bump(.32, .07); for (const [o, mid] of beating) { o.scale.setScalar(s); o.position.copy(mid).multiplyScalar(1 - s); } };
async function heart(body) {
  const v = 'heart', add = shell(body, v, ['.0', '.05']);
  const arc = [...Array(9)].map((_, i) => { const w = Math.PI * (1.02 + i * .055); return [268 + 17 * Math.cos(w), 361 + 17 * Math.sin(w)]; });
  const shine = `${UNITS} if (q.z > 20.) { float line = 9.; ${lines([arc])} c = mix(c, vec3(1., .95, .95), crisp(2.9 - line)); }`;
  const paint = {
    Heart: [part(v, '#f0697a', '#ff7f8a', 0, shine + ` c = mix(c, ${glsl('#b8475a')}, crisp(2.6 - vJoin));`, null, {}, true), inkLine('#b8475a', .8, v, false, .0002)],
    Arteries: [part(v, '#f48486', '#ff9a98', .6), inkLine('#e0696d', .4, v, false, 0)], Veins: [part(v, '#93aeea', '#a9c0f7', .6), inkLine('#7f9be0', .4, v, false, 0)],
  };
  // The two big vessels on top grow out of the trunks, so they share their paint; the heart draws a line where they enter it.
  paint.HeartArtery = paint.Arteries; paint.HeartVein = paint.Veins;
  const parts = await unpack(heartModel), mid = parts.find(m => m.name === 'Heart').geometry; mid.computeBoundingBox();
  const c = mid.boundingBox.getCenter(V());
  for (const m of parts) { const made = add(m.geometry, ...paint[m.name]); if (m.name === 'Heart') for (const o of made) beating.push([o, c]); }
}
const lines = (pts, to = 'line') => pts.flatMap(l => l.slice(1).map((q, i) => `${to} = min(${to}, seg(q.xy, vec2(${l[i].map(n => n.toFixed(1))}), vec2(${q.map(n => n.toFixed(1))})));`)).join(' ');
const curve = (x, y, s, pts = SMILE) => [pts.map(([a, b]) => [x + (a - 275) * s, y + (b - 246) * s])];

// Lungs: each one breathes around its own middle, and its branches move with it.
const breathing = [];
export const breathe = t => { const s = 1 + .045 * (.5 - .5 * Math.cos(t * 1.55)) ** .8; for (const [o, mid] of breathing) { o.scale.setScalar(s); o.position.copy(mid).multiplyScalar(1 - s); } };
async function lungs(body) {
  const v = 'lungs', add = shell(body, v, ['.0', '.05']), mid = { Left: V(-.70175, .64794, .04592), Right: V(.8858, .69396, .04592) };
  const pink = [part(v, '#f7a0b2', '#ffb5c2', 0), inkLine('#cf6f85', .8, v, false, .0002)], cream = [part(v, '#f3dcd8', '#fff5f1', 0), inkLine('#cf6f85', .5, v, false, -.00008)];
  const paint = { Lung: pink, Bronchi: cream, Windpipe: [cream[0], pink[1]], Rings: [part(v, '#ee8fa5', '#f7a8b9', 0)] };
  for (const m of await unpack(lungsModel)) {
    const [, kind, side] = m.name.match(/^(.*?)(Left|Right)?$/), made = add(m.geometry, ...paint[kind]);
    if (side) for (const o of made) breathing.push([o, mid[side]]);
  }
}
// Digestion: a happy stomach that blinks and gently squishes, with one long gut winding round behind it and down the stalk.
const squishing = [];
export const squish = t => { const s = .022 * Math.sin(t * 1.9); for (const [o, mid] of squishing) { o.scale.set(1 + s, 1 - s, 1 + s); o.position.copy(mid).multiply(V(-s, s, -s)); } };
async function digestion(body) {
  const v = 'digestion', add = shell(body, v, ['.0', '.05']), smile = [[276, 198], [280, 206], [287, 204], [292, 198], [298, 203], [305, 201], [307, 195]];
  const round = pts => pts.slice(0, -1).flatMap((p, i) => { const a = pts[i - 1] ?? p, c = pts[i + 1], d = pts[i + 2] ?? c; return [0, .25, .5, .75].map(t => [0, 1].map(k => .5 * (2 * p[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * p[k] + 4 * c[k] - d[k]) * t * t + (3 * p[k] - a[k] - 3 * c[k] + d[k]) * t ** 3))); }).concat([pts.at(-1)]);
  const face = `${UNITS} if (q.z > 46.) { float line = 9., shine = 9.; ${lines([round(smile)])} ${lines([round([[332, 158], [345, 162], [354, 171], [357, 184]])], 'shine')}
    float open = 1. - .9 * smoothstep(.045, .02, abs(fract(uTime * .23) - .5)); vec2 a = q.xy - vec2(262., 190.), b = q.xy - vec2(312., 184.);
    float eyes = min(length(a / vec2(1., open)), length(b / vec2(1., open))) - 5.8; c = mix(c, ${glsl('#ffd3c8')}, crisp(4.6 - shine)); c = mix(c, ${glsl('#7c3a34')}, max(crisp(2.4 - line), crisp(-eyes))); }`;
  const rim = inkLine('#cd6876', .55, v, false, 0, false, true), glow = `c = mix(c, ${glsl('#ffd394')}, .6 * meal(vRun * 1.458));`, gut = ['#f893a2', '#ffb0b8', .5], edge = `c = mix(c, ${glsl('#c8764a')}, crisp(1.9 - vJoin));`; // edge: a line where a tube enters the stomach
  const paint = {
    Stomach: [part(v, '#f58b7c', '#ffa292', 0, face, null, { uTime: clock }), inkLine('#c8764a', .8, v, false, -.00006)],
    Pipe: [part(v, '#f3ad8c', '#ffc4a8', 0, edge, null, {}, true), inkLine('#c8764a', .6, v, false, 0)],
    GutUpper: [part(v, ...gut, glow + edge, null, { uTime: clock }, true, true), rim], GutLower: [part(v, ...gut, glow, null, { uTime: clock }, false, true), rim],
  };
  for (const m of await unpack(digestionModel)) {
    const made = add(m.geometry, ...paint[m.name]);
    if (m.name === 'Stomach') { m.geometry.computeBoundingBox(); const c = m.geometry.boundingBox.getCenter(V()); for (const o of made) squishing.push([o, c]); }
  }
}

// Circuit board: the skin becomes the board, with real raised traces, pads and chips on it. Light runs along the traces.
async function circuit(body) {
  const v = 'circuit', g = views[v].group, both = { side: 2 }, edge = inkLine('#0a0d08', 1, v, true);
  const board = flat(v, {}, { main: `vec3 c = mix(mix(${glsl('#2a8261')}, ${glsl('#38a07a')}, crisp(sun + .12)), ${glsl('#45b58c')}, crisp(sun - .42)); gl_FragColor = vec4(c, 1.);` });
  const solid = (dim, lit, extra = '', more = {}, uniforms) => flat(v, both, { ...more, pre: SEG, main: `${more.flat ? 'n = normalize(cross(dFdx(vE), dFdy(vE))); sun = dot(n, normalize(vec3(-3.2, 4.7, 4.4)));' : ''} if (dot(n, e) < 0.) { n = -n; sun = -sun; } vec3 c = mix(${glsl(dim)}, ${glsl(lit)}, ${more.flat || more.soft ? 'smoothstep(-.1, .75, sun)' : 'crisp(sun - .1)'}); ${extra} gl_FragColor = vec4(c, 1.);` }, uniforms);
  for (const m of body) for (const [mat, order] of [[edge, -2], [flat(v, { side: T.BackSide }, { main: `gl_FragColor = vec4(${glsl('#2a8261')}, 1.);` }), -1], [board, 0]]) { const o = new T.Mesh(m.geometry, mat); o.renderOrder = order; g.add(o); }
  const face = `${UNITS} if (q.z > 60. && q.y < 260.) { float line = 9.; ${lines(curve(273, 212, .42))} float eyes = min(length(q.xy - vec2(246., 194.)), length(q.xy - vec2(300., 194.))) - 7.; c = mix(c, ${glsl('#a6efc6')}, max(crisp(2.9 - line), crisp(-eyes))); }
    else if (q.z > 60.) { float line = min(seg(q.xy, vec2(262., 378.), vec2(304., 378.)), seg(q.xy, vec2(262., 392.), vec2(292., 392.))); c = mix(c, ${glsl('#6fbf98')}, crisp(2.6 - line)); }`;
  const paint = {
    Traces: solid('#7fd3a8', '#a9f0c8', `float beat = fract(uTime * .32 - vRun / 520.); c = mix(c, ${glsl('#fbffe0')}, smoothstep(.80, .97, beat) * smoothstep(1., .985, beat));`, { run: true }, { uTime: clock }),
    Pads: solid('#dda92f', '#ffd45e'), Holes: solid('#1f6f51', '#1f6f51'), Chips: solid('#131c23', '#324350', face, { soft: true }), Pins: solid('#c8922a', '#ffe08a', '', { flat: true }),
  };
  for (const m of await unpack(circuitModel)) {
    g.add(new T.Mesh(m.geometry, paint[m.name]));
    if (/Chips|Pins/.test(m.name)) { const o = new T.Mesh(m.geometry, edge); o.renderOrder = -2; g.add(o); } // where they stick out past the edge
  }
}

// Film: one long strip floating in a pale blue fluid. It's a still piece of film: the pictures never change,
// but follow the frames along it and the broccoli blinks. Only the strip itself drifts.
// Bubbles: x, z, size, then where they fade out and where they start, in the drawing's units. All stay clear of the strip and the skin.
const BUBBLES = [[239,3,6.5,62,284], [219,33,4,50,278], [318,17,3,44,278], [199,2,5,56,278], [280,3,8,56,284], [111,78,5,56,284], [391,77,4,62,248], [141,-109,4,92,278], [92,-44,3,146,302], [324,-125,5,92,242], [270,-39,4,68,290], [360,-105,4,98,236], [413,-68,3,122,266], [369,104,5,104,242], [283,44,5,344,470], [180,-127,5,98,236], [185,124,4,122,242], [314,-56,7,188,290]];
const frames = pic => {
  // The site's own icon, untouched while its eyes are open. 0 is open and 1 is shut; a blink dips the head a little.
  const SHUT = [0, 0, 0, .3, .65, 1, 1, .65, .3], S = 256, pad = document.createElement('canvas'), x = pad.getContext('2d'); pad.width = S * SHUT.length; pad.height = S;
  SHUT.forEach((shut, i) => {
    const k = S * .95 / 1000, squash = .035 * shut;
    x.save(); x.translate(S * (i + .5), S * .5 + 470 * k); x.scale(k * (1 + squash * .6), k * (1 - squash)); x.translate(-487, -980);
    x.drawImage(pic, 0, 0, 1000, 1000);
    if (shut) for (const [u, w] of [[340, 395], [717, 371]]) {
      x.fillStyle = '#267a00'; x.beginPath(); x.arc(u, w, 50, 0, 7); x.fill();
      x.fillStyle = x.strokeStyle = '#000'; x.lineWidth = 28; x.lineCap = 'round'; x.beginPath();
      if (shut === 1) { x.arc(u, w - 28, 44, .14 * Math.PI, .86 * Math.PI); x.stroke(); } else { x.ellipse(u, w + 24 * shut, 46, 45 * (1 - .85 * shut), 0, 0, 7); x.fill(); }
    }
    x.restore();
  });
  const art = new T.CanvasTexture(pad); art.colorSpace = 'srgb'; art.anisotropy = 4; art.generateMipmaps = true; return [art, SHUT.length];
};
// Light through water: thin, slow, wandering lines on the glass, strongest near the top.
const RIPPLE = `vec2 w = vP.xy * 2.1 + vec2(vP.z * 1.1, vP.z * .5); w += .55 * vec2(sin(w.y * 1.3 + uTime * .35), cos(w.x * 1.2 - uTime * .28));
  float net = abs(sin(w.x * 1.5 + sin(w.y * 1.1 + uTime * .2)) + cos(w.y * 1.7 - uTime * .16)); a += .22 * smoothstep(.2, .1, net) * smoothstep(-1.6, 1.1, vP.y) * (1. - a);`;
async function film(body) {
  const v = 'film', add = shell(body, v, ['.02', '.7'], RIPPLE), pic = new Image(); pic.src = filmFrame; await pic.decode();
  const [art, N] = frames(pic), px = 1 / 31;
  const strip = flat(v, { side: 2 }, { film: true, pre: 'uniform sampler2D uArt; uniform float uTime;',
    // The strip drifts by up to .05 of the 9 units (.07) it has to spare.
    pose: 'at += vec3(sin(at.y * 1.7 + uTime * .55) * .022, sin(at.x * 1.4 + at.z + uTime * .7) * .036, cos(at.y * 1.9 + uTime * .45) * .022);',
    main: `float u = vFilm.x * .88133, s = vFilm.y * 24.;
    vec2 h = abs(vec2((fract(u / 9.) - .5) * 9., abs(s) - 19.6)) - vec2(1.6, 1.3); if (length(max(h, 0.)) < .9) discard;
    float cell = floor(u / 36.); vec2 f = vec2(fract(u / 36.) * 36. - 18., s), b = abs(f) - vec2(13.6, 13.1); float frame = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - 2.;
    float lit = crisp(abs(sun) - .25), tint = mod(cell, 3.); vec3 back = tint < .5 ? ${glsl('#ff9d52')} : tint < 1.5 ? ${glsl('#7fdca0')} : ${glsl('#5fb4f2')};
    f = clamp(f / 31. + .5, 0., 1.); vec2 at = 1. - f, one = vec2(1. / ${N}., 1.), dx = dFdx(vFilm * vec2(${(px * .8889).toFixed(5)}, ${(24 * px).toFixed(5)})), dy = dFdy(vFilm * vec2(${(px * .8889).toFixed(5)}, ${(24 * px).toFixed(5)}));
    vec4 art = textureGrad(uArt, vec2((mod(cell, ${N}.) + at.x) / ${N}., at.y), dx * one, dy * one);
    vec3 c = mix(back, art.rgb, crisp(art.a - .5)); c = mix(${glsl('#1f232c')}, c, crisp(-frame)); c *= mix(.86, 1., lit);
    c = mix(c, ${glsl(LOOK.film.wall[1])}, .56 * smoothstep(.2, -.75, vNear)); gl_FragColor = vec4(c, 1.);` }, { uArt: { value: art }, uTime: clock });
  for (const m of await unpack(filmModel)) add(m.geometry, strip);
  views[v].group.add(bubbles(v));
}
// All the bubbles are one shape: a square per bubble that always faces you, moved and faded by the graphics card.
const bubbles = v => {
  const g = new T.PlaneGeometry(1, 1, BUBBLES.length * 2 - 1, 1), n = BUBBLES.length, at = new Float32Array(n * 12), more = new Float32Array(n * 16), index = [];
  BUBBLES.forEach(([x, z, r, top, low], i) => { for (let k = 0; k < 4; k++) { at.set([(x - 247.5007) * .007669322, (261.48485 - low) * .007669322, (z + 5.98715) * .007669322], (i * 4 + k) * 3); more.set([k % 2 * 2 - 1, (k >> 1) * 2 - 1, r * .007669322, (low - top) * .007669322], (i * 4 + k) * 4); } index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); });
  g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('aMore', new T.BufferAttribute(more, 4)); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g.setIndex(index); g.computeBoundingSphere();
  const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uSpan: views[v].uSpan, uTime: clock },
    vertexShader: `uniform float uTime; attribute vec4 aMore; varying vec2 vC; varying float vShow; void main() { vC = aMore.xy; float own = fract(position.x * 7.31 + position.z * 3.77), t = fract(own + uTime * (.05 + aMore.z * .9) / aMore.w);
      vShow = smoothstep(0., .12, t) * smoothstep(1., .9, t); vec3 p = position + vec3(sin(uTime * 1.3 + own * 40.) * .02, t * aMore.w, 0.); vec4 e = modelViewMatrix * vec4(p, 1.); e.xy += aMore.xy * aMore.z * (.55 + .45 * t) * vShow; gl_Position = projectionMatrix * e; }`,
    fragmentShader: `varying vec2 vC; varying float vShow; ${SPAN}\n float crisp(float d) { return clamp(d / max(fwidth(d), 1e-6) + .5, 0., 1.); }\n void main() { ${CUT} float r = length(vC), ring = crisp(r - .74), dot = crisp(.2 - length(vC - vec2(-.3, .32)));
      gl_FragColor = vec4(mix(vec3(1.), ${glsl('#6fb3d4')}, ring * (1. - dot)), crisp(.97 - r) * vShow * max(max(ring * .85, dot), .32));\n #include <colorspace_fragment>\n }` }));
  m.frustumCulled = false; return m;
};

// Which scans have loaded. The rest leave the broccoli green until they arrive.
export const ready = new Set(['skin']);

export async function load() {
  const g = new T.Group(), meshes = await unpack(broccoliModel), eyes = [];
  const line = inkLine('#0a0d08', 1, 'skin'), rim = inkLine('#0a0d08', 1, 'skin', true), leaf = toon('Head'), lime = toon('Stalk'), black = new T.MeshBasicMaterial({ color: '#0a0d08' });
  black.onBeforeCompile = sh => { sh.uniforms.uSpan = views.skin.uSpan; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + SPAN).replace('#include <color_fragment>', '#include <color_fragment>\n' + CUT); };
  for (const m of meshes) {
    const face = /Eye|Mouth/.test(m.name);
    m.material = face ? black : m.name === 'Stalk' ? lime : leaf;
    if (!face) { g.add(new T.Mesh(m.geometry, line)); const o = new T.Mesh(m.geometry, rim); o.renderOrder = -2; g.add(o); }
    if (/Eye/.test(m.name)) { // blink around the middle of the eye
      m.geometry.computeBoundingBox(); const c = m.geometry.boundingBox.getCenter(V()), p = new T.Group();
      p.position.copy(c); m.position.copy(c).negate(); p.add(m); g.add(p); eyes.push(p);
    } else g.add(m);
  }
  const ground = floorShadow(-1.83, 2.8); ground.position.x = .3; g.add(ground);
  const body = meshes.filter(m => !/Eye|Mouth/.test(m.name));
  for (const v in views) if (v !== 'skin') { views[v].group.visible = false; g.add(views[v].group); }
  return { g, eyes, body };
}

function muscles(body) {
  for (const m of body) { const stalk = m.name === 'Stalk', shape = swell(m.geometry, stalk); for (const [mat, order] of [[inkLine('#0a0d08', 1, 'muscle', true), -2], [flat('muscle', { side: T.BackSide }, { main: `gl_FragColor = vec4(${glsl('#d05355')}, 1.);` }), -1], [muscle(stalk), 0]]) { const o = new T.Mesh(shape, mat); o.renderOrder = order; views.muscle.group.add(o); } }
}

// The other scans load after the broccoli is on the page, in the order of the links, two at a time.
const SCANS = [[['circuit'], circuit], [['nerves'], nerves], [['muscle'], muscles], [['xray', 'fossil'], bones], [['lungs'], lungs], [['heart'], heart], [['film'], film], [['digestion'], digestion]];
// warm() gets a scan's shaders ready, so that the page doesn't stutter the first time the scan shows.
export async function loadScans(body, warm) {
  const next = async () => {
    for (let scan; (scan = SCANS.shift());) {
      const [names, build] = scan;
      try { await build(body); for (const v of names) { await warm(views[v].group); ready.add(v); } } catch { /* a scan that fails to load just stays off */ }
    }
  };
  await Promise.all([next(), next()]);
}
// Moves a scan to the front of the line, for when someone points at its link early.
export function hurry(view) { const k = SCANS.findIndex(([names]) => names.includes(view)); if (k > 0) SCANS.unshift(...SCANS.splice(k, 1)); }
