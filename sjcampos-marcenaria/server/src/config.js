import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(serverDir, '.env'), quiet: true });

const port = Number(process.env.PORT) || 3000;

export const config = Object.freeze({
  port,
  host: process.env.HOST || '127.0.0.1',
  corsOrigins: (process.env.CORS_ORIGINS || `http://localhost:${port},http://127.0.0.1:${port}`)
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  dbDriver: (process.env.DB_DRIVER || 'auto').toLowerCase(),
  dataDir: path.resolve(serverDir, process.env.DATA_DIR || './data'),
  clientDir: path.resolve(serverDir, '../client'),
});
