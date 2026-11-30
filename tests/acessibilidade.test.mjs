// Findings of the screen reader and cross-browser QA (T583): what keeps them fixed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ler } from './ajuda.mjs';

const html = ler('../index.html');
const vitrine = ler('../script/vitrine.mjs');
const painel = ler('../script/vitrine-painel.mjs');
const sacola = ler('../script/sacola-painel.mjs');
const css = (nome) => ler(`../css/${nome}.css`).replaceAll(/\/\*[\s\S]*?\*\//g, '');

/** Body of the first block that starts at `inicio`, up to the next line with only "}" at its indentation. */
const trecho = (texto, inicio, fim) => texto.slice(texto.indexOf(inicio), texto.indexOf(fim, texto.indexOf(inicio)));

test('F1: the added-to-bag notice is written after the panel closed, into a region never hidden', () => {
  const avisar = trecho(vitrine, 'function avisar', '\n}\n');
  assert.match(avisar, /aviso\.textContent = '';\s*relogioDoAviso = setTimeout\(\(\) => \{\s*aviso\.textContent = texto;[\s\S]*?\}, 300\);/);
  assert.match(avisar, /setTimeout\(\(\) => \{ aviso\.textContent = ''; \}, 300\)/);
  const regra = trecho(css('painel'), '.aviso-sacola {', '@media');
  assert.doesNotMatch(regra, /visibility\s*:/);
  assert.match(regra, /pointer-events: none;/);
});

test('F2: an empty search is told by the live region that is already in the page', () => {
  assert.match(vitrine, /quantos \? `\$\{quantos\} resultados` : 'Nenhum doce encontrado'/);
  assert.match(vitrine, /contagem\.classList\.toggle\('so-leitor', !quantos\)/);
  assert.doesNotMatch(vitrine, /contagem\.hidden/);
  assert.doesNotMatch(vitrine, /class: 'vazio', role: 'status'/);
});

test('F3: editing a bag line changes it in place', () => {
  const alternar = trecho(sacola, 'function alternarEdicao', '\n  }\n');
  assert.match(alternar, /setAttribute\('aria-expanded'/);
  assert.doesNotMatch(alternar, /replaceChildren|desenhar\(\)/);
  assert.match(sacola, /classList\.contains\('item-editar'\)\) \{\s*alternarEdicao\(chave\);/);
});

test('F4: the date field is inside a group named by its question', () => {
  assert.match(html, /<fieldset class="entrada">\s*<legend id="sacola-data-rotulo">Para quando\? \(opcional\)<\/legend>\s*<input type="date" name="data" aria-labelledby="sacola-data-rotulo" \/>/);
});

test('F5: closing a window with nothing to return to leaves the focus on the menu', () => {
  assert.match(vitrine, /if \(!volta\) \{[^}]*vitrine\.focus\(\{ preventScroll: true \}\);\s*return;/);
  assert.match(vitrine, /replaceState\(null, '', `\$\{location\.search\}#\$\{atual\.ancora\}`\);\s*vitrine\.focus\(\{ preventScroll: true \}\);/);
});

test('F6: after a tap the panel starts on its title; the keyboard still starts on the close button', () => {
  assert.match(painel, /if \(porPonteiro\) titulo\.tabIndex = -1;\s*else titulo\.removeAttribute\('tabindex'\);\s*if \(!dialogo\.open\) dialogo\.showModal\(\);/);
  assert.match(css('painel'), /#painel-titulo:focus \{\s*outline: none;/);
  assert.match(ler('../script/vitrine-dom.mjs'), /e\.shiftKey && document\.activeElement\?\.matches\('\.painel-topo h2'\)/);
});

test('N1: the Natal sky is a named region', () => {
  assert.match(html, /<section class="ceu" aria-labelledby="ceu-titulo" hidden>[\s\S]*?<h2 id="ceu-titulo"><\/h2>[\s\S]*?<\/section>/);
});

test('still Natal frame: the snow stays above the title', () => {
  assert.match(css('movimento'), /\.ceu\[data-natal='parado'\] \.lc-neve \{[^}]*order: -1;\s*flex: 1;/);
});

test('keyboard focus stays below the pinned bars, without moving the page on the tabs', () => {
  const folha = css('movimento');
  for (const altura of [92, 104]) {
    assert.match(folha, new RegExp(`scroll-padding-top: ${altura}px;`));
    assert.match(folha, new RegExp(`\\.abas a \\{\\s*scroll-margin-top: -${altura}px;`));
  }
  assert.match(folha, /html\.lc-com-topo \.abas \{\s*top: 40px;/);
});
