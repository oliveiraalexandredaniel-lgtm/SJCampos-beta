/** Botões "Saiba Mais" dos cards de serviço. */
export function initServices() {
  document.querySelectorAll('[data-more]').forEach((button) => {
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    button.addEventListener('click', () => {
      const open = button.getAttribute('aria-expanded') !== 'true';
      button.setAttribute('aria-expanded', String(open));
      button.querySelector('span').textContent = open ? 'Mostrar menos' : 'Saiba Mais';
      panel.classList.toggle('is-open', open);
      panel.inert = !open;
    });
  });
}
