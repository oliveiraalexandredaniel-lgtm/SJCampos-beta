import { Router } from 'express';
import { validarOrcamento } from '../utils/validar.js';

export function createOrcamentosRouter(db) {
  const router = Router();

  router.post('/', (req, res) => {
    const { dados, erros } = validarOrcamento(req.body);
    if (erros) {
      return res.status(400).json({ ok: false, mensagem: 'Revise os campos destacados.', erros });
    }
    const { id, criadoEm } = db.criar(dados);
    res.status(201).json({
      ok: true,
      id,
      criadoEm,
      mensagem: 'Pedido recebido! Entraremos em contato para conversar sobre o seu projeto.',
    });
  });

  // Beta: listagem simples, sem autenticação. Proteger antes de publicar.
  router.get('/', (_req, res) => {
    const pedidos = db.listar();
    res.set('Cache-Control', 'no-store').json({ ok: true, total: pedidos.length, pedidos });
  });

  return router;
}
