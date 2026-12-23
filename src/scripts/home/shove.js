// When the broccoli grows, it shoves whatever it bumps into toward the window's edge and squashes it there. Everything springs back once there's room again.
const EDGE = 6, GAP = 10; // space kept free at the window's edge and next to the broccoli, in pixels
const REST = [0, 0, 0, 1, 1]; // how each thing is moved: right, down, turned (degrees), wide, tall

export function shoving(canvas) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), stacked = matchMedia('(max-width: 51.25rem)');
  const all = (kind, selector) => [...document.querySelectorAll(selector)].map(el => ({ el, kind, now: [...REST], speed: [0, 0, 0, 0, 0] }));
  const list = all('link', '.home-links:not(.home-links--inactive) a, .home-links-heading, .home-links--inactive');
  const things = [...all('header', '.site-header .brand, .desktop-header-nav > *, .site-menu summary'), ...all('title', '.home-column h1'), ...list];
  let measured = '', resting = true;

  // Where everything sits on its own, in the canvas's pixels.
  const measure = () => {
    for (const o of things) o.el.style.transform = '';
    const c = canvas.getBoundingClientRect();
    for (const o of things) { const r = o.el.getBoundingClientRect(); Object.assign(o, { x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height }); }
  };

  // The broccoli's outline counts as an oval, rx by ry around x, y.
  const reach = (off, r) => Math.sqrt(Math.max(0, 1 - (off / r) ** 2));
  const up = (o, { x, y, rx, ry }) => {
    const cx = o.x + o.w / 2, off = Math.max(0, Math.abs(cx - x) - o.w * .4), line = off < rx ? y - ry * reach(off, rx) - GAP : Infinity;
    if (o.y + o.h <= line) return REST;
    const top = o.kind === 'title' ? 34 : EDGE, end = Math.max(line, top + o.h * .5), tall = Math.min(1, (end - top) / o.h); // the greeting stops below the logo
    return [0, end - o.h * tall / 2 - (o.y + o.h / 2), (cx < x ? 5 : -5) * (1 - tall), 1 + (1 - tall) * .12, tall];
  };
  const left = (o, { x, y, rx, ry }) => {
    const cy = o.y + o.h / 2, off = Math.max(0, Math.abs(cy - y) - o.h * .4), line = off < ry ? x - rx * reach(off, ry) - GAP : Infinity;
    if (o.x + o.w <= line) return REST;
    const end = Math.max(line, EDGE + o.w * .42), wide = Math.min(1, (end - EDGE) / o.w);
    return [Math.min(0, end - o.w * wide - o.x) - o.w * (1 - wide) / 2, 0, (cy < y ? 3 : -3) * (1 - wide), wide, 1 + (1 - wide) * .22];
  };
  // On phones the list gives way as one, so that its rows stay in order.
  const down = (o, { y, ry }) => {
    const first = list[0].y, last = list.at(-1).y + list.at(-1).h, start = Math.min(y + ry * .97 + GAP, last - (last - first) * .5), tall = (last - start) / (last - first);
    return start <= first ? REST : [0, start + (o.y + o.h / 2 - first) * tall - (o.y + o.h / 2), (list.indexOf(o) % 2 ? 2.5 : -2.5) * (1 - tall), 1, tall];
  };

  // Called for every frame, with the broccoli's middle, its normal height and how far it's zoomed in.
  return ({ x, y, size, zoom, dt }) => {
    const big = zoom > 1.01; if (!big && resting) return;
    const key = `${innerWidth} ${innerHeight}`; if (resting || key !== measured) { measure(); measured = key; }
    const body = { x, y, rx: size * .56 * zoom, ry: size * .54 * zoom }; let still = true;
    document.body.classList.toggle('is-past-header', big && y - body.ry < -canvas.parentElement.offsetTop);
    for (const o of things) {
      if (!o.w) continue; // the menu button on desktop, the tabs on phones
      const to = !big ? REST : o.kind === 'header' || (stacked.matches && o.kind === 'title') ? up(o, body) : stacked.matches ? down(o, body) : left(o, body);
      // A loose spring, so that things wobble when they're let go.
      for (let k = 0; k < 5; k++) {
        if (calm.matches) { o.now[k] = to[k]; continue; }
        o.speed[k] += ((to[k] - o.now[k]) * 260 - o.speed[k] * 17) * dt; o.now[k] += o.speed[k] * dt;
        if (Math.abs(to[k] - o.now[k]) > .002 || Math.abs(o.speed[k]) > .02) still = false;
      }
      const [right, lower, turn, wide, tall] = o.now;
      o.el.style.transform = `translate(${right}px, ${lower}px) rotate(${turn}deg) scale(${wide}, ${tall})`;
    }
    resting = !big && still;
    if (resting) for (const o of things) { o.el.style.transform = ''; o.now = [...REST]; o.speed.fill(0); }
  };
}
