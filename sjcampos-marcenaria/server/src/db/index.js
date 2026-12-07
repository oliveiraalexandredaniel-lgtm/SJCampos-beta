import fs from 'node:fs';
import { createJsonDatabase } from './json.js';
import { createPostgresDatabase } from './postgres.js';

/**
 * Interface comum dos drivers (todos podem ser assíncronos):
 *   { driver, location, criar(dados), listar({limite, deslocamento}), close() }
 *
 * Produção: PostgreSQL via DATABASE_URL (obrigatório).
 * Desenvolvimento sem DATABASE_URL: arquivo JSON local, apenas para testar a interface.
 */
export async function createDatabase({ databaseUrl, databaseSsl, dataDir, isProduction }) {
  if (databaseUrl) return createPostgresDatabase({ databaseUrl, databaseSsl });

  if (isProduction) throw new Error('DATABASE_URL é obrigatória em produção.');

  console.warn('[banco] DATABASE_URL ausente: usando arquivo JSON local (somente desenvolvimento).');
  fs.mkdirSync(dataDir, { recursive: true });
  return createJsonDatabase(dataDir);
}
