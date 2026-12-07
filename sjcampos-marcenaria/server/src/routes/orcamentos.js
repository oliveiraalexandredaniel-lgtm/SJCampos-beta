import { Router } from 'express';
import { exigirTokenAdmin } from '../middleware/auth.js';
import { limitePedidos, limiteTentativasAdmin } from '../middleware/limites.js';
import { verificarTurnstile } from '../middleware/turnstile.js';
import { processarNotificacao } from '../services/notificacao.js';
import { validarOrcamento } from '../utils/validar.js';

const MENSAGEM_SUCESSO = 'Pedido recebido! Entraremos em contato para conversar sobre o seu projeto.';

const exigirJson = (req, res, next) =>
  req.is('application/json') ? next() : res.status(415).json({ ok: false, mensagem: 'Formato não suportado.' });

// Honeypot: campo invisível ao usuário. Se vier preenchido, é robô: respondemos com sucesso
// (sem dar pista), sem consultar o Turnstile, salvar no banco nem enviar e-mail.
function descartarHoneypot(req, res, next) {
  const corpo = req.body && typeof req.body === 'object' ? req.body : {};
  const { website } = corpo;
  delete corpo.website;
  if (website !== undefined && String(website).trim() !== '') {
    return res.status(201).json({ ok: true, mensagem: MENSAGEM_SUCESSO });
  }
  next();
}

export function createOrcamentosRouter({ db, notificar, alertar, config, fetchImpl }) {
  const router = Router();
  const turnstile = verificarTurnstile(
    { secretKey: config.turnstileSecretKey, isProduction: config.isProduction },
    { fetchImpl },
  );

  router.post(
    '/',
    limitePedidos(config.limites.orcamento),
    exigirJson,
    descartarHoneypot,
    turnstile,
    async (req, res) => {
      const { dados, erros } = validarOrcamento(req.body);
      if (erros) {
        return res.status(400).json({ ok: false, mensagem: 'Revise os campos destacados.', erros });
      }

      const { id, criadoEm } = await db.criar(dados);

      // O pedido já está salvo. O e-mail corre em segundo plano; se falhar, há log, webhook
      // opcional e o pedido fica listado em /api/orcamentos/pendentes-email.
      processarNotificacao({ pedido: { id, criadoEm, ...dados }, db, notificar, alertar });

      res.status(201).json({ ok: true, id, criadoEm, mensagem: MENSAGEM_SUCESSO });
    },
  );

  // Dados pessoais de clientes: somente com token administrativo.
  // O mesmo limitador conta as tentativas erradas nas duas rotas.
  const limiteAdmin = limiteTentativasAdmin(config.limites.admin);
  const protegerAdmin = [limiteAdmin, exigirTokenAdmin(config.adminToken)];
  const paginacao = (req) => ({
    limite: Math.min(Math.max(parseInt(req.query.limite, 10) || 100, 1), 500),
    deslocamento: Math.max(parseInt(req.query.deslocamento, 10) || 0, 0),
  });

  router.get('/', ...protegerAdmin, async (req, res) => {
    const pedidos = await db.listar(paginacao(req));
    res.json({ ok: true, total: pedidos.length, pedidos });
  });

  // Pedidos salvos cujo e-mail de aviso não foi confirmado.
  router.get('/pendentes-email', ...protegerAdmin, async (req, res) => {
    const pedidos = await db.listarPendentesEmail(paginacao(req));
    res.json({ ok: true, total: pedidos.length, pedidos });
  });

  return router;
}
