/** notificacao.js
 * Fluxo de notificação de um pedido já salvo:
 *   1. envia o e-mail e o alerta opcional no WhatsApp (CallMeBot);
 *   2. se o provedor de e-mail confirmar, marca email_enviado = TRUE;
 *   3. se o e-mail falhar, registra [ALERTA_EMAIL_FALHOU] e tenta o aviso por webhook.
 * Nunca lança erro: o pedido já está no banco e a resposta ao cliente não depende disto.
 * Os logs trazem o ID e o motivo, nunca dados pessoais do cliente.
 */
export async function processarNotificacao({ pedido, db, notificar, alertar, fetchImpl = fetch }) {
  // Dispara o aviso no WhatsApp em segundo plano sem bloquear o fluxo do e-mail
  notificarWhatsApp(pedido, fetchImpl);

  let enviado = false;

  try {
    enviado = (await notificar(pedido)) === true;
  } catch (erro) {
    registrarAlerta('ALERTA_EMAIL_FALHOU', { pedidoId: pedido.id, erro: erro.message });
    try {
      await alertar({ pedido, motivo: erro.message });
    } catch (erroAlerta) {
      registrarAlerta('ALERTA_WEBHOOK_FALHOU', { pedidoId: pedido.id, erro: erroAlerta.message });
    }
    return;
  }

  if (!enviado) return; // envio desativado: o pedido segue como pendente

  try {
    await db.marcarEmailEnviado(pedido.id);
  } catch (erro) {
    // O e-mail saiu, mas o banco não registrou: o pedido pode aparecer como pendente por engano.
    registrarAlerta('ERRO_MARCAR_EMAIL_ENVIADO', { pedidoId: pedido.id, erro: erro.message });
  }
}

async function notificarWhatsApp(pedido, fetchImpl = fetch) {
  const phone = (process.env.WHATSAPP_PHONE || '').replace(/\D/g, '');
  const apikey = (process.env.CALLMEBOT_API_KEY || '').trim();
  if (!phone || !apikey) return;

  const texto = [
    `🪵 *Novo orçamento #${pedido.id} — SJCampos*`,
    `*Cliente:* ${pedido.nome}`,
    `*Telefone:* ${pedido.telefone}`,
    `*Ambiente:* ${pedido.ambiente}`,
    'Abra o e-mail da marcenaria para ver as medidas e responder.',
  ].join('\n');

  const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(texto)}&apikey=${encodeURIComponent(apikey)}`;

  try {
    const resposta = await fetchImpl(url, { signal: AbortSignal.timeout(10_000) });
    if (!resposta.ok) {
      registrarAlerta('ALERTA_WHATSAPP_FALHOU', { pedidoId: pedido.id, status: resposta.status });
    }
  } catch (erro) {
    registrarAlerta('ALERTA_WHATSAPP_FALHOU', { pedidoId: pedido.id, erro: erro.message });
  }
}

function registrarAlerta(evento, detalhes) {
  console.error(`[${evento}] ${JSON.stringify({ ...detalhes, em: new Date().toISOString() })}`);
}