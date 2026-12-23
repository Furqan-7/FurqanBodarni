// "Technical skills": an index of tools, linked to the projects that use them. The text lives in
// <template id="skills-template"> in index.html; each skill's data-in names its projects.
(() => {
  const template = document.getElementById('skills-template');
  if (!template) return;

  const root = template.content.firstElementChild.cloneNode(true);
  const $$ = sel => [...root.querySelectorAll(sel)];
  const buttons = $$('.sk-projects button'), skills = $$('.sk-row li'), rows = $$('.sk-row'), note = root.querySelector('.sk-note');
  const STAR = `<svg viewBox="-50 -50 100 100" aria-hidden="true">${[0, 60, 120].map(a =>
    `<path d="M-9 -46 L9 -46 L4.5 0 L9 46 L-9 46 L-4.5 0Z" transform="rotate(${a})"/>`).join('')}</svg>`;

  const usedIn = new Map(skills.map(li => [li, (li.dataset.in || '').split(/\s+/).filter(Boolean)]));
  buttons.forEach(b => { b.insertAdjacentHTML('afterbegin', STAR); b.setAttribute('aria-pressed', 'false'); });
  rows.forEach(row => row.querySelectorAll('li').forEach((li, i) => { 
    li.style.setProperty('--i', i);
    if (!li.dataset.in) return;
    // The star stays on the same line as the last word when a long name wraps
    const words = li.textContent.trim().split(' '), last = words.pop();
    li.innerHTML = `<button type="button" aria-pressed="false">${words.join(' ')} <span>${last}${STAR}</span></button>`;
  }));

  // ---------- Focus: one project, one skill, or nothing ----------
  let pinned = null; // what was clicked: a project's key, a skill's <li>, or null
  const nameOf = key => buttons.find(b => b.dataset.project === key).textContent.trim();
  const defaultNote = note.textContent;

  // target is a project's key, a skill's <li>, or null
  function show(target) {
    const skill = target instanceof Element ? target : null;
    const lit = skill ? usedIn.get(skill) : target ? [target] : [];
    root.classList.toggle('has-focus', lit.length > 0);
    buttons.forEach(b => b.classList.toggle('is-lit', lit.includes(b.dataset.project)));
    skills.forEach(li => li.classList.toggle('is-lit', skill ? li === skill : !!target && usedIn.get(li).includes(target)));

    if (skill) {
      const names = lit.map(nameOf);
      note.textContent = `${skill.textContent.trim()}: used in ${names.length === buttons.length ? 'all ' + names.length + ' projects'
        : names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0]}.`;
    } else if (target) {
      const count = skills.filter(li => usedIn.get(li).includes(target)).length;
      note.innerHTML = `${nameOf(target)} uses ${count} of these ${skills.length}. <a href="#projects" data-project="${target}">See the project</a>`;
    } else note.textContent = defaultNote;
  }

  function pin(target) {
    pinned = pinned === target ? null : target;
    buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.project === pinned)));
    skills.forEach(li => li.firstElementChild && li.firstElementChild.setAttribute('aria-pressed', String(li === pinned)));
    show(pinned);
    // On phones the projects are one line that scrolls sideways: bring the first lit one into view
    const first = buttons.find(b => b.classList.contains('is-lit')), list = root.querySelector('.sk-projects');
    if (first && list.scrollWidth > list.clientWidth) list.scrollTo({ left: first.parentElement.offsetLeft - 16, behavior: 'smooth' });
  }

  const wire = (button, target) => {
    button.addEventListener('click', () => pin(target));
    button.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(target); });
    button.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') show(pinned); });
  };
  buttons.forEach(b => wire(b, b.dataset.project));
  skills.forEach(li => { if (li.firstElementChild) wire(li.firstElementChild, li); });

  // ---------- "See the project" goes to that card ----------
  // On window, in the capture phase: the site's own "#projects" link handler sits on document.
  addEventListener('click', e => {
    const link = e.target.closest && e.target.closest('.sk-note a[data-project]');
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const shot = document.querySelector(`.project-card img.live-shot[data-site="${link.dataset.project}"]`);
    const card = shot && shot.closest('.project-card');
    if (!card) return;
    e.preventDefault();
    e.stopPropagation();
    if (window.lenis && typeof window.lenis.scrollTo === 'function') window.lenis.scrollTo(card, { offset: -130, duration: 1.2 });
    else card.scrollIntoView({ block: 'center' });
  }, true);

  // ---------- Rows arrive once ----------
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    root.classList.add('sk-motion');
    let waiting = rows.length;
    const io = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-in');
      io.unobserve(entry.target);
      // Then drop the entrance styles, so lighting up a stack has no stagger
      if (--waiting === 0) setTimeout(() => root.classList.remove('sk-motion'), 1600);
    }), { threshold: .2 });
    rows.forEach(row => io.observe(row));
  }

  // ---------- Mounting ----------
  // React owns #skills and may rebuild it, so the same element is put back whenever it goes missing.
  function mount() {
    const old = document.querySelector('#skills .skills-container');
    if (!old || root.parentNode === old.parentNode) return;
    old.after(root);
    document.documentElement.classList.add('sk-on');
  }
  mount();
  new MutationObserver(mount).observe(document.body, { childList: true, subtree: true });
})();
