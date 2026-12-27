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

window.addEventListener('scroll', () => {
  updateSection();
  showRail();
}, { passive: true });
window.addEventListener('resize', updateSection);
window.addEventListener('pageshow', updateSection);
updateSection();
