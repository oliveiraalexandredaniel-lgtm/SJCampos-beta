import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(serverDir, '.env'), quiet: true });

const EMAIL_SIMPLES = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

/** Lê e valida as variáveis de ambiente. Em caso de problema, falha ao iniciar com uma mensagem clara. */
export function carregarConfig(env = process.env) {
  const problemas = [];
  const avisos = [];

  const isProduction = env.NODE_ENV === 'production';
  const port = Number(env.PORT) || 3000;

  // --- CORS: origem(ns) oficial(is) do site (ex.: https://sjcampos.pages.dev) ---
  // Fora de produção, o próprio servidor local (que serve o site) sempre é aceito.
  const locais = isProduction ? [] : [`http://localhost:${port}`, `http://127.0.0.1:${port}`];
  const corsOrigins = [];
  for (const bruto of [...(env.CORS_ORIGIN || '').split(','), ...locais].map((o) => o.trim()).filter(Boolean)) {
    try {
      const { origin, protocol } = new URL(bruto);
      if (isProduction && protocol !== 'https:') problemas.push(`CORS_ORIGIN deve usar https em produção ("${bruto}").`);
      if (!corsOrigins.includes(origin)) corsOrigins.push(origin); // normaliza (remove "/" final e caminhos)
    } catch {
      problemas.push(`CORS_ORIGIN contém uma origem inválida: "${bruto}".`);
    }
  }
  if (!corsOrigins.length && isProduction) problemas.push('CORS_ORIGIN é obrigatória em produção.');

  // --- Banco ---
  if (isProduction && !env.DATABASE_URL) problemas.push('DATABASE_URL é obrigatória em produção.');
  const databaseSsl = (env.DATABASE_SSL || '').toLowerCase();
  if (databaseSsl && !['verify', 'no-verify', 'off'].includes(databaseSsl)) {
    problemas.push('DATABASE_SSL deve ser verify, no-verify ou off.');
  }

  // --- Token administrativo (GET /api/orcamentos) ---
  const adminToken = env.ADMIN_API_TOKEN || '';
  if (adminToken && adminToken.length < 32) {
    (isProduction ? problemas : avisos).push('ADMIN_API_TOKEN deveria ter ao menos 32 caracteres.');
  }
  if (!adminToken) avisos.push('ADMIN_API_TOKEN ausente: a listagem de pedidos (GET /api/orcamentos) fica desativada.');

  // --- E-mail ---
  const provider = (env.EMAIL_PROVIDER || 'none').toLowerCase();
  if (!['resend', 'none'].includes(provider)) problemas.push('EMAIL_PROVIDER deve ser resend ou none.');
  if (provider === 'resend') {
    if (!env.RESEND_API_KEY) problemas.push('RESEND_API_KEY é obrigatória com EMAIL_PROVIDER=resend.');
    if (!EMAIL_SIMPLES.test(env.MARCENARIA_EMAIL || '')) problemas.push('MARCENARIA_EMAIL ausente ou inválido.');
  }
  if (provider === 'none') avisos.push('EMAIL_PROVIDER=none: nenhum e-mail será enviado.');

  // --- WhatsApp (CallMeBot — aviso instantâneo ao receber pedido) ---
  const whatsappPhone = (env.WHATSAPP_PHONE || '').replace(/\D/g, '');
  const callmebotApiKey = (env.CALLMEBOT_API_KEY || '').trim();
  if ((whatsappPhone && !callmebotApiKey) || (!whatsappPhone && callmebotApiKey)) {
    avisos.push('WHATSAPP_PHONE e CALLMEBOT_API_KEY devem ser preenchidas juntas para ativar o aviso no WhatsApp.');
  }
  if (!whatsappPhone && !callmebotApiKey) {
    avisos.push('WhatsApp CallMeBot desativado (WHATSAPP_PHONE/CALLMEBOT_API_KEY ausentes).');
  }

  // --- Cloudflare Turnstile (CAPTCHA) ---
  const turnstileSecretKey = env.TURNSTILE_SECRET_KEY || '';
  if (!turnstileSecretKey) {
    (isProduction ? problemas : avisos).push(
      'TURNSTILE_SECRET_KEY ausente: ' + (isProduction ? 'é obrigatória em produção.' : 'a verificação anti-robô será ignorada em desenvolvimento.'),
    );
  }

  // --- Alerta por webhook quando o e-mail falha (opcional) ---
  const alertWebhookUrl = (env.ALERT_WEBHOOK_URL || '').trim();
  if (alertWebhookUrl) {
    try {
      const { protocol } = new URL(alertWebhookUrl);
      if (protocol !== 'https:' && (isProduction || protocol !== 'http:')) {
        problemas.push('ALERT_WEBHOOK_URL deve usar https.');
      }
    } catch {
      problemas.push('ALERT_WEBHOOK_URL não é uma URL válida.');
    }
  } else {
    avisos.push('ALERT_WEBHOOK_URL ausente: falhas de e-mail só serão registradas no log e em /api/orcamentos/pendentes-email.');
  }

  const trustProxy = Number(env.TRUST_PROXY ?? 1);
  if (!Number.isInteger(trustProxy) || trustProxy < 0) problemas.push('TRUST_PROXY deve ser um inteiro >= 0.');

  return {
    problemas,
    avisos,
    config: Object.freeze({
      isProduction,
      port,
      // No Render é preciso escutar em 0.0.0.0; localmente, só neste computador.
      host: env.HOST || (isProduction ? '0.0.0.0' : '127.0.0.1'),
      trustProxy,
      corsOrigins,
      databaseUrl: env.DATABASE_URL || '',
      databaseSsl,
      adminToken,
      turnstileSecretKey,
      alerta: Object.freeze({
        webhookUrl: alertWebhookUrl,
        incluirContato: env.ALERT_WEBHOOK_INCLUDE_CONTACT === 'true',
      }),
      email: Object.freeze({
        provider,
        resendApiKey: env.RESEND_API_KEY || '',
        destino: env.MARCENARIA_EMAIL || '',
        remetente: env.EMAIL_FROM || 'SJCampos Site <onboarding@resend.dev>',
      }),
      whatsapp: Object.freeze({
        phone: whatsappPhone,
        apiKey: callmebotApiKey,
      }),
      dataDir: path.resolve(serverDir, env.DATA_DIR || './data'),
      clientDir: path.resolve(serverDir, '../client'),
      // Em produção o front-end vive no Cloudflare Pages; a API não serve arquivos.
      servirClient: !isProduction,
      limites: Object.freeze({
        api: { janelaMs: 15 * 60_000, max: 60 },
        orcamento: { janelaMs: 30 * 60_000, max: 5 },
        admin: { janelaMs: 15 * 60_000, max: 10 }, // conta somente tentativas com token errado
      }),
    }),
  };
}
