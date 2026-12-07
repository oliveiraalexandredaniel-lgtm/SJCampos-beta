import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, before, after } from 'node:test';
import { carregarConfig } from '../src/config.js';
import { createDatabase } from '../src/db/index.js';
import { ORIGEM, TOKEN, enviar, iniciar, valido } from './helpers.js';

describe('POST /api/orcamentos', () => {
  let ctx;
  const enviados = [];
  // Limites folgados: aqui o foco é a validação (o rate limit tem seus próprios testes).
  before(async () => {
    ctx = await iniciar({
      notificar: async (p) => { enviados.push(p); },
      limites: { orcamento: { janelaMs: 60_000, max: 1000 }, api: { janelaMs: 60_000, max: 1000 } },
    });
  });
  after(() => ctx.server.close());

  it('salva um pedido válido, normaliza o e-mail e dispara a notificação', async () => {
    const resposta = await enviar(ctx.base, valido);
    assert.equal(resposta.status, 201);
    const corpo = await resposta.json();
    assert.equal(corpo.ok, true);
    assert.equal(ctx.banco.linhas[0].email, 'maria@exemplo.com');
    assert.equal(ctx.banco.linhas[0].descricao, valido.descricao); // SQL fica como texto inofensivo
    assert.equal(enviados[0].id, corpo.id);
  });

  it('remove HTML, scripts e handlers antes de salvar', async () => {
    const resposta = await enviar(ctx.base, {
      ...valido,
      nome: 'Ana <script>alert(1)</script>Silva',
      descricao: 'Quero armário <img src=x onerror=alert(1)> e <a href="javascript:alert(2)">link</a> JaVa\tScRiPt:x <<b>b>fim',
    });
    assert.equal(resposta.status, 201);
    const salvo = ctx.banco.linhas.at(-1);
    assert.equal(salvo.nome, 'Ana alert(1)Silva');
    for (const perigo of ['<', 'onerror', 'javascript:', 'script:']) {
      assert.ok(!salvo.descricao.toLowerCase().includes(perigo), `ainda contém ${perigo}: ${salvo.descricao}`);
    }
    assert.ok(salvo.descricao.includes('armário'));
  });

  it('preserva texto legítimo com "<" e ">" soltos', async () => {
    await enviar(ctx.base, { ...valido, descricao: 'Vão com 2 < 3 metros e pé-direito > 2,5 m, ok?' });
    assert.equal(ctx.banco.linhas.at(-1).descricao, 'Vão com 2 < 3 metros e pé-direito > 2,5 m, ok?');
  });

  it('rejeita campos inesperados (strict)', async () => {
    const resposta = await enviar(ctx.base, { ...valido, admin: true });
    assert.equal(resposta.status, 400);
    assert.deepEqual((await resposta.json()).erros, { _: 'Requisição inválida.' });
  });

  it('rejeita campos inválidos e acima do limite', async () => {
    const resposta = await enviar(ctx.base, {
      ...valido, email: 'x', nome: 123, telefone: 'abc', descricao: 'x'.repeat(2001),
    });
    assert.equal(resposta.status, 400);
    const { erros } = await resposta.json();
    assert.deepEqual(Object.keys(erros).sort(), ['descricao', 'email', 'nome', 'telefone']);
    const longo = await enviar(ctx.base, { ...valido, nome: 'n'.repeat(121) });
    assert.equal(longo.status, 400);
  });

  it('rejeita ambiente fora da lista e tipos que não são texto', async () => {
    assert.equal((await enviar(ctx.base, { ...valido, ambiente: 'Banco de dados' })).status, 400);
    assert.equal((await enviar(ctx.base, { ...valido, nome: { $ne: null } })).status, 400);
    assert.equal((await enviar(ctx.base, [valido])).status, 400);
  });

  it('descarta o honeypot em silêncio: sucesso aparente, sem salvar nem enviar e-mail', async () => {
    const antes = { linhas: ctx.banco.linhas.length, emails: enviados.length };
    const resposta = await enviar(ctx.base, { ...valido, website: 'http://spam.example' });
    assert.equal(resposta.status, 201);
    assert.equal((await resposta.json()).ok, true);
    assert.equal(ctx.banco.linhas.length, antes.linhas);
    assert.equal(enviados.length, antes.emails);
  });

  it('aceita o honeypot vazio (como o formulário envia)', async () => {
    assert.equal((await enviar(ctx.base, { ...valido, website: '' })).status, 201);
  });

  it('responde 400 para JSON malformado, 415 para outro formato e 413 para corpo grande', async () => {
    assert.equal((await enviar(ctx.base, '{ruim')).status, 400);
    assert.equal((await enviar(ctx.base, 'nome=x', { tipo: 'text/plain' })).status, 415);
    const grande = await enviar(ctx.base, { ...valido, descricao: 'x'.repeat(17_000) });
    assert.equal(grande.status, 413);
  });
});

describe('falha no e-mail', () => {
  it('não derruba a resposta de sucesso do pedido já salvo', async () => {
    const ctx = await iniciar({ notificar: async () => { throw new Error('Resend respondeu HTTP 500'); } });
    const erroOriginal = console.error;
    const registros = [];
    console.error = (...args) => registros.push(args.join(' '));
    try {
      const resposta = await enviar(ctx.base, valido);
      assert.equal(resposta.status, 201);
      assert.equal(ctx.banco.linhas.length, 1);
      await new Promise((r) => setTimeout(r, 20));
      assert.ok(registros.some((linha) => linha.includes('[ALERTA_EMAIL_FALHOU]') && linha.includes('"pedidoId":1')));
      assert.ok(!registros.join(' ').includes(valido.telefone)); // sem dados pessoais no log
    } finally {
      console.error = erroOriginal;
      ctx.server.close();
    }
  });
});

describe('GET /api/orcamentos (protegida)', () => {
  let ctx;
  before(async () => { ctx = await iniciar(); await enviar(ctx.base, valido); });
  after(() => ctx.server.close());
  const listar = (headers = {}) => fetch(`${ctx.base}/api/orcamentos`, { headers });

  it('recusa sem token, com token errado e com esquema errado', async () => {
    assert.equal((await listar()).status, 401);
    assert.equal((await listar({ Authorization: 'Bearer errado' })).status, 401);
    assert.equal((await listar({ Authorization: `Basic ${TOKEN}` })).status, 401);
  });

  it('lista com o token correto, sem cache e fora de buscadores', async () => {
    const resposta = await listar({ Authorization: `Bearer ${TOKEN}` });
    assert.equal(resposta.status, 200);
    assert.equal(resposta.headers.get('cache-control'), 'no-store');
    assert.match(resposta.headers.get('x-robots-tag'), /noindex/);
    assert.equal((await resposta.json()).total, 1);
  });

  it('fica inexistente (404) quando ADMIN_API_TOKEN não está configurado', async () => {
    const sem = await iniciar({ env: { ADMIN_API_TOKEN: '' } });
    try {
      const resposta = await fetch(`${sem.base}/api/orcamentos`, { headers: { Authorization: `Bearer ${TOKEN}` } });
      assert.equal(resposta.status, 404);
    } finally { sem.server.close(); }
  });

  it('bloqueia força bruta: 10 tentativas erradas e depois 429, mesmo com o token certo', async () => {
    const forca = await iniciar();
    try {
      for (let i = 0; i < 10; i++) {
        const r = await fetch(`${forca.base}/api/orcamentos`, { headers: { Authorization: 'Bearer x' } });
        assert.equal(r.status, 401);
      }
      const bloqueada = await fetch(`${forca.base}/api/orcamentos`, { headers: { Authorization: `Bearer ${TOKEN}` } });
      assert.equal(bloqueada.status, 429);
    } finally { forca.server.close(); }
  });
});

describe('rate limit', () => {
  it('permite 5 pedidos por IP e responde 429 amigável no sexto', async () => {
    const ctx = await iniciar();
    try {
      for (let i = 0; i < 5; i++) assert.equal((await enviar(ctx.base, valido)).status, 201);
      const sexto = await enviar(ctx.base, valido);
      assert.equal(sexto.status, 429);
      assert.match((await sexto.json()).mensagem, /WhatsApp/);
      assert.ok(sexto.headers.get('access-control-allow-origin')); // o site consegue ler a mensagem
    } finally { ctx.server.close(); }
  });

  it('aplica o limite global de 60 requisições por janela', async () => {
    const ctx = await iniciar();
    try {
      let ultimo;
      for (let i = 0; i < 61; i++) ultimo = await fetch(`${ctx.base}/api/health`);
      assert.equal(ultimo.status, 429);
    } finally { ctx.server.close(); }
  });

  it('usa o IP real informado pelo proxy (trust proxy = 1)', async () => {
    const ctx = await iniciar();
    try {
      const comIp = (ip) => fetch(`${ctx.base}/api/orcamentos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip, Origin: ORIGEM },
        body: JSON.stringify({ ...valido, website: 'spam' }),
      });
      for (let i = 0; i < 5; i++) await comIp('203.0.113.7');
      assert.equal((await comIp('203.0.113.7')).status, 429);
      assert.equal((await comIp('203.0.113.8')).status, 201); // outro visitante não é afetado
    } finally { ctx.server.close(); }
  });
});

describe('CORS e cabeçalhos', () => {
  let ctx;
  before(async () => { ctx = await iniciar(); });
  after(() => ctx.server.close());

  it('aceita a origem oficial e responde ao preflight', async () => {
    const pre = await fetch(`${ctx.base}/api/orcamentos`, {
      method: 'OPTIONS',
      headers: { Origin: ORIGEM, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
    });
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get('access-control-allow-origin'), ORIGEM);
    assert.equal(pre.headers.get('access-control-allow-methods'), 'GET,POST');
  });

  it('bloqueia outras origens (preflight e requisição) sem salvar nada', async () => {
    const pre = await fetch(`${ctx.base}/api/orcamentos`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://malicioso.example', 'Access-Control-Request-Method': 'POST' },
    });
    assert.equal(pre.status, 403);
    assert.equal(pre.headers.get('access-control-allow-origin'), null);
    const resposta = await enviar(ctx.base, valido, { origem: 'https://malicioso.example' });
    assert.equal(resposta.status, 403);
    assert.equal(ctx.banco.linhas.length, 0);
  });

  it('envia cabeçalhos de segurança e oculta a stack', async () => {
    const resposta = await fetch(`${ctx.base}/api/health`);
    const h = resposta.headers;
    assert.equal(h.get('x-powered-by'), null);
    assert.equal(h.get('x-content-type-options'), 'nosniff');
    assert.equal(h.get('x-frame-options'), 'DENY');
    assert.equal(h.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.match(h.get('strict-transport-security'), /max-age=/);
    assert.match(h.get('content-security-policy'), /default-src 'none'/);
    assert.deepEqual(await resposta.json(), { ok: true }); // não revela o banco usado
  });

  it('não serve arquivos em produção e bloqueia indexação', async () => {
    assert.equal((await fetch(`${ctx.base}/`)).status, 404);
    assert.equal((await fetch(`${ctx.base}/server.js`)).status, 404);
    assert.equal((await fetch(`${ctx.base}/api/inexistente`)).status, 404);
    assert.match(await (await fetch(`${ctx.base}/robots.txt`)).text(), /Disallow: \//);
  });
});

describe('configuração', () => {
  it('em produção exige DATABASE_URL, CORS_ORIGIN https e credenciais de e-mail', () => {
    const { problemas } = carregarConfig({
      NODE_ENV: 'production', CORS_ORIGIN: 'http://site.com', EMAIL_PROVIDER: 'resend', ADMIN_API_TOKEN: 'curto',
    });
    const texto = problemas.join('\n');
    for (const esperado of ['DATABASE_URL', 'https', 'RESEND_API_KEY', 'MARCENARIA_EMAIL', 'ADMIN_API_TOKEN', 'TURNSTILE_SECRET_KEY']) {
      assert.match(texto, new RegExp(esperado));
    }
  });

  it('em desenvolvimento aceita o localhost e escuta só localmente', () => {
    const { config, problemas } = carregarConfig({ PORT: '4000' });
    assert.deepEqual(problemas, []);
    assert.equal(config.host, '127.0.0.1');
    assert.ok(config.corsOrigins.includes('http://localhost:4000'));
    assert.equal(config.servirClient, true);
  });

  it('normaliza origens (remove "/" final) e escuta em 0.0.0.0 em produção', () => {
    const { config } = carregarConfig({ NODE_ENV: 'production', CORS_ORIGIN: 'https://a.pages.dev/', DATABASE_URL: 'postgres://x@h/d' });
    assert.deepEqual(config.corsOrigins, ['https://a.pages.dev']);
    assert.equal(config.host, '0.0.0.0');
  });
});

describe('banco de dados', () => {
  it('em produção não cai para o arquivo JSON sem DATABASE_URL', async () => {
    await assert.rejects(createDatabase({ isProduction: true, dataDir: os.tmpdir() }), /DATABASE_URL/);
  });

  it('driver JSON (desenvolvimento) guarda texto malicioso apenas como dado', async () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sjc-'));
    const db = await createDatabase({ isProduction: false, dataDir });
    try {
      const texto = "'); DROP TABLE orcamentos; --";
      const { id } = await db.criar({ ...valido, descricao: texto });
      assert.equal((await db.listar())[0].id, id);
      assert.equal((await db.listar())[0].descricao, texto);
    } finally {
      db.close();
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  });
});

// Integração com PostgreSQL real. Rode com: TEST_DATABASE_URL=postgresql://... npm test
describe('PostgreSQL (integração)', { skip: !process.env.TEST_DATABASE_URL && 'defina TEST_DATABASE_URL' }, () => {
  let db;
  before(async () => {
    // O banco de TEST_DATABASE_URL é de teste: a tabela é recriada para começar limpa.
    const { default: pg } = await import('pg');
    const cliente = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
    await cliente.connect();
    await cliente.query('DROP TABLE IF EXISTS orcamentos');
    await cliente.end();
    db = await createDatabase({ databaseUrl: process.env.TEST_DATABASE_URL, databaseSsl: process.env.TEST_DATABASE_SSL || '' });
  });
  after(() => db.close());

  it('cria a tabela, insere e lista com consultas parametrizadas', async () => {
    const injecao = "x'); DROP TABLE orcamentos; --";
    const { id, criadoEm } = await db.criar({ ...valido, nome: 'Robert', descricao: injecao + ' (mínimo de 10)' });
    assert.ok(Number.isInteger(id) && criadoEm.endsWith('Z'));
    const lista = await db.listar({ limite: 5 });
    assert.equal(lista[0].id, id);
    assert.equal(lista[0].descricao, injecao + ' (mínimo de 10)');
    assert.equal(lista[0].status, 'novo');
  });

  it('guarda o consentimento e controla o status do e-mail', async () => {
    const { id } = await db.criar({ ...valido, descricao: 'Pedido para testar o status do e-mail' });
    const pendentes = await db.listarPendentesEmail({ limite: 500 });
    const pedido = pendentes.find((p) => p.id === id);
    assert.equal(pedido.aceitePrivacidade, true);
    assert.ok(pedido.consentimentoEm.endsWith('Z'));
    assert.equal(pedido.emailEnviado, false);
    await db.marcarEmailEnviado(id);
    assert.ok(!(await db.listarPendentesEmail({ limite: 500 })).some((p) => p.id === id));
    assert.equal((await db.listar({ limite: 500 })).find((p) => p.id === id).emailEnviado, true);
  });

  it('o banco recusa dados acima do limite (CHECK)', async () => {
    await assert.rejects(db.criar({ ...valido, nome: 'n'.repeat(121) }), /check/i);
  });

  it('funciona de ponta a ponta pela API', async () => {
    const ctx = await iniciar({ banco: db });
    try {
      assert.equal((await enviar(ctx.base, valido)).status, 201);
      const r = await fetch(`${ctx.base}/api/orcamentos?limite=1`, { headers: { Authorization: `Bearer ${TOKEN}` } });
      assert.equal((await r.json()).pedidos.length, 1);
    } finally { ctx.server.close(); }
  });

  it('migra uma tabela antiga sem apagar os pedidos existentes', async () => {
    const { default: pg } = await import('pg');
    const cliente = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
    await cliente.connect();
    await cliente.query('DROP TABLE IF EXISTS orcamentos');
    await cliente.query(`CREATE TABLE orcamentos (id BIGSERIAL PRIMARY KEY, nome TEXT NOT NULL, telefone TEXT NOT NULL,
      email TEXT NOT NULL, ambiente TEXT NOT NULL, descricao TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'novo',
      criado_em TIMESTAMPTZ NOT NULL DEFAULT now())`);
    await cliente.query(`INSERT INTO orcamentos (nome, telefone, email, ambiente, descricao) VALUES ('Antigo','1','a@b.co','Outro','pedido antigo')`);
    const novo = await createDatabase({ databaseUrl: process.env.TEST_DATABASE_URL, databaseSsl: process.env.TEST_DATABASE_SSL || '' });
    try {
      const colunas = (await cliente.query(`SELECT column_name FROM information_schema.columns WHERE table_name='orcamentos'`)).rows.map((r) => r.column_name);
      for (const coluna of ['aceite_privacidade', 'consentimento_em', 'email_enviado']) assert.ok(colunas.includes(coluna), coluna);
      const antigo = (await novo.listar()).find((p) => p.nome === 'Antigo');
      assert.equal(antigo.aceitePrivacidade, false);
      assert.equal(antigo.consentimentoEm, null);
    } finally {
      await novo.close();
      await cliente.end();
    }
  });
});
