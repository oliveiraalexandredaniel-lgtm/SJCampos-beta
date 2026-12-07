import { rateLimit } from 'express-rate-limit';

function criar({ janelaMs, max }, mensagem, extras = {}) {
  return rateLimit({
    windowMs: janelaMs,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({ ok: false, mensagem }),
    ...extras,
  });
}

export const limiteGlobalApi = (limite) =>
  criar(limite, 'Muitas requisições. Aguarde alguns minutos e tente novamente.');

export const limitePedidos = (limite) =>
  criar(
    limite,
    'Você já enviou vários pedidos recentemente. Aguarde cerca de 30 minutos ou fale conosco pelo WhatsApp.',
  );

// Somente respostas com erro contam: protege contra adivinhação do token sem punir o uso normal.
export const limiteTentativasAdmin = (limite) =>
  criar(limite, 'Muitas tentativas. Aguarde alguns minutos.', { skipSuccessfulRequests: true });
