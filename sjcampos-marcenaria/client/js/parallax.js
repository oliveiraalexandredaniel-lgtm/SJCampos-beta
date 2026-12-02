/** Parallax: o fundo se move mais devagar que o conteúdo (data-parallax = fator). */
export function initParallax() {
  const layer = document.querySelector('[data-parallax]');
  const section = layer.parentElement;
  const factor = Number(layer.dataset.parallax) || 0.4;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let ticking = false;

  function render() {
    ticking = false;
    if (reduced.matches) {
      layer.style.transform = '';
      return;
    }
    // Limita ao tamanho do hero: fora dele não há o que animar.
    const offset = Math.min(Math.max(window.scrollY, 0), section.offsetHeight);
    layer.style.transform = `translate3d(0, ${offset * factor}px, 0)`;
  }

  function schedule() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(render);
  }

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  reduced.addEventListener('change', schedule);
  render();
}
