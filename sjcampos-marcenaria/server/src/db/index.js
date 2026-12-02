import fs from 'node:fs';
import { createJsonDatabase } from './json.js';
import { createSqliteDatabase } from './sqlite.js';

/**
 * Todos os drivers expõem a mesma interface:
 *   { driver, location, criar(dados), listar(), close() }
 * Para migrar para PostgreSQL/MySQL, basta criar um novo driver com ela
 * (as chamadas nas rotas passariam a usar await).
 */
export async function createDatabase({ dbDriver, dataDir }) {
  if (!['auto', 'sqlite', 'json'].includes(dbDriver)) {
    throw new Error(`DB_DRIVER inválido: "${dbDriver}". Use auto, sqlite ou json.`);
  }
  fs.mkdirSync(dataDir, { recursive: true });

  if (dbDriver !== 'json') {
    try {
      return await createSqliteDatabase(dataDir);
    } catch (error) {
      if (dbDriver === 'sqlite') throw error;
      console.warn(`[banco] SQLite indisponível (${error.message.split('\n')[0]}). Usando arquivo JSON.`);
    }
  }
  return createJsonDatabase(dataDir);
}
