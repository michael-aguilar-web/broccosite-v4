// Joins the links to the broccoli: pointing at a link scans it and colors the page.
import { intro } from './intro.js';
import { shoving } from './shove.js';

const stage = document.getElementById('home-stage'), canvas = document.getElementById('home-broccoli'), line = document.getElementById('home-scan');
const title = stage.querySelector('h1'), names = document.querySelector('.home-links'), links = [...document.querySelectorAll('.home-links a')], tour = [...names.querySelectorAll('a')], bottom = document.querySelector('.home-links--inactive');
const stacked = matchMedia('(max-width: 51.25rem)'), noHover = matchMedia('(hover: none)'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const LINGER = 2500; // how long the broccoli stays as you left it
const introducing = intro(document.getElementById('home-intro'), canvas, place);
let scene = null, on = null, timer, resting, lingering = false, held = false;

function choose(link) {
  if (link === on) return;
  on?.classList.remove('is-on'); link?.classList.add('is-on'); on = link;
  stage.classList.toggle('is-scanning', !!link);
  document.body.style.setProperty('--home-ground', link?.dataset.ground ?? '');
  line.style.background = link?.dataset.color ?? '#2c7a06';
  scene?.show(link?.dataset.view ?? 'skin');
}
const stop = () => { clearInterval(timer); timer = null; };

// One countdown does it all: the broccoli turns back to the front at its normal size, and goes green again once you've left its link.
const rest = () => { scene?.recenter(); if (lingering) choose(null); };
const wait = () => { clearTimeout(resting); if (!held) resting = setTimeout(rest, LINGER); };
const leave = () => { lingering = true; wait(); };
// Holding the broccoli pauses the countdown, and letting go starts it over.
const onhands = holding => { held = holding; wait(); };
// Only the green broccoli has swirls for eyes, so a phone's walk through the scans waits while it's dizzy.
let dizzy = false; const ondizzy = is => { dizzy = is; if (is && timer) choose(null); };

for (const link of links) {
  const enter = () => { stop(); lingering = false; choose(link); };
  link.addEventListener('pointerenter', e => e.pointerType === 'mouse' && enter());
  link.addEventListener('pointerleave', e => e.pointerType === 'mouse' && leave());
  link.addEventListener('pointerdown', enter);
  link.addEventListener('focus', () => link.matches(':focus-visible') && enter());
  link.addEventListener('blur', leave);
}

// The canvas reaches up behind the header, so that the broccoli can too.
function place(W, H) { const spot = placeInStage(W, H); return { ...spot, y: spot.y - canvas.parentElement.offsetTop }; }
function placeInStage(W, H) {
  if (!stacked.matches) {
    // From level with the greeting down to the last row of links, unless that would crowd the greeting.
    const top = title.offsetTop + title.offsetHeight * .1, size = Math.min(bottom.offsetTop + bottom.offsetHeight * .7 - top, W * .52, 640);
    const edge = title.parentElement.getBoundingClientRect().right - canvas.getBoundingClientRect().left;
    return { x: edge - size / 2, y: top + size / 2, size, lens: 2.6 }; // the drawings that show while it loads were made with these two lenses
  }
  const top = title.offsetTop + title.offsetHeight + 14, end = tour[0].offsetTop - 10, size = Math.max(80, Math.min(end - top, W * .86));
  return { x: W / 2, y: (top + end) / 2, size, lens: 6 };
}

function onscan(y, at, left, right) {
  line.style.opacity = y === null ? 0 : 1; if (y === null) return;
  line.style.width = `${right - left}px`; line.style.transform = `translate(${left}px, ${y + canvas.parentElement.offsetTop}px)`;
}

const next = () => { stop(); choose(tour[tour.indexOf(on) + 1] ?? null); if (!noHover.matches) leave(); };

// The links work before any of this arrives, so the 3D code loads on its own.
import('./scene.js').then(async ({ broccoli }) => {
  const made = await broccoli(canvas, { place, onscan, onhands, ontap: next, ondizzy, onframe: shoving(canvas) });
  if (!made) return;
  await introducing(made); scene = made;
  if (on) scene.show(on.dataset.view);
  // Nothing can hover on a phone, so there it walks through the scans until someone touches a link.
  else if (noHover.matches && !calm.matches) timer = setInterval(() => { if (dizzy) return; const k = tour.indexOf(on) + 1, link = [...tour.slice(k), ...tour.slice(0, k)].find(a => scene.has(a.dataset.view)); if (link) choose(link); }, 2600);
}).catch(() => { canvas.hidden = true; });
