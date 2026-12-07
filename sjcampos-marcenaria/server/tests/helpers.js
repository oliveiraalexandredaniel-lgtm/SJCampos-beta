import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { carregarConfig } from '../src/config.js';

export const ORIGEM = 'https://sjcampos.pages.dev';
export const TOKEN = 'a'.repeat(40);
export const CHAVE_TURNSTILE = '1x0000000000000000000000000000000AA';

export const valido = {
  nome: 'Maria Teste',
  telefone: '(12) 99999-0000',
  email: 'Maria@Exemplo.com',
  ambiente: 'Cozinha Planejada',
  descricao: "Cozinha em L, 3,20 x 2,40 m. Teste com aspas ' e ; -- DROP TABLE orcamentos;",
  aceite_privacidade: true,
};

/** Banco em memória: permite testar a API sem depender de um PostgreSQL. */
export function bancoFalso() {
  const linhas = [];
  return {
    driver: 'memoria',
    location: 'memoria',
    linhas,
    criar(dados) {
      const registro = {
        id: linhas.length + 1, ...dados, status: 'novo',
        criadoEm: new Date().toISOString(), consentimentoEm: new Date().toISOString(), emailEnviado: false,
      };
      linhas.push(registro);
      return { id: registro.id, criadoEm: registro.criadoEm };
    },
    listar: ({ limite = 100, deslocamento = 0 } = {}) =>
      linhas.slice().reverse().slice(deslocamento, deslocamento + limite),
    listarPendentesEmail: ({ limite = 100, deslocamento = 0 } = {}) =>
      linhas.filter((l) => !l.emailEnviado).reverse().slice(deslocamento, deslocamento + limite),
    marcarEmailEnviado(id) { linhas.find((l) => l.id === id).emailEnviado = true; },
    close() {},
  };
}

/** fetch falso: simula o siteverify da Cloudflare e registra as chamadas. */
export function fetchFalso() {
  const chamadas = [];
  const fn = async (url, opcoes) => {
    chamadas.push({ url: String(url), opcoes });
    const params = new URLSearchParams(String(opcoes?.body ?? ''));
    const token = params.get('response');
    if (token === 'token-rede') throw new Error('rede indisponível');
    if (token === 'token-http-500') return { ok: false, status: 500, json: async () => ({}) };
    const aprovado = token === 'token-valido';
    return {
      ok: true,
      status: 200,
      json: async () => (aprovado ? { success: true } : { success: false, 'error-codes': ['invalid-input-response'] }),
    };
  };
  fn.chamadas = chamadas;
  return fn;
}

export function iniciar({
  env = {}, notificar = async () => true, alertar = async () => true,
  banco = bancoFalso(), limites = {}, fetchImpl = fetchFalso(),
} = {}) {
  const { config: base, problemas } = carregarConfig({
    NODE_ENV: 'production',
    CORS_ORIGIN: ORIGEM,
    DATABASE_URL: 'postgresql://x@localhost/x',
    ADMIN_API_TOKEN: TOKEN,
    TURNSTILE_SECRET_KEY: CHAVE_TURNSTILE,
    ...env,
  });
  assert.deepEqual(problemas, []);
  const config = { ...base, limites: { ...base.limites, ...limites } };
  const app = createApp({ db: banco, config, notificar, alertar, fetchImpl });
  return new Promise((ok) => {
    const server = app.listen(0, '127.0.0.1', () => {
      ok({ server, banco, fetchImpl, base: `http://127.0.0.1:${server.address().port}`, config });
    });
  });
}

/** Envia um pedido. Objetos recebem o token do Turnstile (passe token: null para omiti-lo). */
export const enviar = (base, corpo, { origem = ORIGEM, tipo = 'application/json', token = 'token-valido' } = {}) => {
  const objeto = corpo && typeof corpo === 'object' && !Array.isArray(corpo);
  const final = objeto && token !== null ? { ...corpo, 'cf-turnstile-response': token } : corpo;
  return fetch(`${base}/api/orcamentos`, {
    method: 'POST',
    headers: { 'Content-Type': tipo, ...(origem && { Origin: origem }) },
    body: typeof final === 'string' ? final : JSON.stringify(final),
  });
};

export const aguardar = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));
