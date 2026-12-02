export function initNavbar() {
  const navbar = document.querySelector('[data-navbar]');
  const toggle = navbar.querySelector('.navbar__toggle');
  const links = [...navbar.querySelectorAll('ul a')];
  const sections = links.map((link) => document.querySelector(link.hash));

  function setMenu(open) {
    navbar.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  }

  function update() {
    navbar.classList.toggle('is-scrolled', window.scrollY > 24);

    // Seção ativa: a última (na ordem da página) cujo topo passou da linha de leitura.
    const line = window.innerHeight * 0.4;
    let current = null;
    let best = -Infinity;
    sections.forEach((section, i) => {
      const { top } = section.getBoundingClientRect();
      if (top <= line && top > best) {
        best = top;
        current = links[i];
      }
    });
    const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    if (atEnd) current = links.at(-1);
    links.forEach((link) => {
      if (link === current) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  }

  toggle.addEventListener('click', () => setMenu(!navbar.classList.contains('is-open')));
  navbar.addEventListener('click', (event) => {
    if (event.target.closest('a')) setMenu(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && navbar.classList.contains('is-open')) {
      setMenu(false);
      toggle.focus();
    }
  });
  window.matchMedia('(min-width: 1021px)').addEventListener('change', () => setMenu(false));
  window.addEventListener('scroll', update, { passive: true });
  update();
}
