const SVG_NS = 'http://www.w3.org/2000/svg';

/** Ícone do sprite local (assets/icons/lucide.svg), criado sem interpretar HTML. */
export function icone(nome, classe = 'icon') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', classe);
  svg.setAttribute('aria-hidden', 'true');
  const uso = document.createElementNS(SVG_NS, 'use');
  uso.setAttribute('href', `assets/icons/lucide.svg#${nome}`);
  svg.append(uso);
  return svg;
}
