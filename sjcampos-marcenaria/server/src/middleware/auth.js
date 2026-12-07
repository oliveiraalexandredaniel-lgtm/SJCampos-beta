import { createHash, timingSafeEqual } from 'node:crypto';

const hash = (valor) => createHash('sha256').update(valor).digest();

/**
 * Exige "Authorization: Bearer <ADMIN_API_TOKEN>".
 * Sem token configurado, a rota se comporta como inexistente (404).
 * A comparação é em tempo constante (hash dos dois lados, mesmo tamanho).
 */
export function exigirTokenAdmin(tokenEsperado) {
  return (req, res, next) => {
    if (!tokenEsperado) return res.status(404).json({ ok: false, mensagem: 'Rota não encontrada.' });

    const [esquema, token = ''] = (req.get('authorization') || '').split(' ');
    const valido = esquema?.toLowerCase() === 'bearer' && timingSafeEqual(hash(token), hash(tokenEsperado));
    if (!valido) {
      return res.status(401).set('WWW-Authenticate', 'Bearer').json({ ok: false, mensagem: 'Não autorizado.' });
    }
    next();
  };
}
