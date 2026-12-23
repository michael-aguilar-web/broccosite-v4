// Puts the broccoli on the page: size and place, spinning, zooming and the scan sweep.
import * as T from 'three';
import { beat, breathe, clock, daze, dizziness, hurry, ink, load, loadScans, look, lookAround, ready, squish, views } from './model.js';

// place() returns where the middle of the broccoli goes and how tall it is, in canvas pixels, and how long the lens is: longer looks flatter.
export async function broccoli(canvas, { place, onscan, onhands, ontap, ondizzy, onframe }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let gl; try { gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { canvas.hidden = true; return null; }
  gl.toneMapping = T.NoToneMapping;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, .1, 90), rig = new T.Group(), sun = new T.DirectionalLight('#fff6e9', 2.7);
  sun.position.set(-3.2, 4.7, 4.4); scene.add(rig, sun, new T.HemisphereLight('#f6faff', '#e3e4d9', 1.25));
  const now = await load(); rig.add(now.g);
  // The body's outline as seen from a given distance, facing you. Near parts look bigger, so measure it instead of guessing.
  const cloud = []; for (const m of now.body) { const p = m.geometry.attributes.position; for (let k = 0; k < p.count; k += 5) cloud.push(new T.Vector3().fromBufferAttribute(p, k).applyAxisAngle(new T.Vector3(1, 0, 0), .1)); }
  const seen = d => { let t = -9, b = 9, l = 9, r = -9; for (const p of cloud) { const y = p.y / (d - p.z), x = p.x / (d - p.z); if (y > t) t = y; if (y < b) b = y; if (x < l) l = x; if (x > r) r = x; } return { t, b, l, r }; };
  let W = 1, H = 1, at = { x: 0, y: 0, size: 1 }, fit = 9, yaw = 0, pitch = .1, zoom = 1, zz = 1, vy = 0, vp = 0, held = false, turned = false, blink = 3, hop = 0, edges = [];
  let was = 0, spun = 0, dizzy = false, swirly = false, left = 0, woozy = 0, stars = null; // spun: how much fast turning is still in its head, in radians
  const size = () => {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W) return;
    gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.setSize(W, H, false); at = place(W, H);
    // The distance goes by the broccoli's size, not the window's, so that its shape always matches the drawing shown while it loads.
    const k = at.size * at.lens; cam.fov = Math.atan(H / 2 / k) * 360 / Math.PI; fit = 9; for (let i = 0; i < 8; i++) { const o = seen(fit); fit *= (o.t - o.b) * k / at.size; }
    const o = seen(fit); cam.aspect = W / H; cam.setViewOffset(W, H, W / 2 - at.x + (o.l + o.r) / 2 * k, H / 2 - at.y - (o.t + o.b) / 2 * k, W, H);
    // How far the body reaches to each side at each height, for the scan's line. Smoothed, so that the line's length changes gently.
    const rows = Array.from({ length: 41 }, () => [0, 0]);
    for (const p of cloud) { const row = rows[Math.round((o.t - p.y / (fit - p.z)) / (o.t - o.b) * 40)], x = (p.x / (fit - p.z) - (o.l + o.r) / 2) * k; if (x < row[0]) row[0] = x; if (x > row[1]) row[1] = x; }
    edges = rows.map((_, i) => { const near = rows.slice(Math.max(0, i - 3), i + 4); return [0, 1].map(side => near.reduce((sum, row) => sum + row[side], 0) / near.length + (side - .5) * at.size * .18); });
  };
  // --- scans: a line travels down the body, with the next scan above it and the last one below
  let shown = 'skin', next = null, asked = 'skin', sweep = 0;
  const span = (view, top, bottom) => { const k = gl.getPixelRatio(); views[view].uSpan.value.set((H - bottom) * k, (H - top) * k); views[view].group.visible = view !== 'skin' && bottom > top; };
  function scan(dt) {
    for (const view in views) span(view, 0, 0);
    if (next) { sweep += dt / (calm ? .001 : .5); if (sweep >= 1) { shown = next; next = null; } }
    const want = ready.has(asked) ? asked : 'skin'; if (!next && want !== shown) { next = want; sweep = 0; }
    if (!next) { span(shown, -1e3, 1e4); onscan(null, at); return; }
    const k = Math.min(1, sweep), y = at.y + at.size * (1.08 * k * k * (3 - 2 * k) - .54);
    span(next, -1e3, y); span(shown, y, 1e4);
    const row = Math.min(39.99, Math.max(0, ((y - at.y) / at.size + .5) * 40)), i = Math.floor(row), side = n => at.x + edges[i][n] + (edges[i + 1][n] - edges[i][n]) * (row - i);
    onscan(y, at, side(0), side(1));
  }
  // --- hands
  const touches = new Map(); let far = 0, moved = 0;
  const tell = () => onhands(held || dizzy); // being dizzy pauses the countdown too
  const near = e => { const r = canvas.getBoundingClientRect(); return Math.hypot(e.clientX - r.left - at.x, e.clientY - r.top - at.y) < at.size * .52 * Math.max(1, zz); };
  canvas.addEventListener('pointerdown', e => {
    // Two fingers hold it wherever they land: a pinch to zoom out starts wide, often with both of them beside the broccoli.
    const mine = near(e); if (!mine && e.pointerType !== 'touch') return;
    touches.set(e.pointerId, [e.clientX, e.clientY]); if (!mine && !held && touches.size < 2) return;
    for (const id of touches.keys()) canvas.setPointerCapture(id); held = true; moved = far = 0; tell();
  });
  canvas.addEventListener('pointermove', e => {
    canvas.style.cursor = held ? 'grabbing' : near(e) ? 'grab' : ''; const p = touches.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; if (!held) return; moved += Math.abs(dx) + Math.abs(dy); turned = true;
    if (touches.size > 1) { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (far) zoom = Math.min(2.4, Math.max(.7, zoom * d / far)); far = d; return; }
    vy = dx * .0075; vp = dy * .006; yaw += vy; pitch = Math.max(-1.2, Math.min(1.35, pitch + vp));
  });
  const up = e => { if (!touches.delete(e.pointerId) || !held) return; far = 0; held = touches.size > 0; if (!held) tell(); if (!held && moved < 5 && e.type === 'pointerup') { hop = 1; ontap(); } };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { if (!near(e)) return; e.preventDefault(); zoom = Math.min(2.4, Math.max(.7, zoom * Math.exp(-e.deltaY * .0012))); tell(); }, { passive: false });
  canvas.addEventListener('dblclick', () => { zoom = 1; turned = false; });
  canvas.addEventListener('keydown', e => { const k = { ArrowLeft: -.25, ArrowRight: .25 }[e.key]; if (k) { yaw += k; turned = true; tell(); e.preventDefault(); } });

  const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
  // Lets the graphics card get ready without freezing the page. Its answer can take seconds while nothing else is drawing, so stop waiting after a moment and draw anyway.
  const prepare = (group, most) => Promise.race([gl.compileAsync(group, cam, scene), new Promise(done => setTimeout(done, most))]);
  size(); await prepare(scene, 400);
  let last = performance.now(), t = 0, running = false;
  // The stars stay level while the broccoli spins. They pop up one after another, then circle.
  const circle = sway => {
    stars.visible = woozy > .02; stars.rotation.set(pitch * .8 + .2, 0, sway * 1.6, 'ZXY');
    stars.children.forEach((s, i) => {
      const a = i / 5 * Math.PI * 2 + (calm ? .5 : t * 1.9), k = Math.min(1, Math.max(0, woozy * 1.9 - i * .15)), pop = k * k * (3 - 2 * k) * (1 + .5 * Math.sin(k * Math.PI));
      s.position.set(Math.sin(a) * .98, 2 + (calm ? 0 : Math.sin(t * 3.1 + i * 1.7) * .035), Math.cos(a) * .98); s.rotation.set(-.12, Math.sin(a) * .5, calm ? 0 : Math.sin(t * 2.3 + i) * .3); s.scale.setScalar(Math.max(1e-4, s.userData.size * pop));
    });
  };
  const frame = ms => {
    if (running) requestAnimationFrame(frame); const dt = Math.max(0, Math.min(.05, (ms - last) / 1000)); last = ms; if (!W || document.hidden) return;
    t += dt; const ease = k => calm ? 1 : 1 - Math.exp(-dt * k);
    let spin = yaw - was; // by hand, since the last frame
    if (dizzy && !held && (calm || Math.abs(vy) < .012)) turned = false; // a dizzy broccoli comes to rest facing you
    if (!held) {
      if (!turned) { yaw += wrap((calm ? 0 : Math.sin(t * .55) * .2) - yaw) * ease(2.2); pitch += (.1 + (calm ? 0 : Math.sin(t * .4) * .03) - pitch) * ease(2.2); }
      else if (!calm) { yaw += vy; spin += vy; pitch = Math.max(-1.2, Math.min(1.35, pitch + vp)); vy *= Math.exp(-dt * 3); vp *= Math.exp(-dt * 5); }
    }
    zz += (zoom - zz) * ease(zoom === 1 ? 2.2 : 10); // back to normal as gently as it turns back
    // Three quick turns or so make it dizzy. Slow turning wears off faster than it adds up.
    was = yaw; spun = spun * Math.exp(-dt * .2) + Math.abs(spin);
    if (stars && !dizzy && spun > 14) { dizzy = true; left = 5.5; blink = 0; ondizzy(true); tell(); }
    if (dizzy) { left = Math.abs(spin) > 3 * dt ? 5.5 : left - dt; if (left < 0) { dizzy = false; spun = 0; blink = 0; ondizzy(false); tell(); } }
    woozy += ((dizzy ? 1 : 0) - woozy) * ease(dizzy ? 3 : 5);
    const room = at.lens > 4 ? .15 : .07; // steps back for the stars, further on phones, where the greeting sits right above them
    const sway = calm ? 0 : Math.sin(t * 2.7) * .07 * woozy;
    rig.rotation.set(pitch, yaw, sway, 'ZXY');
    hop = Math.max(0, hop - dt * 1.5); const sq = calm ? 0 : Math.sin(hop * 16) * hop * .07; rig.scale.set(1 - sq * .6, 1 + sq, 1 - sq * .6);
    blink = blink < -.16 ? 2.5 + Math.random() * 4 : blink - dt; const shut = blink < 0 && !calm ? Math.abs(blink + .08) / .08 : 1;
    if (swirly !== dizzy && (calm || blink < -.08)) { swirly = dizzy; for (const e of now.eyes) { e.children[0].visible = !swirly; e.children[1].visible = swirly; } } // swapped while they're shut
    if (swirly && dizzy && blink > 0) blink = 1; // swirls don't blink
    for (const e of now.eyes) { const s = swirly ? 1.45 : 1; e.scale.set(s, s * (.12 + .88 * Math.min(1, shut)), swirly ? 1.1 : 1); }
    if (stars) circle(sway); if (!calm) daze.uSwirl.value += dt * .75;
    if (!calm) { if (swirly) look.uLook.value.set(Math.cos(t * 7) * .3, Math.sin(t * 7) * .24); else lookAround(dt, ease(14)); clock.value = t; beat(t); breathe(t); squish(t); }
    const px = Math.max(2.6, at.size * .0085); ink.uPx.value.set(px * 2 / W, px * 2 / H);
    scan(dt); onframe({ ...at, zoom: zz, dt });
    cam.position.set(0, 0, fit / zz * (1 + room * woozy)); cam.lookAt(0, room * 1.5 * woozy, 0); scene.updateMatrixWorld(true); gl.render(scene, cam);
  };
  // The first picture is drawn once and then holds still, until start() lets the broccoli move.
  await new Promise(done => requestAnimationFrame(ms => { frame(ms); done(); }));
  new ResizeObserver(() => { size(); if (!running) frame(performance.now()); }).observe(canvas);
  return { start() { running = true; requestAnimationFrame(frame); loadScans(now.body, group => prepare(group, 1500)); const ring = dizziness(now.eyes); prepare(ring, 1500).then(() => { scene.add(ring); stars = ring; }); }, has: view => ready.has(view), show(view) { asked = view; hurry(view); }, recenter() { turned = false; vy = vp = 0; zoom = 1; } };
}
