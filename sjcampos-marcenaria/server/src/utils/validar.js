import { z } from 'zod';
import { limparTexto } from './sanitizar.js';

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

// Limites máximos de cada campo (também há CHECKs equivalentes no banco).
export const LIMITES = { nome: 120, telefone: 20, email: 160, ambiente: 60, descricao: 2000 };

const erroDeTexto = (problema) => (problema.input === undefined ? 'Campo obrigatório.' : 'Valor inválido.');

/** Texto: apara, limita o tamanho, remove HTML/scripts e exige um mínimo depois da limpeza. */
function texto({ max, min, mensagemMin, multilinha = false }) {
  return z
    .string({ error: erroDeTexto })
    .trim()
    .max(max, `Use no máximo ${max} caracteres.`)
    .transform((valor) => limparTexto(valor, { multilinha }))
    .pipe(z.string().min(min, mensagemMin));
}

const digitos = (valor) => valor.replace(/\D/g, '');

const schemaOrcamento = z.strictObject({
  nome: texto({ max: LIMITES.nome, min: 2, mensagemMin: 'Informe seu nome.' }),

  telefone: z
    .string({ error: erroDeTexto })
    .trim()
    .max(LIMITES.telefone, `Use no máximo ${LIMITES.telefone} caracteres.`)
    .regex(/^[0-9()+\-.\s]+$/, 'Informe apenas números, com DDD.')
    .refine((valor) => digitos(valor).length >= 10 && digitos(valor).length <= 13, 'Informe o telefone com DDD.'),

  email: z
    .string({ error: erroDeTexto })
    .trim()
    .max(LIMITES.email, `Use no máximo ${LIMITES.email} caracteres.`)
    .pipe(z.email('Informe um e-mail válido.'))
    .transform((valor) => valor.toLowerCase()),

  ambiente: z.enum(AMBIENTES, { error: 'Selecione uma das opções.' }),

  // Consentimento (LGPD): precisa ser o booleano true; "true", 1 ou ausência são recusados.
  aceite_privacidade: z.literal(true, { error: 'Para enviar, é necessário aceitar a Política de Privacidade.' }),

  descricao: texto({
    max: LIMITES.descricao,
    min: 10,
    mensagemMin: 'Conte um pouco mais (mínimo de 10 caracteres).',
    multilinha: true,
  }),
});

/**
 * Valida e sanitiza o corpo de POST /api/orcamentos.
 * Campos desconhecidos são rejeitados (strict). Retorna { dados } ou { erros }.
 */
export function validarOrcamento(corpo) {
  const resultado = schemaOrcamento.safeParse(corpo);
  if (resultado.success) return { dados: resultado.data };

  const erros = {};
  for (const problema of resultado.error.issues) {
    // Não repetimos no retorno os nomes de campos enviados pelo cliente.
    const campo = problema.path[0] ?? '_';
    erros[campo] ??= campo === '_' ? 'Requisição inválida.' : problema.message;
  }
  return { erros };
}
