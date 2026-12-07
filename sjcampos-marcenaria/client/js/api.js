import { API_BASE, API_URL } from './config.js';

export async function enviarOrcamento(dados) {
  let resposta;
  try {
    resposta = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dados),
      credentials: 'omit',
      // Margem para o "acordar" de uma instância gratuita do Render.
      signal: AbortSignal.timeout(45000),
    });
  } catch {
    throw new Error('Sem conexão com o servidor. Verifique sua internet e tente novamente.');
  }

  const corpo = await resposta.json().catch(() => null);
  if (!resposta.ok || !corpo?.ok) {
    const erro = new Error(corpo?.mensagem || 'Não foi possível enviar o pedido. Tente novamente.');
    erro.campos = corpo?.erros;
    throw erro;
  }
  return corpo;
}

/** Acorda a API (instâncias gratuitas do Render hibernam) assim que a página abre. */
export function aquecerApi() {
  if (!API_BASE) return;
  fetch(`${API_BASE}/api/health`, { credentials: 'omit' }).catch(() => {});
}
