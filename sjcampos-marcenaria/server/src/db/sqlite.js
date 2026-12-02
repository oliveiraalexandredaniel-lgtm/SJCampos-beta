import path from 'node:path';

export async function createSqliteDatabase(dataDir) {
  // Import dinâmico: a dependência é opcional e pode não estar instalada.
  const { default: Database } = await import('better-sqlite3');
  const location = path.join(dataDir, 'orcamentos.sqlite');
  const db = new Database(location);

  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS orcamentos (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      nome        TEXT NOT NULL,
      telefone    TEXT NOT NULL,
      email       TEXT NOT NULL,
      ambiente    TEXT NOT NULL,
      descricao   TEXT NOT NULL,
      status      TEXT NOT NULL DEFAULT 'novo',
      criado_em   TEXT NOT NULL
    )
  `);

  // Consultas parametrizadas: os valores nunca são concatenados ao SQL.
  const inserir = db.prepare(`
    INSERT INTO orcamentos (nome, telefone, email, ambiente, descricao, criado_em)
    VALUES (@nome, @telefone, @email, @ambiente, @descricao, @criadoEm)
  `);
  const selecionar = db.prepare(`
    SELECT id, nome, telefone, email, ambiente, descricao, status, criado_em AS criadoEm
    FROM orcamentos ORDER BY id DESC
  `);

  return {
    driver: 'sqlite',
    location,
    criar(dados) {
      const criadoEm = new Date().toISOString();
      const { lastInsertRowid } = inserir.run({ ...dados, criadoEm });
      return { id: Number(lastInsertRowid), criadoEm };
    },
    listar: () => selecionar.all(),
    close: () => db.close(),
  };
}
