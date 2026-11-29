/** Small DOM helpers shared by the menu and the product panel. */

/** Element with attributes and children. Text children are never parsed as HTML. */
export function el(tag, atributos = {}, ...filhos) {
  const no = document.createElement(tag);
  for (const [nome, valor] of Object.entries(atributos)) no.setAttribute(nome, valor);
  no.append(...filhos);
  return no;
}

const SVG = 'http://www.w3.org/2000/svg';

/** Decorative icon from the own sprite. */
export function icone(nome, tamanho = 20) {
  const svg = document.createElementNS(SVG, 'svg');
  for (const [atributo, valor] of Object.entries({ width: tamanho, height: tamanho, 'aria-hidden': 'true', focusable: 'false' })) {
    svg.setAttribute(atributo, valor);
  }
  svg.classList.add('icone', `icone-${nome}`);
  const uso = document.createElementNS(SVG, 'use');
  uso.setAttribute('href', `assets/icons.svg#${nome}`);
  svg.append(uso);
  return svg;
}

/** Placeholder for the watercolor art of a later phase. */
export const arte = (classe = '') => el('div', { class: `arte ${classe}`.trim(), 'aria-hidden': 'true' });

/** Narrow boxes must never break between "R$" and the number. */
export const semQuebra = (texto) => texto.replaceAll(/R\$\s/g, 'R$ ');
