const VERIFICACAO_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const CAMPO_TOKEN = 'cf-turnstile-response';

const resposta = (res, status, mensagem) => res.status(status).json({ ok: false, mensagem });

/**
 * Valida o token do Cloudflare Turnstile no servidor (siteverify).
 *
 * - Token ausente ou recusado: 400 / 403.
 * - Cloudflare fora do ar ou lenta: 503 (o pedido não é aceito sem verificação).
 * - Sem TURNSTILE_SECRET_KEY: somente fora de produção, passa com aviso (a configuração
 *   já impede a inicialização em produção sem a chave).
 *
 * O campo do token sempre é removido do corpo, para não atrapalhar a validação estrita.
 */
export function verificarTurnstile({ secretKey, isProduction }, { fetchImpl = fetch } = {}) {
  let avisou = false;

  return async (req, res, next) => {
    const token = req.body?.[CAMPO_TOKEN];
    if (req.body && typeof req.body === 'object') delete req.body[CAMPO_TOKEN];

    if (!secretKey) {
      if (isProduction) return resposta(res, 503, 'Verificação de segurança indisponível.');
      if (!avisou) {
        avisou = true;
        console.warn('[turnstile] TURNSTILE_SECRET_KEY ausente: verificação ignorada (somente desenvolvimento).');
      }
      return next();
    }

    if (typeof token !== 'string' || token.length < 10 || token.length > 2048) {
      return resposta(res, 400, 'Confirme a verificação de segurança e tente novamente.');
    }

    let resultado;
    try {
      const resp = await fetchImpl(VERIFICACAO_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ secret: secretKey, response: token, remoteip: req.ip ?? '' }),
        signal: AbortSignal.timeout(8_000),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      resultado = await resp.json();
    } catch (erro) {
      console.error(`[turnstile] falha ao consultar a Cloudflare: ${erro.message}`);
      return resposta(res, 503, 'Não foi possível verificar a segurança agora. Tente novamente em instantes ou fale conosco pelo WhatsApp.');
    }

    if (resultado?.success !== true) {
      console.warn(`[turnstile] token recusado: ${(resultado?.['error-codes'] ?? []).join(',') || 'sem código'}`);
      return resposta(res, 403, 'Não foi possível confirmar a verificação de segurança. Atualize a página e tente novamente.');
    }
    next();
  };
}
