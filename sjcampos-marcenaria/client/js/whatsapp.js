import { EMPRESA } from './config.js';
import { icone } from './dom.js';

/** Número do WhatsApp da empresa só com dígitos e com o 55 do Brasil ('' se não configurado). */
export function numeroWhatsApp(valor = EMPRESA.whatsapp) {
  let numero = String(valor ?? '').replace(/\D/g, '');
  if (numero.length === 10 || numero.length === 11) numero = `55${numero}`;
  return /^\d{12,13}$/.test(numero) ? numero : '';
}

/** https://wa.me/<número>?text=<mensagem> ('' se o WhatsApp não estiver configurado). */
export function linkWhatsApp(mensagem) {
  const numero = numeroWhatsApp();
  return numero ? `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}` : '';
}

/** Mensagem pré-preenchida com os dados do pedido que acabou de ser enviado. */
export function mensagemDoPedido(dados, protocolo) {
  const descricao = String(dados.descricao ?? '').slice(0, 600);
  return [
    'Olá, SJCampos! Acabei de enviar um pedido de orçamento pelo site.',
    protocolo ? `Protocolo nº ${protocolo}` : '',
    '',
    `Nome: ${dados.nome}`,
    `Ambiente: ${dados.ambiente}`,
    `Projeto: ${descricao}`,
  ].filter((linha, i, todas) => linha !== '' || todas[i - 1] !== '').join('\n');
}

/** Botão flutuante discreto no canto inferior direito (só aparece com o WhatsApp configurado). */
export function initWhatsApp() {
  const href = linkWhatsApp('Olá! Vim pelo site da SJCampos e gostaria de um orçamento.');
  if (!href) return;

  const botao = document.createElement('a');
  botao.className = 'wa-float';
  botao.href = href;
  botao.target = '_blank';
  botao.rel = 'noopener noreferrer';
  botao.setAttribute('aria-label', 'Conversar pelo WhatsApp');
  botao.title = 'Conversar pelo WhatsApp';
  botao.append(icone('message-circle'));
  document.body.append(botao);
}
