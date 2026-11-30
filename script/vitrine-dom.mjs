/** Small DOM helpers shared by the menu, the panel and the bag. */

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

/** Radio or checkbox drawn as a chip. */
export function chip(tipo, nome, valor, rotulo, dados = {}) {
  const entrada = el('input', { type: tipo, name: nome, value: valor });
  for (const [chave, v] of Object.entries(dados)) entrada.dataset[chave] = v;
  return el('label', { class: 'chip' }, entrada,
    el('span', { class: 'chip-corpo' }, icone('check', 16), el('span', { class: 'chip-texto' }, semQuebra(rotulo))));
}

export function grupoDeChips(titulo, ajuda, chips) {
  const campo = el('fieldset', { class: 'campo' }, el('legend', {}, titulo));
  if (ajuda) campo.append(el('p', { class: 'ajuda' }, ajuda));
  campo.append(el('div', { class: 'chips' }, ...chips));
  return campo;
}

/** Quantity stepper; the buttons carry `data-alvo` and `data-sentido` (-1 or 1). */
export function passo(alvo, rotulo, valor) {
  const botao = (sentido, nomeDoIcone, verbo) => el('button', {
    type: 'button', class: 'redondo', 'data-alvo': alvo, 'data-sentido': sentido, 'aria-label': `${verbo} ${rotulo}`,
  }, icone(nomeDoIcone));
  return el('div', { class: 'passo', 'data-linha': alvo },
    el('span', { class: 'passo-rotulo' }, rotulo),
    botao(-1, 'menos', 'Diminuir'),
    el('output', { 'aria-label': rotulo }, String(valor)),
    botao(1, 'mais', 'Aumentar'));
}

/** Behaviour shared by the modal sheets: close button, veil click and a Tab key that stays inside. */
export function ligarDialogo(dialogo) {
  dialogo.querySelector('.painel-fechar').addEventListener('click', () => dialogo.close());

  // the modal dialog already blocks the page; this also keeps Tab from leaving for the browser bar
  dialogo.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const alvos = [...dialogo.querySelectorAll('button:not(:disabled), input, textarea, summary')]
      .filter((no) => no.getClientRects().length);
    const [primeiro, ultimo] = [alvos[0], alvos.at(-1)];
    // nothing comes before a focused title: going back from it wraps as well
    const doTitulo = e.shiftKey && document.activeElement?.matches('.painel-topo h2');
    if (!doTitulo && document.activeElement !== (e.shiftKey ? primeiro : ultimo)) return;
    e.preventDefault();
    (e.shiftKey ? ultimo : primeiro).focus();
  });

  // a click on the veil targets the dialog itself; ignore drags that started inside the panel
  let comecouNoVeu = false;
  dialogo.addEventListener('pointerdown', (e) => { comecouNoVeu = e.target === dialogo; });
  dialogo.addEventListener('click', (e) => { if (comecouNoVeu && e.target === dialogo) dialogo.close(); });
}

/**
 * Painted watercolor (4:3, transparent); the size is declared so nothing moves when it arrives.
 * `sizes` is the width it is drawn at. A file that fails to load leaves its place blank.
 */
export function ilustracao({ src, srcset, alt }, sizes, classe = '') {
  // src goes last: the browser must already know the other candidates
  const img = el('img', {
    class: `arte ${classe}`.trim(), width: 640, height: 480, loading: 'lazy', decoding: 'async', alt, sizes, srcset, src,
  });
  img.addEventListener('error', () => { img.style.visibility = 'hidden'; });
  return img;
}

/** Narrow boxes must never break between "R$" and the number. */
export const semQuebra = (texto) => texto.replaceAll(/R\$\s/g, 'R$ ');
