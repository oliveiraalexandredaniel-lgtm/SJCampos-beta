/**
 * Dados da empresa. Preencha com informações reais;
 * campos vazios simplesmente não aparecem no site.
 */
export const EMPRESA = {
  anosExperiencia: 7, // ex.: 15 → o selo passa a exibir "15+ anos de experiência"
  telefone: '(12) 3943-3885',          // ex.: '(12) 3333-4444'
  whatsapp: '(12) 99137-6370',          // ex.: '(12) 99999-0000' → ativa o botão flutuante e o "Agilizar pelo WhatsApp"
  email: 'marcenaria.sjcampos@gmail.com',             // ex.: 'contato@seudominio.com.br' (também é o canal de privacidade/LGPD)
  cnpj: '43.511.379/0001-07',              // ex.: '00.000.000/0001-00' → aparece na Política de Privacidade
  endereco: 'Rua Santa Branca, 63 SJC/SP',          // ex.: 'Rua Exemplo, 100 — Cidade/UF'
};

/**
 * Endereço da API.
 * - Local (localhost): o próprio servidor Node serve o site e a API.
 * - Produção (Cloudflare Pages): troque pela URL do serviço no Render.
 *   Use a mesma URL em connect-src, no arquivo client/_headers.
 */
const API_PRODUCAO = 'https://sjcampos-api.onrender.com';
const ambienteLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);

export const API_BASE = ambienteLocal ? '' : API_PRODUCAO;
export const API_URL = `${API_BASE}/api/orcamentos`;

/**
 * Cloudflare Turnstile (CAPTCHA). A site key é pública.
 * - Local (localhost): chave de teste oficial da Cloudflare, que sempre aprova.
 * - Produção: cole a "Site Key" do widget criado no painel da Cloudflare.
 *   Enquanto estiver vazia, o formulário não envia o token (o servidor em produção recusará).
 */
const TURNSTILE_PRODUCAO = '0x4AAAAAAGksIme-Kp4g-s7iciK7HzgIy0o';
const TURNSTILE_TESTE = '1x00000000000000000000AA';

export const TURNSTILE_SITE_KEY = ambienteLocal ? TURNSTILE_TESTE : TURNSTILE_PRODUCAO;
