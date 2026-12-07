import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { limiteGlobalApi } from './middleware/limites.js';
import { createOrcamentosRouter } from './routes/orcamentos.js';
import { createAlertador } from './services/alerta.js';
import { createNotificador } from './services/email.js';

const naoEncontrado = (_req, res) => res.status(404).json({ ok: false, mensagem: 'Rota não encontrada.' });

/** Monta a aplicação Express sem abrir porta (facilita os testes). */
export function createApp({
  db,
  config,
  notificar = createNotificador(config.email),
  alertar = createAlertador(config.alerta),
  fetchImpl = fetch, // usado na verificação do Turnstile (injetável nos testes)
}) {
  const app = express();

  app.disable('x-powered-by');
  // Render (e Cloudflare, se proxiar a API) entregam o IP real em X-Forwarded-For.
  app.set('trust proxy', config.trustProxy);

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: config.servirClient
          ? {
              // Desenvolvimento: a mesma política do front-end em produção (client/_headers).
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'", 'https://challenges.cloudflare.com'],
              styleSrc: ["'self'"],
              styleSrcAttr: ["'unsafe-inline'"],
              imgSrc: ["'self'", 'data:'],
              fontSrc: ["'self'"],
              connectSrc: ["'self'"],
              frameSrc: ['https://challenges.cloudflare.com'],
              objectSrc: ["'none'"],
              baseUri: ["'self'"],
              formAction: ["'self'"],
              frameAncestors: ["'none'"],
            }
          : { defaultSrc: ["'none'"], frameAncestors: ["'none'"] }, // API: nada é carregável
      },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      frameguard: { action: 'deny' },
    }),
  );

  // A API inteira fica fora de buscadores.
  app.get('/robots.txt', (_req, res) => res.type('text/plain').send('User-agent: *\nDisallow: /\n'));

  app.use('/api', (_req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive' });
    next();
  });

  // CORS: apenas a(s) origem(ns) oficial(is). Um navegador em outro site é recusado antes de tudo.
  app.use('/api', (req, res, next) => {
    const origem = req.get('origin');
    if (origem && !config.corsOrigins.includes(origem)) {
      return res.status(403).json({ ok: false, mensagem: 'Origem não autorizada.' });
    }
    next();
  });
  app.use(
    '/api',
    cors({
      origin: config.corsOrigins,
      methods: ['GET', 'POST'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      maxAge: 600,
    }),
  );

  app.use('/api', limiteGlobalApi(config.limites.api));
  app.use('/api', express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/orcamentos', createOrcamentosRouter({ db, notificar, alertar, config, fetchImpl }));
  app.use('/api', naoEncontrado);

  // Somente a pasta /client é pública, e apenas em desenvolvimento.
  if (config.servirClient) app.use(express.static(config.clientDir, { dotfiles: 'ignore' }));
  app.use(naoEncontrado);

  // Tratamento central de erros (JSON inválido, corpo grande demais, falhas internas).
  app.use((error, _req, res, _next) => {
    const status = error.status || error.statusCode || 500;
    if (status >= 500) console.error('[erro]', error.message);
    const mensagem =
      status === 413 ? 'O conteúdo enviado é grande demais.'
      : status < 500 ? 'Requisição inválida.'
      : 'Não foi possível processar o pedido. Tente novamente.';
    res.status(status).json({ ok: false, mensagem });
  });

  return app;
}
