import { createApp } from './src/app.js';
import { config } from './src/config.js';
import { createDatabase } from './src/db/index.js';

const db = await createDatabase(config);
const app = createApp({ db, config });

const server = app.listen(config.port, config.host, (error) => {
  if (error) {
    console.error(`[servidor] Falha ao iniciar: ${error.message}`);
    process.exit(1);
  }
  console.log(`[servidor] SJCampos em http://localhost:${config.port}`);
  console.log(`[banco]    driver: ${db.driver} (${db.location})`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
    server.closeAllConnections();
  });
}
