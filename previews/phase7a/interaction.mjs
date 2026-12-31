const menu = document.querySelector('[data-menu]');
const nav = document.querySelector('#main-nav');
const discover = document.querySelector('.discover');
const compact = matchMedia('(max-width:900px)');
const summary = discover.querySelector('summary');
const form = document.querySelector('[data-search]');
const submit = form?.querySelector('[type="submit"]');
const fields = form ? [...form.querySelectorAll('select')] : [];
const status = form?.querySelector('[data-search-status]');
const plan = document.querySelector('[data-reveal]');
let returningFromMenu = false;
let menuRequested = false;
let returningFocus;

function setMenu(open) {
  nav.toggleAttribute('data-open', open);
  menu.setAttribute('aria-expanded', String(open));
  menu.firstChild.textContent = open ? 'Close ' : 'Menu ';
  if (!open) discover.open = false;
}

function setDisclosure(open, focus) {
  menuRequested = open;
  if (open && !history.state?.phase7Menu && !returningFromMenu) history.pushState({ ...history.state, phase7Menu: true }, '');
  if (!open && history.state?.phase7Menu && !returningFromMenu) {
    returningFromMenu = true;
    returningFocus = focus;
    history.back();
  }
  if (focus) focus.focus({ preventScroll: true });
}

menu.addEventListener('click', () => {
  const open = !nav.hasAttribute('data-open');
  setMenu(open);
  setDisclosure(open, !open && menu);
});
summary.addEventListener('click', (event) => {
  event.preventDefault();
  discover.open = !discover.open;
  if (!compact.matches) setDisclosure(discover.open);
});

function dismiss(focus = true) {
  if (discover.open && compact.matches) {
    discover.open = false;
    if (focus) summary.focus();
  } else if (nav.hasAttribute('data-open')) {
    setMenu(false);
    setDisclosure(false, focus && menu);
  } else if (discover.open) {
    discover.open = false;
    setDisclosure(false, focus && summary);
  }
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  if (discover.open || nav.hasAttribute('data-open')) {
    event.preventDefault();
    dismiss();
  } else if (form?.contains(document.activeElement)) {
    form.reset();
    status.textContent = 'Previous selections restored.';
  }
});
document.addEventListener('click', (event) => {
  if (!event.target.closest('.masthead') && nav.hasAttribute('data-open')) {
    discover.open = false;
    dismiss(document.activeElement.matches('body, main') || nav.contains(document.activeElement));
  } else if (!compact.matches && !discover.contains(event.target) && discover.open) {
    dismiss(document.activeElement.matches('body, main') || discover.contains(document.activeElement));
  }
});
nav.addEventListener('click', (event) => {
  const link = event.target.closest('a');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (history.state?.phase7Menu) {
    event.preventDefault();
    window.addEventListener('popstate', () => location.assign(link.href), { once: true });
  }
  setMenu(false);
  setDisclosure(false);
});
compact.addEventListener('change', () => {
  setMenu(false);
  setDisclosure(false);
});
window.addEventListener('popstate', () => {
  if (returningFromMenu) {
    returningFromMenu = false;
    if (menuRequested) setDisclosure(true);
    else if (returningFocus) {
      const target = returningFocus;
      requestAnimationFrame(() => target.focus({ preventScroll: true }));
    }
    returningFocus = null;
    return;
  }
  const origin = nav.hasAttribute('data-open') ? menu : discover.open ? summary : null;
  setMenu(false);
  menuRequested = false;
  origin?.focus({ preventScroll: true });
});

form?.addEventListener('submit', () => {
  history.replaceState({ ...history.state, phase7Search: fields.map((select) => select.value), x: scrollX, y: scrollY }, '');
  submit.disabled = true;
  submit.querySelector('span').textContent = 'Searching…';
  status.textContent = 'Searching properties.';
});
function restore() {
  if (!submit) return;
  submit.disabled = false;
  submit.querySelector('span').textContent = submit.dataset.label;
  status.textContent = '';
  const previous = history.state?.phase7Search;
  if (previous) {
    fields.forEach((select, index) => {
      select.value = previous[index];
      for (const option of select.options) option.defaultSelected = option.value === previous[index];
    });
    submit.focus({ preventScroll: true });
    requestAnimationFrame(() => scrollTo(history.state.x, history.state.y));
  }
}
window.addEventListener('pageshow', restore);

if (plan && 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const reveal = new IntersectionObserver(([entry], observer) => {
    if (!entry.isIntersecting) return;
    plan.classList.add('in-view');
    observer.disconnect();
  }, { threshold: .25 });
  reveal.observe(plan);
}
