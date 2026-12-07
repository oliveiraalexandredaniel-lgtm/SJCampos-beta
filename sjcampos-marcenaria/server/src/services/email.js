import { escaparHtml, umaLinha } from '../utils/sanitizar.js';

/**
 * Link do WhatsApp do cliente (https://wa.me/55DDDNUMERO), montado somente com dígitos.
 * Retorna '' se o número não parecer um telefone brasileiro.
 */
export function linkWhatsAppCliente(telefone) {
  let numero = String(telefone ?? '').replace(/\D/g, '');
  if (numero.length === 10 || numero.length === 11) numero = `55${numero}`;
  return /^55\d{10,11}$/.test(numero) ? `https://wa.me/${numero}` : '';
}

const formatarData = (iso) =>
  new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })
    .format(new Date(iso));

/** Monta assunto, HTML e texto do e-mail. Todo dado do cliente é escapado no HTML. */
export function montarEmail(pedido) {
  const whatsapp = linkWhatsAppCliente(pedido.telefone);
  const linhas = [
    ['Nome', pedido.nome],
    ['Telefone', pedido.telefone],
    ['E-mail', pedido.email],
    ['Ambiente', pedido.ambiente],
  ];

  const tabela = linhas
    .map(([rotulo, valor]) => `
      <tr>
        <td style="padding:8px 12px;color:#6b665c;width:120px;vertical-align:top">${escaparHtml(rotulo)}</td>
        <td style="padding:8px 12px;color:#1a1a1a;font-weight:600">${escaparHtml(valor)}</td>
      </tr>`)
    .join('');

  const botao = whatsapp
    ? `<p style="margin:24px 0 0"><a href="${escaparHtml(whatsapp)}" style="display:inline-block;padding:12px 22px;background:#d4af37;color:#0d0d0d;text-decoration:none;font-weight:700;border-radius:6px">Responder pelo WhatsApp</a></p>`
    : '';

  const html = `<!doctype html>
<html lang="pt-BR"><body style="margin:0;padding:24px;background:#f3f0e9;font-family:Arial,Helvetica,sans-serif">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-top:3px solid #d4af37;padding:28px">
    <h1 style="margin:0 0 4px;font-size:20px;color:#0d0d0d">Novo pedido de orçamento #${escaparHtml(pedido.id)}</h1>
    <p style="margin:0 0 20px;color:#6b665c;font-size:13px">Recebido em ${escaparHtml(formatarData(pedido.criadoEm))}</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px">${tabela}</table>
    <p style="margin:20px 0 6px;color:#6b665c;font-size:13px">Descrição / medidas</p>
    <div style="white-space:pre-wrap;padding:14px;background:#f7f5f0;color:#1a1a1a;font-size:14px;line-height:1.6">${escaparHtml(pedido.descricao)}</div>
    ${botao}
  </div>
</body></html>`;

  const text = [
    `Novo pedido de orçamento #${pedido.id}`,
    ...linhas.map(([rotulo, valor]) => `${rotulo}: ${valor}`),
    '',
    'Descrição / medidas:',
    pedido.descricao,
    ...(whatsapp ? ['', `WhatsApp do cliente: ${whatsapp}`] : []),
  ].join('\n');

  const subject = umaLinha(`Novo orçamento #${pedido.id} — ${pedido.ambiente} (${pedido.nome})`, 150);
  return { subject, html, text };
}

/**
 * Cria a função que notifica a marcenaria. Retorna true quando o Resend confirma o envio
 * e false quando o envio está desativado; lança erro se falhar. Quem chama deve tratar o erro:
 * uma falha no e-mail nunca pode desfazer um pedido já salvo.
 */
export function createNotificador({ provider, resendApiKey, destino, remetente }, { fetchImpl = fetch } = {}) {
  if (provider !== 'resend') {
    // Retorna false: nada foi enviado, então o pedido continua como "e-mail pendente".
    return async () => {
      console.warn('[email] provedor desativado (EMAIL_PROVIDER=none): nada foi enviado.');
      return false;
    };
  }

  return async function notificar(pedido) {
    const { subject, html, text } = montarEmail(pedido);
    const resposta = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `orcamento-${pedido.id}`,
      },
      body: JSON.stringify({ from: remetente, to: [destino], reply_to: pedido.email, subject, html, text }),
      signal: AbortSignal.timeout(10_000),
    });
    // Não registramos o corpo da resposta nem dados do cliente nos logs.
    if (!resposta.ok) throw new Error(`Resend respondeu HTTP ${resposta.status}`);
    return true; // confirmado pelo Resend
  };
}
