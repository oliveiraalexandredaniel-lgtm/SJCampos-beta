import { createApp } from './src/app.js';
import { carregarConfig } from './src/config.js';
import { createDatabase } from './src/db/index.js';

const { config, problemas, avisos } = carregarConfig();

for (const aviso of avisos) console.warn(`[config] ${aviso}`);
if (problemas.length) {
  for (const problema of problemas) console.error(`[config] ${problema}`);
  process.exit(1);
}

let db;
try {
  db = await createDatabase(config);
} catch (erro) {
  console.error(`[banco] Falha ao conectar: ${erro.message}`);
  process.exit(1);
}

const app = createApp({ db, config });

const server = app.listen(config.port, config.host, (erro) => {
  if (erro) {
    console.error(`[servidor] Falha ao iniciar: ${erro.message}`);
    process.exit(1);
  }
  console.log(`[servidor] SJCampos na porta ${config.port} (${config.isProduction ? 'produção' : 'desenvolvimento'})`);
  console.log(`[banco]    driver: ${db.driver} (${db.location})`);
});

// Acima do keep-alive dos proxies (Render), evitando 502 intermitente.
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

process.on('unhandledRejection', (motivo) => console.error('[erro] promessa rejeitada:', motivo?.message ?? motivo));

for (const sinal of ['SIGINT', 'SIGTERM']) {
  process.once(sinal, () => {
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
    server.closeAllConnections();
  });
}
