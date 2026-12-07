/**
 * Sanitização de texto vindo do usuário.
 *
 * É uma camada de defesa em profundidade: a proteção principal contra XSS é
 * escapar na saída (e-mail) e usar textContent no navegador; contra SQL
 * Injection, são as consultas parametrizadas.
 */

// Caracteres de controle (exceto \t \n \r), zero-width e marcadores de direção (bidi).
const CONTROLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩﻿]/g;

// Tag ou comentário HTML, inclusive sem o ">" final. "3 < 4" não casa (não há letra após "<").
const TAG = /<\/?[a-z!?][^>]*(?:>|$)/gi;

// Esquemas executáveis. Navegadores ignoram espaços/tabs dentro do esquema ("java\tscript:").
const comLetrasSoltas = (palavra) => new RegExp(`${palavra.split('').join('\\s*')}\\s*:`, 'gi');
const ESQUEMAS = [comLetrasSoltas('javascript'), comLetrasSoltas('vbscript'), /data\s*:\s*text\s*\/\s*html/gi];

// Atributos de evento: onerror=, onload=, onclick= ...
const HANDLERS = /\bon[a-z]{3,20}\s*=/gi;

export function limparTexto(valor, { multilinha = false } = {}) {
  let texto = String(valor).normalize('NFC').replace(CONTROLE, '');

  // Repete até estabilizar, para neutralizar construções aninhadas como "<<script>script>".
  let anterior;
  do {
    anterior = texto;
    texto = texto.replace(TAG, '').replace(HANDLERS, '');
    for (const esquema of ESQUEMAS) texto = texto.replace(esquema, '');
  } while (texto !== anterior);

  texto = multilinha
    ? texto.replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n')
    : texto.replace(/\s+/g, ' ');
  return texto.trim();
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };

/** Escapa o texto para uso seguro em HTML (corpo ou atributo). */
export function escaparHtml(valor) {
  return String(valor ?? '').replace(/[&<>"'`]/g, (caractere) => ESCAPES[caractere]);
}

/** Texto de linha única, para assuntos de e-mail (sem quebras de linha). */
export function umaLinha(valor, maximo = 120) {
  return String(valor ?? '').replace(CONTROLE, '').replace(/\s+/g, ' ').trim().slice(0, maximo);
}
