import { EMPRESA } from './config.js';
import { icone } from './dom.js';
import { linkWhatsApp, numeroWhatsApp } from './whatsapp.js';

const EMAIL_SIMPLES = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

/** Preenche CNPJ, canais de contato (config.js) e o ano do rodapé. Usa apenas textContent. */
function iniciar() {
  document.querySelector('[data-year]').textContent = new Date().getFullYear();

  const cnpj = String(EMPRESA.cnpj ?? '').trim();
  if (cnpj) {
    document.querySelector('[data-cnpj-valor]').textContent = cnpj;
    document.querySelector('[data-cnpj]').hidden = false;
  }

  const email = String(EMPRESA.email ?? '').trim();
  const telefone = String(EMPRESA.telefone ?? '').replace(/\D/g, '');
  const canais = [
    ['mail', email, EMAIL_SIMPLES.test(email) ? `mailto:${email}` : ''],
    [
      'message-circle',
      numeroWhatsApp() && `WhatsApp: ${EMPRESA.whatsapp}`,
      linkWhatsApp('Olá! Gostaria de falar sobre os meus dados pessoais (LGPD).'),
    ],
    ['phone', EMPRESA.telefone, telefone.length >= 10 ? `tel:+${telefone.length <= 11 ? '55' : ''}${telefone}` : ''],
  ];

  const lista = document.querySelector('[data-contatos]');
  for (const [nome, texto, href] of canais) {
    if (!texto) continue;
    const item = document.createElement('li');
    item.append(icone(nome));
    if (href) {
      const link = document.createElement('a');
      link.href = href;
      link.textContent = texto;
      if (href.startsWith('https:')) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      item.append(link);
    } else {
      item.append(document.createTextNode(texto));
    }
    lista.append(item);
  }

  if (lista.children.length) {
    lista.hidden = false;
    document.querySelector('[data-contatos-vazio]').hidden = true;
  }
}

try {
  iniciar();
} catch (erro) {
  console.error('[privacidade]', erro);
}
