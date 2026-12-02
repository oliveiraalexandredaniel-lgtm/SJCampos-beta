import { EMPRESA } from './config.js';

/** Aplica os dados de config.js: selo, canais de contato e ano do rodapé. */
export function initCompany() {
  document.querySelector('[data-year]').textContent = new Date().getFullYear();

  if (EMPRESA.anosExperiencia) {
    document.querySelector('[data-seal-value]').textContent = `${EMPRESA.anosExperiencia}+`;
    document.querySelector('[data-seal-label]').textContent = 'anos de experiência';
  }

  const list = document.querySelector('[data-channels]');
  const channels = [['phone', EMPRESA.telefone], ['mail', EMPRESA.email], ['map-pin', EMPRESA.endereco]];
  for (const [icon, value] of channels) {
    if (!value) continue;
    const item = document.createElement('li');
    item.innerHTML = `<svg class="icon" aria-hidden="true"><use href="assets/icons/lucide.svg#${icon}"></use></svg>`;
    item.append(value);
    list.append(item);
  }
  list.hidden = !list.children.length;
}
