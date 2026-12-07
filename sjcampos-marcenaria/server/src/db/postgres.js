import pg from 'pg';

// Todas as instruções são constantes: os valores vão sempre separados, em $1, $2...
// Nenhuma string de SQL é montada com dados de entrada.
const SQL_CRIAR_TABELA = `
  CREATE TABLE IF NOT EXISTS orcamentos (
    id         BIGSERIAL PRIMARY KEY,
    nome       TEXT NOT NULL CHECK (char_length(nome) BETWEEN 1 AND 120),
    telefone   TEXT NOT NULL CHECK (char_length(telefone) BETWEEN 1 AND 20),
    email      TEXT NOT NULL CHECK (char_length(email) BETWEEN 1 AND 160),
    ambiente   TEXT NOT NULL CHECK (char_length(ambiente) BETWEEN 1 AND 60),
    descricao  TEXT NOT NULL CHECK (char_length(descricao) BETWEEN 1 AND 2000),
    status     TEXT NOT NULL DEFAULT 'novo',
    criado_em  TIMESTAMPTZ NOT NULL DEFAULT now(),
    aceite_privacidade BOOLEAN NOT NULL DEFAULT FALSE,
    consentimento_em   TIMESTAMPTZ,
    email_enviado      BOOLEAN NOT NULL DEFAULT FALSE
  )
`;
// Migração para tabelas criadas por versões anteriores (não faz nada se as colunas já existem).
// Atenção: pedidos antigos ficam com email_enviado = FALSE e aparecem como pendentes.
const SQL_MIGRAR_COLUNAS = `
  ALTER TABLE orcamentos
    ADD COLUMN IF NOT EXISTS aceite_privacidade BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS consentimento_em   TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS email_enviado      BOOLEAN NOT NULL DEFAULT FALSE
`;
const SQL_INSERIR = `
  INSERT INTO orcamentos (nome, telefone, email, ambiente, descricao, aceite_privacidade, consentimento_em)
  VALUES ($1, $2, $3, $4, $5, $6, now())
  RETURNING id, criado_em
`;
const COLUNAS = `id, nome, telefone, email, ambiente, descricao, status, criado_em,
  aceite_privacidade, consentimento_em, email_enviado`;
const SQL_LISTAR = `SELECT ${COLUNAS} FROM orcamentos ORDER BY id DESC LIMIT $1 OFFSET $2`;
const SQL_LISTAR_PENDENTES = `
  SELECT ${COLUNAS} FROM orcamentos WHERE email_enviado = FALSE ORDER BY id DESC LIMIT $1 OFFSET $2`;
const SQL_MARCAR_EMAIL = `UPDATE orcamentos SET email_enviado = TRUE WHERE id = $1`;

const mapear = (linha) => ({
  id: Number(linha.id),
  nome: linha.nome,
  telefone: linha.telefone,
  email: linha.email,
  ambiente: linha.ambiente,
  descricao: linha.descricao,
  status: linha.status,
  criadoEm: linha.criado_em.toISOString(),
  aceitePrivacidade: linha.aceite_privacidade,
  consentimentoEm: linha.consentimento_em ? linha.consentimento_em.toISOString() : null,
  emailEnviado: linha.email_enviado,
});

/**
 * SSL: o Neon usa certificado de CA pública, então a verificação completa funciona.
 *   verify    (padrão em hosts remotos) valida o certificado
 *   no-verify criptografa sem validar o certificado (use só se necessário)
 *   off       sem SSL (padrão em localhost)
 */
function resolverSsl(modo, host) {
  const local = ['localhost', '127.0.0.1', '::1'].includes(host);
  const efetivo = modo || (local ? 'off' : 'verify');
  if (efetivo === 'off') return false;
  if (efetivo === 'no-verify') return { rejectUnauthorized: false };
  return { rejectUnauthorized: true };
}

export async function createPostgresDatabase({ databaseUrl, databaseSsl }) {
  const url = new URL(databaseUrl);
  // O SSL é decidido por DATABASE_SSL; o parâmetro sslmode da URL é removido
  // para não sobrescrever essa decisão.
  url.searchParams.delete('sslmode');

  const pool = new pg.Pool({
    connectionString: url.toString(),
    ssl: resolverSsl(databaseSsl, url.hostname),
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000, // tolera o "acordar" do Neon
  });
  // Sem este handler, um erro em conexão ociosa derrubaria o processo.
  pool.on('error', (erro) => console.error('[banco] erro em conexão ociosa:', erro.message));

  await pool.query(SQL_CRIAR_TABELA);
  await pool.query(SQL_MIGRAR_COLUNAS);

  return {
    driver: 'postgres',
    location: url.hostname,

    async criar({ nome, telefone, email, ambiente, descricao, aceite_privacidade }) {
      const { rows } = await pool.query(SQL_INSERIR, [
        nome, telefone, email, ambiente, descricao, aceite_privacidade === true,
      ]);
      return { id: Number(rows[0].id), criadoEm: rows[0].criado_em.toISOString() };
    },

    async listar({ limite = 100, deslocamento = 0 } = {}) {
      const { rows } = await pool.query(SQL_LISTAR, [limite, deslocamento]);
      return rows.map(mapear);
    },

    async listarPendentesEmail({ limite = 100, deslocamento = 0 } = {}) {
      const { rows } = await pool.query(SQL_LISTAR_PENDENTES, [limite, deslocamento]);
      return rows.map(mapear);
    },

    async marcarEmailEnviado(id) {
      await pool.query(SQL_MARCAR_EMAIL, [id]);
    },

    close: () => pool.end(),
  };
}
