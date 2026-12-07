import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';
import { verificarTurnstile } from '../src/middleware/turnstile.js';
import { createAlertador } from '../src/services/alerta.js';
import { processarNotificacao } from '../src/services/notificacao.js';
import { aguardar, bancoFalso, enviar, fetchFalso, iniciar, TOKEN, valido } from './helpers.js';

function capturarLogs() {
  const logs = [];
  const original = { error: console.error, warn: console.warn };
  console.error = (...a) => logs.push(a.join(' '));
  console.warn = (...a) => logs.push(a.join(' '));
  return { logs, restaurar: () => Object.assign(console, original) };
}

describe('consentimento (LGPD)', () => {
  let ctx;
  before(async () => {
    ctx = await iniciar({ limites: { orcamento: { janelaMs: 60_000, max: 1000 }, api: { janelaMs: 60_000, max: 1000 } } });
  });
  after(() => ctx.server.close());

  it('recusa pedido sem aceite, com aceite falso e com valores que não são o booleano true', async () => {
    const { aceite_privacidade: _, ...semAceite } = valido;
    for (const corpo of [semAceite, { ...valido, aceite_privacidade: false }, { ...valido, aceite_privacidade: 'true' }, { ...valido, aceite_privacidade: 1 }]) {
      const resposta = await enviar(ctx.base, corpo);
      assert.equal(resposta.status, 400);
      assert.match((await resposta.json()).erros.aceite_privacidade, /Política de Privacidade/);
    }
    assert.equal(ctx.banco.linhas.length, 0);
  });

  it('salva o aceite junto com o pedido', async () => {
    assert.equal((await enviar(ctx.base, valido)).status, 201);
    const salvo = ctx.banco.linhas[0];
    assert.equal(salvo.aceite_privacidade, true);
    assert.ok(salvo.consentimentoEm);
  });
});

describe('Cloudflare Turnstile', () => {
  let ctx;
  before(async () => {
    ctx = await iniciar({ limites: { orcamento: { janelaMs: 60_000, max: 1000 }, api: { janelaMs: 60_000, max: 1000 } } });
  });
  after(() => ctx.server.close());

  it('aceita pedido com token aprovado e consulta o siteverify com secret, token e IP', async () => {
    assert.equal((await enviar(ctx.base, valido)).status, 201);
    const chamada = ctx.fetchImpl.chamadas.at(-1);
    assert.equal(chamada.url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
    const params = new URLSearchParams(String(chamada.opcoes.body));
    assert.equal(params.get('secret'), '1x0000000000000000000000000000000AA');
    assert.equal(params.get('response'), 'token-valido');
    assert.ok(params.get('remoteip'));
  });

  it('o token não vaza para o banco nem quebra a validação estrita', async () => {
    const antes = ctx.banco.linhas.length;
    await enviar(ctx.base, valido);
    assert.ok(!('cf-turnstile-response' in ctx.banco.linhas[antes]));
  });

  it('recusa token ausente (400) e token reprovado (403) sem salvar', async () => {
    const antes = ctx.banco.linhas.length;
    assert.equal((await enviar(ctx.base, valido, { token: null })).status, 400);
    assert.equal((await enviar(ctx.base, valido, { token: '' })).status, 400);
    assert.equal((await enviar(ctx.base, valido, { token: 'token-invalido' })).status, 403);
    assert.equal(ctx.banco.linhas.length, antes);
  });

  it('falha fechada (503) quando a Cloudflare não responde', async () => {
    const capt = capturarLogs();
    try {
      const antes = ctx.banco.linhas.length;
      assert.equal((await enviar(ctx.base, valido, { token: 'token-rede' })).status, 503);
      assert.equal((await enviar(ctx.base, valido, { token: 'token-http-500' })).status, 503);
      assert.equal(ctx.banco.linhas.length, antes);
    } finally { capt.restaurar(); }
  });

  it('o honeypot é descartado antes de consultar a Cloudflare', async () => {
    const consultas = ctx.fetchImpl.chamadas.length;
    const resposta = await enviar(ctx.base, { ...valido, website: 'spam' });
    assert.equal(resposta.status, 201);
    assert.equal(ctx.fetchImpl.chamadas.length, consultas);
  });

  it('em desenvolvimento sem chave passa com aviso; em produção sem chave recusa', async () => {
    const capt = capturarLogs();
    try {
      const dev = verificarTurnstile({ secretKey: '', isProduction: false });
      let passou = 0;
      for (let i = 0; i < 2; i++) await dev({ body: { x: 1 } }, {}, () => passou++);
      assert.equal(passou, 2);
      assert.equal(capt.logs.filter((l) => l.includes('TURNSTILE_SECRET_KEY ausente')).length, 1); // avisa uma vez

      const producao = verificarTurnstile({ secretKey: '', isProduction: true });
      let status;
      await producao({ body: {} }, { status: (s) => ({ json: () => { status = s; } }) }, () => { status = 'passou'; });
      assert.equal(status, 503);
    } finally { capt.restaurar(); }
  });
});

describe('fallback de falha no e-mail', () => {
  it('marca email_enviado quando o provedor confirma', async () => {
    const ctx = await iniciar({ notificar: async () => true });
    try {
      assert.equal((await enviar(ctx.base, valido)).status, 201);
      await aguardar();
      assert.equal(ctx.banco.linhas[0].emailEnviado, true);
    } finally { ctx.server.close(); }
  });

  it('com envio desativado (false) o pedido continua pendente e nenhum alerta é disparado', async () => {
    const alertas = [];
    const ctx = await iniciar({ notificar: async () => false, alertar: async (a) => alertas.push(a) });
    try {
      await enviar(ctx.base, valido);
      await aguardar();
      assert.equal(ctx.banco.linhas[0].emailEnviado, false);
      assert.equal(alertas.length, 0);
    } finally { ctx.server.close(); }
  });

  it('em caso de falha: log [ALERTA_EMAIL_FALHOU] com o ID, webhook acionado e resposta 201 mantida', async () => {
    const alertas = [];
    const capt = capturarLogs();
    const ctx = await iniciar({
      notificar: async () => { throw new Error('Resend respondeu HTTP 503'); },
      alertar: async (a) => alertas.push(a),
    });
    try {
      const resposta = await enviar(ctx.base, valido);
      assert.equal(resposta.status, 201);
      await aguardar();
      const linha = capt.logs.find((l) => l.startsWith('[ALERTA_EMAIL_FALHOU]'));
      assert.ok(linha, 'log crítico ausente');
      assert.equal(JSON.parse(linha.replace('[ALERTA_EMAIL_FALHOU] ', '')).pedidoId, 1);
      assert.ok(!linha.includes(valido.telefone) && !linha.includes('maria@'));
      assert.equal(alertas.length, 1);
      assert.equal(ctx.banco.linhas[0].emailEnviado, false);
    } finally { capt.restaurar(); ctx.server.close(); }
  });

  it('se o webhook também falhar, só registra [ALERTA_WEBHOOK_FALHOU]', async () => {
    const capt = capturarLogs();
    try {
      await processarNotificacao({
        pedido: { id: 9 }, db: bancoFalso(),
        notificar: async () => { throw new Error('x'); },
        alertar: async () => { throw new Error('Webhook respondeu HTTP 500'); },
      });
      assert.ok(capt.logs.some((l) => l.startsWith('[ALERTA_WEBHOOK_FALHOU]') && l.includes('"pedidoId":9')));
    } finally { capt.restaurar(); }
  });

  it('se o banco falhar ao marcar o envio, não dispara alerta de e-mail', async () => {
    const capt = capturarLogs();
    const alertas = [];
    try {
      const db = { marcarEmailEnviado() { throw new Error('banco fora'); } };
      await processarNotificacao({ pedido: { id: 3 }, db, notificar: async () => true, alertar: async (a) => alertas.push(a) });
      assert.equal(alertas.length, 0);
      assert.ok(capt.logs.some((l) => l.startsWith('[ERRO_MARCAR_EMAIL_ENVIADO]')));
    } finally { capt.restaurar(); }
  });
});

describe('GET /api/orcamentos/pendentes-email', () => {
  let ctx;
  before(async () => {
    let n = 0;
    ctx = await iniciar({
      notificar: async () => { if (++n === 2) throw new Error('falhou'); return true; },
      limites: { orcamento: { janelaMs: 60_000, max: 1000 }, api: { janelaMs: 60_000, max: 1000 } },
    });
    const capt = capturarLogs();
    try {
      for (let i = 0; i < 3; i++) { await enviar(ctx.base, valido); await aguardar(); }
    } finally { capt.restaurar(); }
  });
  after(() => ctx.server.close());
  const pendentes = (headers = {}) => fetch(`${ctx.base}/api/orcamentos/pendentes-email`, { headers });

  it('exige o token administrativo', async () => {
    assert.equal((await pendentes()).status, 401);
    assert.equal((await pendentes({ Authorization: 'Bearer errado' })).status, 401);
  });

  it('lista somente os pedidos sem e-mail confirmado, sem cache', async () => {
    const resposta = await pendentes({ Authorization: `Bearer ${TOKEN}` });
    assert.equal(resposta.status, 200);
    assert.equal(resposta.headers.get('cache-control'), 'no-store');
    const { total, pedidos } = await resposta.json();
    assert.equal(total, 1);
    assert.equal(pedidos[0].id, 2);
  });

  it('é inexistente (404) sem ADMIN_API_TOKEN configurado', async () => {
    const sem = await iniciar({ env: { ADMIN_API_TOKEN: '' } });
    try {
      assert.equal((await fetch(`${sem.base}/api/orcamentos/pendentes-email`, { headers: { Authorization: `Bearer ${TOKEN}` } })).status, 404);
    } finally { sem.server.close(); }
  });

  it('compartilha o limite de tentativas erradas com a listagem', async () => {
    const forca = await iniciar();
    try {
      for (let i = 0; i < 5; i++) await fetch(`${forca.base}/api/orcamentos`, { headers: { Authorization: 'Bearer x' } });
      for (let i = 0; i < 5; i++) await fetch(`${forca.base}/api/orcamentos/pendentes-email`, { headers: { Authorization: 'Bearer x' } });
      const bloqueada = await fetch(`${forca.base}/api/orcamentos/pendentes-email`, { headers: { Authorization: `Bearer ${TOKEN}` } });
      assert.equal(bloqueada.status, 429);
    } finally { forca.server.close(); }
  });
});

describe('alerta por webhook', () => {
  const pedido = { id: 5, nome: 'Ana', telefone: '(12) 99999-0000', ambiente: 'Closet / Dormitório' };

  it('sem URL configurada não faz nada', async () => {
    assert.equal(await createAlertador({ webhookUrl: '' })({ pedido, motivo: 'x' }), false);
  });

  it('envia JSON compatível com Discord/Slack/Telegram/n8n, sem dados pessoais por padrão', async () => {
    let chamada;
    const alertar = createAlertador({ webhookUrl: 'https://hooks.exemplo.com/x' }, {
      fetchImpl: async (url, opcoes) => { chamada = { url, opcoes }; return { ok: true }; },
    });
    await alertar({ pedido, motivo: 'Resend respondeu HTTP 500' });
    const corpo = JSON.parse(chamada.opcoes.body);
    assert.equal(chamada.url, 'https://hooks.exemplo.com/x');
    assert.equal(corpo.content, corpo.text);
    assert.equal(corpo.pedidoId, 5);
    assert.match(corpo.text, /#5/);
    assert.ok(!corpo.text.includes('Ana') && !corpo.text.includes('99999'));
  });

  it('com ALERT_WEBHOOK_INCLUDE_CONTACT inclui nome, telefone e link do WhatsApp', async () => {
    let corpo;
    const alertar = createAlertador({ webhookUrl: 'https://hooks.exemplo.com/x', incluirContato: true }, {
      fetchImpl: async (_u, opcoes) => { corpo = JSON.parse(opcoes.body); return { ok: true }; },
    });
    await alertar({ pedido, motivo: 'x' });
    assert.match(corpo.text, /Ana/);
    assert.match(corpo.text, /https:\/\/wa\.me\/5512999990000/);
  });

  it('rejeita quando o webhook responde com erro', async () => {
    const alertar = createAlertador({ webhookUrl: 'https://hooks.exemplo.com/x' }, { fetchImpl: async () => ({ ok: false, status: 404 }) });
    await assert.rejects(alertar({ pedido, motivo: 'x' }), /404/);
  });
});
