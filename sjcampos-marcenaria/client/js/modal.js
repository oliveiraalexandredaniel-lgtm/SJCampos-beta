/** Abre o modal a partir de qualquer elemento com data-quote (valor = ambiente). */
export function initModal() {
  const modal = document.querySelector('[data-modal]');
  if (typeof modal.showModal !== 'function') return; // o link segue para #contato

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-quote]');
    if (!trigger) return;
    event.preventDefault();
    const select = modal.querySelector('select[name="ambiente"]');
    if (trigger.dataset.quote) {
      select.value = trigger.dataset.quote;
      select.dispatchEvent(new Event('input', { bubbles: true }));
    }
    modal.showModal();
  });

  modal.querySelector('[data-close]').addEventListener('click', () => modal.close());

  // Fecha ao clicar fora, sem fechar quando o usuário só arrasta uma seleção de texto.
  let pressedOutside = false;
  modal.addEventListener('pointerdown', (event) => { pressedOutside = event.target === modal; });
  modal.addEventListener('click', (event) => {
    if (pressedOutside && event.target === modal) modal.close();
  });
}
