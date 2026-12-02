export const AMBIENTES = [
  'Cozinha Planejada',
  'Closet / Dormitório',
  'Sala de Estar',
  'Escritório',
  'Banheiro',
  'Área Gourmet',
  'Móvel avulso',
  'Outro',
];

const LIMITES = { nome: 120, telefone: 20, email: 160, ambiente: 60, descricao: 2000 };

/**
 * Validação funcional da Beta. A etapa de hardening deve substituí-la
 * por um schema estrito (ex.: Zod).
 */
export function validarOrcamento(corpo) {
  const origem = corpo && typeof corpo === 'object' ? corpo : {};
  const dados = {};
  const erros = {};

  for (const [campo, maximo] of Object.entries(LIMITES)) {
    const valor = typeof origem[campo] === 'string' ? origem[campo].trim() : '';
    dados[campo] = valor;
    if (!valor) erros[campo] = 'Campo obrigatório.';
    else if (valor.length > maximo) erros[campo] = `Use no máximo ${maximo} caracteres.`;
  }

  const digitos = dados.telefone.replace(/\D/g, '');
  if (!erros.nome && dados.nome.length < 2) erros.nome = 'Informe seu nome.';
  if (!erros.telefone && (digitos.length < 10 || digitos.length > 13)) {
    erros.telefone = 'Informe o telefone com DDD.';
  }
  if (!erros.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email)) {
    erros.email = 'Informe um e-mail válido.';
  }
  if (!erros.ambiente && !AMBIENTES.includes(dados.ambiente)) {
    erros.ambiente = 'Selecione uma das opções.';
  }
  if (!erros.descricao && dados.descricao.length < 10) {
    erros.descricao = 'Conte um pouco mais (mínimo de 10 caracteres).';
  }

  return Object.keys(erros).length ? { erros } : { dados };
}
