// While the broccoli loads, an ink drawing of it stands in its place. The drawing then bounces once and fills with color.
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// A quick crouch, then let go: a spring that swings at one steady, fast beat and dies down by itself. Times are in milliseconds.
const CROUCH = { depth: .15, time: 110 }, BEAT = 235, CALM = 165, LENGTH = 640;
const height = ms => ms < CROUCH.time ? 1 - CROUCH.depth * Math.sin(ms / CROUCH.time * Math.PI / 2)
  : 1 - CROUCH.depth * Math.exp((CROUCH.time - ms) / CALM) * Math.cos((ms - CROUCH.time) / BEAT * Math.PI * 2);
const BOUNCE = Array.from({ length: 65 }, (_, k) => { const y = k < 64 ? height(k / 64 * LENGTH) : 1; return { scale: `${1 - (y - 1) * .75} ${y}` }; });
const COLOR = { delay: 50, duration: 290, easing: 'ease-in-out', fill: 'both' };

// Shows the drawing, and returns a function to call with the loaded broccoli.
export function intro(box, canvas, place) {
  const figure = canvas.parentElement;
  // It draws itself on the first visit only, not each time you come back to the page.
  try { box.classList.toggle('is-drawn', !!sessionStorage.homeDrawn); sessionStorage.homeDrawn = 1; } catch { /* storage is off, so draw it again */ }
  const put = () => {
    if (!canvas.clientWidth) return;
    const { x, y, size } = place(canvas.clientWidth, canvas.clientHeight);
    box.style.cssText = `visibility: visible; left: ${x}px; top: ${y}px; width: ${size * 1.4}px`; // the drawing is 1.4 times as wide as the broccoli is tall
    figure.style.transformOrigin = `${x + size * .11}px ${y + size * .47}px`; // where the stalk meets the ground
  };
  const watch = new ResizeObserver(put); watch.observe(canvas); put();

  return async scene => {
    if (!calm.matches) {
      // Resizing past the phone width swaps the drawings and cancels these, which is fine.
      await Promise.all([...box.querySelectorAll('.line, .mouth')].flatMap(o => o.getAnimations()).map(a => a.finished.catch(() => {})));
      canvas.animate({ opacity: [0, 1] }, COLOR); box.classList.add('is-leaving');
      // Both move as one, and the ink stays on top until the color is all there.
      await figure.animate(BOUNCE, LENGTH).finished;
    }
    canvas.classList.add('is-ready'); for (const a of canvas.getAnimations()) a.cancel();
    watch.disconnect(); box.remove(); scene.start();
  };
}
