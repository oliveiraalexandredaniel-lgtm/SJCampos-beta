import cors from 'cors';
import express from 'express';
import { createOrcamentosRouter } from './routes/orcamentos.js';

/** Monta a aplicação Express sem abrir porta (facilita os testes). */
export function createApp({ db, config }) {
  const app = express();

  app.use('/api', cors({ origin: config.corsOrigins, methods: ['GET', 'POST'] }));
  app.use('/api', express.json({ limit: '20kb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true, banco: db.driver }));
  app.use('/api/orcamentos', createOrcamentosRouter(db));
  app.use('/api', (_req, res) => res.status(404).json({ ok: false, mensagem: 'Rota não encontrada.' }));

  // Somente a pasta /client é pública.
  app.use(express.static(config.clientDir));

  // Tratamento central de erros (JSON inválido, corpo grande demais, falhas internas).
  app.use((error, _req, res, _next) => {
    const status = error.status || error.statusCode || 500;
    if (status >= 500) console.error('[erro]', error);
    const mensagem =
      status === 413 ? 'O conteúdo enviado é grande demais.'
      : status < 500 ? 'Requisição inválida.'
      : 'Não foi possível processar o pedido. Tente novamente.';
    res.status(status).json({ ok: false, mensagem });
  });

  return app;
}
