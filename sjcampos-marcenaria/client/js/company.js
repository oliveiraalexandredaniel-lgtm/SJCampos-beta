import { EMPRESA } from './config.js';
import { icone } from './dom.js';
import { linkWhatsApp, numeroWhatsApp } from './whatsapp.js';

const EMAIL_SIMPLES = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

/** Aplica os dados de config.js: selo, canais de contato e ano do rodapé. */
export function initCompany() {
  document.querySelector('[data-year]').textContent = new Date().getFullYear();

  if (EMPRESA.anosExperiencia) {
    document.querySelector('[data-seal-value]').textContent = `${EMPRESA.anosExperiencia}+`;
    document.querySelector('[data-seal-label]').textContent = 'anos de experiência';
  }

  const telefone = String(EMPRESA.telefone ?? '').replace(/\D/g, '');
  const email = String(EMPRESA.email ?? '').trim();

  // [ícone, texto exibido, link]. Os links só recebem valores validados ou montados com dígitos.
  const canais = [
    ['phone', EMPRESA.telefone, telefone.length >= 10 ? `tel:+${telefone.length <= 11 ? '55' : ''}${telefone}` : ''],
    ['message-circle', numeroWhatsApp() && `WhatsApp: ${EMPRESA.whatsapp}`, linkWhatsApp('Olá! Vim pelo site da SJCampos.')],
    ['mail', email, EMAIL_SIMPLES.test(email) ? `mailto:${email}` : ''],
    ['map-pin', EMPRESA.endereco, ''],
  ];

  const list = document.querySelector('[data-channels]');
  const itens = [];
  for (const [nome, texto, href] of canais) {
    if (!texto) continue;
    const item = document.createElement('li');
    item.append(icone(nome));
    if (href) {
      const link = document.createElement('a');
      link.href = href;
      link.textContent = texto; // textContent: nada é interpretado como HTML
      if (href.startsWith('https:')) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      item.append(link);
    } else {
      item.append(document.createTextNode(texto));
    }
    itens.push(item);
  }
  list.prepend(...itens);
  list.hidden = !list.children.length;
}
