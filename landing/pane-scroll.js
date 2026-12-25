const panes = [...document.querySelectorAll('.landing-pane')];
const rail = document.querySelector('.section-rail');
const links = [...rail.querySelectorAll('a')];
let active = -1;
let hideTimer;

function updateSection() {
  const midpoint = window.scrollY + window.innerHeight / 2;
  const index = panes.findLastIndex(pane => pane.offsetTop <= midpoint);
  if (index < 0 || index === active) return;

  links[active]?.removeAttribute('aria-current');
  active = index;
  links[index].setAttribute('aria-current', 'location');
  rail.classList.toggle('on-light', panes[index].classList.contains('light'));
}

function showRail() {
  rail.classList.add('visible');
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => rail.classList.remove('visible'), 1300);
}


document.addEventListener('scroll', event => {
  if (event.target === document) updateSection();
  else if (!event.target.classList?.contains('landing-pane')) return;
  showRail();
}, { capture: true, passive: true });

window.addEventListener('resize', updateSection);
window.addEventListener('pageshow', updateSection);
updateSection();

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
let target = 0;
let frame = 0;
let previousTime = 0;
let lastInput = -Infinity;
let direction = 0;
let distance = 0;
let firstStep = true;

function stopSlide() {
  cancelAnimationFrame(frame);
  frame = 0;
  lastInput = -Infinity;
  root.classList.remove('sliding');
}

// Retarget a single animation as input arrives. Cap the initial speed on long
// jumps, then ease into the exact boundary before handing back native snapping.
function slide(time) {
  const elapsed = Math.max(0, Math.min(48, time - previousTime));
  previousTime = time;
  const destination = panes[target].offsetTop;
  const remaining = destination - scrollY;
  if (Math.abs(remaining) <= 2 || reducedMotion.matches) {
    window.scrollTo({ top: destination, behavior: 'instant' });
    frame = 0;
    root.classList.remove('sliding');
    return;
  }
  const step = Math.min(Math.abs(remaining) * (1 - Math.exp(-elapsed / 65)), innerHeight * elapsed / 145);
  // Some displays round fractional scroll deltas to zero near the endpoint.
  window.scrollBy({ top: Math.sign(remaining) * Math.max(1, step), behavior: 'instant' });
  frame = requestAnimationFrame(slide);
}

window.addEventListener('wheel', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
  if (event.target.closest('select, textarea, [contenteditable="true"]')) return;
  const sign = Math.sign(event.deltaY);
  const pane = panes[active];
  if (!frame && pane.scrollHeight > pane.clientHeight + 2) {
    const remaining = sign > 0 ? pane.scrollHeight - pane.clientHeight - pane.scrollTop : pane.scrollTop;
    if (remaining > 1) return;
  }

  event.preventDefault();
  const now = performance.now();
  const reversed = direction !== sign;
  const fresh = reversed || now - lastInput > 135;
  if (fresh) {
    distance = 0;
    firstStep = true;
  }
  if (!frame) target = active;
  lastInput = now;
  direction = sign;
  const units = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 :
    event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? innerHeight : 1;
  distance += Math.min(160, Math.abs(event.deltaY) * units);
  if (distance < (firstStep ? 20 : 265)) return;
  distance = 0;
  const turning = firstStep && frame && (panes[target].offsetTop - scrollY) * sign < 0;
  firstStep = false;
  if (turning) {
    target = active;
    if ((panes[active].offsetTop - scrollY) * sign > 2) return;
  }
  target = Math.max(0, Math.min(panes.length - 1, target + sign));
  if (frame || panes[target].offsetTop === scrollY) return;
  root.classList.add('sliding');
  previousTime = now;
  frame = requestAnimationFrame(slide);
}, { passive: false });

for (const event of ['pointerdown', 'touchstart', 'keydown', 'resize', 'hashchange']) {
  window.addEventListener(event, stopSlide, { passive: true });
}
