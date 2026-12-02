import { API_URL } from './config.js';

export async function enviarOrcamento(dados) {
  let resposta;
  try {
    resposta = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dados),
      signal: AbortSignal.timeout(15000),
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
