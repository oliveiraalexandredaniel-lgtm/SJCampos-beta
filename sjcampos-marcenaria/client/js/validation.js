/** Mensagens de validação no navegador. O servidor valida novamente. */
const REGRAS = {
  nome: (v) => (v.length < 2 ? 'Informe seu nome.' : ''),
  telefone: (v) => {
    const total = v.replace(/\D/g, '').length;
    return total < 10 || total > 13 ? 'Informe o telefone com DDD.' : '';
  },
  email: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Informe um e-mail válido.'),
  ambiente: (v) => (v ? '' : 'Selecione uma das opções.'),
  descricao: (v) => (v.length < 10 ? 'Conte um pouco mais (mínimo de 10 caracteres).' : ''),
  // Caixa de seleção: o formulário envia 'sim' quando marcada e '' quando desmarcada.
  aceite_privacidade: (v) => (v ? '' : 'Para enviar, é necessário aceitar a Política de Privacidade.'),
};

export const validarCampo = (nome, valor) => REGRAS[nome]?.(valor.trim()) ?? '';

/** Máscara de telefone brasileiro: (00) 00000-0000. */
export function mascararTelefone(valor) {
  const d = valor.replace(/\D/g, '');
  if (d.length > 11) return d.slice(0, 13); // número com código do país
  if (d.length <= 2) return d;
  const corte = d.length > 10 ? 7 : 6;
  const inicio = `(${d.slice(0, 2)}) ${d.slice(2, corte)}`;
  return d.length > corte ? `${inicio}-${d.slice(corte)}` : inicio;
}
