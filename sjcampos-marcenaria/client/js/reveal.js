/** Revela os elementos .reveal quando entram na tela. */
export function initReveal() {
  if (!('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        // Também revela o que já ficou acima da tela (ex.: salto por âncora).
        if (!entry.isIntersecting && entry.boundingClientRect.top > 0) continue;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
  );

  document.documentElement.classList.add('has-reveal');
  document.querySelectorAll('.reveal').forEach((element) => observer.observe(element));
}
