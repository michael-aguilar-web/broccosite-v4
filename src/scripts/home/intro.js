// While the broccoli loads, an ink drawing of it stands in its place. The drawing then bounces once and fills with color.
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// [width, height, when]: crouch, stretch, settle.
const BOUNCE = [[1, 1, 0], [1.09, .89, .2], [.945, 1.06, .44], [1.035, .965, .65], [.988, 1.014, .83], [1, 1, 1]], LENGTH = 1050;
const COLOR = [.1, .56]; // the part of the bounce when the color comes in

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
      const fade = { duration: LENGTH * (COLOR[1] - COLOR[0]), delay: LENGTH * COLOR[0], easing: 'ease-in-out', fill: 'both' };
      canvas.animate({ opacity: [0, 1] }, fade); box.classList.add('is-leaving');
      // Both move as one, and the ink stays on top until the color is all there.
      await figure.animate(BOUNCE.map(([x, y, offset]) => ({ scale: `${x} ${y}`, offset, easing: 'ease-in-out' })), LENGTH).finished;
    }
    canvas.classList.add('is-ready'); for (const a of canvas.getAnimations()) a.cancel();
    watch.disconnect(); box.remove(); scene.start();
  };
}
