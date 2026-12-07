import { linkWhatsAppCliente } from './email.js';

/**
 * Aviso secundário por webhook (Discord, Telegram, Slack, n8n...), usado quando o e-mail falha.
 * O corpo traz "content" (Discord) e "text" (Slack/Telegram) com a mesma mensagem, além de
 * campos estruturados para automações (n8n). Por padrão NÃO envia dados pessoais do cliente.
 */
export function createAlertador({ webhookUrl, incluirContato = false }, { fetchImpl = fetch } = {}) {
  if (!webhookUrl) return async () => false;

  return async function alertar({ pedido, motivo }) {
    const linhas = [
      `⚠️ SJCampos: o e-mail do pedido #${pedido.id} NÃO foi enviado.`,
      `Ambiente: ${pedido.ambiente}`,
      `Motivo: ${motivo}`,
    ];
    if (incluirContato) {
      linhas.push(`Cliente: ${pedido.nome}`, `Telefone: ${pedido.telefone}`);
      const whatsapp = linkWhatsAppCliente(pedido.telefone);
      if (whatsapp) linhas.push(`WhatsApp: ${whatsapp}`);
    }
    linhas.push('Veja todos os pendentes em GET /api/orcamentos/pendentes-email');
    const mensagem = linhas.join('\n');

    const resposta = await fetchImpl(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: mensagem,
        text: mensagem,
        evento: 'email_falhou',
        pedidoId: pedido.id,
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!resposta.ok) throw new Error(`Webhook respondeu HTTP ${resposta.status}`);
    return true;
  };
}
