/**
 * Carrossel sobre scroll-snap nativo (toque fluido no celular),
 * com setas, indicadores, teclado e arraste com o mouse.
 */
export function initCarousel() {
  const root = document.querySelector('[data-carousel]');
  const section = root.closest('section');
  const track = root.querySelector('.carousel__track');
  const slides = [...track.children];
  const prev = section.querySelector('[data-prev]');
  const next = section.querySelector('[data-next]');
  const dotsBox = root.querySelector('[data-dots]');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let positions = [];
  let index = 0;
  let drag = null;
  let suppressClick = false;

  /** Posições de parada possíveis (sem repetir as do final). */
  function measure() {
    const max = track.scrollWidth - track.clientWidth;
    const origin = slides[0].offsetLeft;
    positions = [];
    for (const slide of slides) {
      const position = Math.min(slide.offsetLeft - origin, max);
      if (!positions.length || position - positions.at(-1) > 2) positions.push(position);
    }
    dotsBox.replaceChildren(
      ...positions.map((_, i) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'carousel__dot';
        dot.setAttribute('aria-label', `Ir para o destaque ${i + 1}`);
        dot.addEventListener('click', () => goTo(i));
        return dot;
      }),
    );
    sync();
  }

  function nearest() {
    const x = track.scrollLeft;
    return positions.reduce((best, p, i) => (Math.abs(p - x) < Math.abs(positions[best] - x) ? i : best), 0);
  }

  function paint() {
    [...dotsBox.children].forEach((dot, i) => dot.setAttribute('aria-current', String(i === index)));
    prev.disabled = index === 0;
    next.disabled = index === positions.length - 1;
  }

  function sync() {
    index = nearest();
    paint();
  }

  function goTo(target) {
    index = Math.max(0, Math.min(target, positions.length - 1));
    track.scrollTo({ left: positions[index], behavior: reduced.matches ? 'auto' : 'smooth' });
    paint();
  }

  prev.addEventListener('click', () => goTo(index - 1));
  next.addEventListener('click', () => goTo(index + 1));
  track.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    goTo(index + (event.key === 'ArrowRight' ? 1 : -1));
  });

  let timer;
  track.addEventListener('scroll', () => {
    clearTimeout(timer);
    timer = setTimeout(sync, 90);
  }, { passive: true });

  // Arraste com mouse (o toque usa a rolagem nativa).
  track.addEventListener('pointerdown', (event) => {
    suppressClick = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    drag = { x: event.clientX, left: track.scrollLeft, start: nearest(), moved: false };
  });
  window.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const delta = event.clientX - drag.x;
    if (!drag.moved && Math.abs(delta) < 6) return;
    drag.moved = true;
    track.classList.add('is-dragging');
    track.scrollLeft = drag.left - delta;
  });
  function release(event) {
    if (!drag) return;
    const { moved, start, x } = drag;
    drag = null;
    if (!moved) return;
    suppressClick = true;
    const delta = event.clientX - x;
    let target = nearest();
    if (target === start && Math.abs(delta) > 60) target = start - Math.sign(delta);
    goTo(target);
    // Reativa o snap só depois da animação, para não haver salto.
    setTimeout(() => track.classList.remove('is-dragging'), 450);
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  // Um arraste não deve acionar o botão sob o cursor.
  track.addEventListener('click', (event) => {
    if (!suppressClick) return;
    suppressClick = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);

  new ResizeObserver(measure).observe(track);
}
