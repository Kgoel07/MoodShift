const panes = [...document.querySelectorAll('.landing-pane')];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const gesturePause = 150;
let lastWheelAt = 0;
let gestureUsed = false;
let wheelDistance = 0;
let wheelDirection = 0;
let sliding = false;
let slideTimeout;

function finishSlide() {
  sliding = false;
  clearTimeout(slideTimeout);
}

function currentPane() {
  const midpoint = window.scrollY + window.innerHeight / 2;
  return panes.findIndex(pane => pane.offsetTop <= midpoint && midpoint < pane.offsetTop + pane.offsetHeight);
}

function canScrollInside(pane, direction) {
  const overflow = pane.scrollHeight - pane.clientHeight;
  if (overflow <= 8) return false;
  const remaining = overflow - pane.scrollTop;
  return direction > 0 ? remaining > 2 : pane.scrollTop > 2;
}

// Wheel gestures advance one full pane. Touch and keyboard scrolling keep the
// browser's native snap behavior, and long panes remain normally scrollable.
window.addEventListener('wheel', event => {
  if (event.ctrlKey || event.metaKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
  if (event.target instanceof Element && event.target.closest('select, textarea, [contenteditable="true"]')) return;

  const now = performance.now();
  const direction = Math.sign(event.deltaY);
  if (now - lastWheelAt > gesturePause || direction !== wheelDirection) {
    gestureUsed = false;
    wheelDistance = 0;
  }
  lastWheelAt = now;
  wheelDirection = direction;

  if (sliding || gestureUsed) {
    event.preventDefault();
    return;
  }

  const index = currentPane();
  const pane = panes[index];
  if (!pane || canScrollInside(pane, direction)) return;

  const next = panes[index + direction];
  if (!next) return;

  event.preventDefault();
  const units = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 :
    event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? window.innerHeight : 1;
  wheelDistance += Math.abs(event.deltaY) * units;
  if (wheelDistance < 20) return;

  gestureUsed = true;
  sliding = true;
  window.scrollTo({ top: next.offsetTop, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  slideTimeout = setTimeout(finishSlide, 900);
}, { passive: false });

window.addEventListener('scrollend', finishSlide);
