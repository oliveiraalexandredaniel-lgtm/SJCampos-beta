/**
 * Fluxo de notificação de um pedido já salvo:
 *   1. envia o e-mail;
 *   2. se o provedor confirmar, marca email_enviado = TRUE;
 *   3. se falhar, registra [ALERTA_EMAIL_FALHOU] e tenta o aviso por webhook.
 * Nunca lança erro: o pedido já está no banco e a resposta ao cliente não depende disto.
 * Os logs trazem o ID e o motivo, nunca dados pessoais do cliente.
 */
export async function processarNotificacao({ pedido, db, notificar, alertar }) {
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

function registrarAlerta(evento, detalhes) {
  console.error(`[${evento}] ${JSON.stringify({ ...detalhes, em: new Date().toISOString() })}`);
}
