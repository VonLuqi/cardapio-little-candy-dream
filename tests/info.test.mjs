// Sobre, Como encomendar, Antes de pedir, footer and the texts of the old Natal page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AVISO_MINIMO, AVISOS_DE_ITEM } from '../script/kit.mjs';
import { dados, ler, produto } from './ajuda.mjs';

const html = ler('../index.html');
const texto = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
const rodape = html.slice(html.indexOf('<footer class="rodape">'), html.indexOf('</footer>', html.indexOf('<footer class="rodape">')));

test('the three text blocks and their anchors', () => {
  for (const marca of ['<section id="sobre"', '<section id="como-encomendar"', '<h2 id="antes-titulo">Antes de pedir</h2>']) {
    assert.ok(html.includes(marca), marca);
  }
  assert.equal(html.match(/<ol class="passos-do-pedido">[\s\S]*?<\/ol>/)[0].match(/<li>/g).length, 3);
});

test('footer: anchors, WhatsApp, Instagram and the allergen line from the data', () => {
  const links = [...rodape.matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(links, ['#sobre', '#como-encomendar', dados.meta.whatsapp, dados.meta.instagram]);
  assert.equal(rodape.match(/target="_blank" rel="noopener noreferrer"/g).length, 2);
  assert.ok(rodape.includes(`<p>${dados.meta.observacaoGeral}</p>`));
});

test('who makes the sweets is on the page, as the owner of the shop', () => {
  assert.ok(texto.includes('Quem faz os doces é a Vanessa, dona da confeitaria.'));
  assert.doesNotMatch(texto, /\bm[ãa]e\b|quem faz os doces e desde quando/i);
});

test('without JavaScript only the "ative o JavaScript" notice shows', () => {
  assert.match(html, /<noscript><style>\.carregando \{ display: none; \}<\/style><\/noscript>/);
  assert.match(html, /<p class="aviso carregando" role="status">Carregando o cardápio…<\/p>/);
});

test('minimum orders written in the text are the ones of the data', () => {
  assert.ok(texto.includes(`mínimo de ${produto('docinhos-tradicionais').pedidoMinimo} unidades de cada sabor`));
  assert.ok(texto.includes(`Morango do Amor: mínimo de ${produto('morango-do-amor').pedidoMinimo} unidades`));
});

test('facts the owner still has to give are hidden, each one marked for later', () => {
  const kit = ler('../script/kit.mjs');
  assert.doesNotMatch(texto, /\[A |a definir|por vocês/i);
  assert.doesNotMatch(kit + ler('../script/kit-painel.mjs'), /\[[A-ZÀ-Ú][^\]\n]* [^\]\n]*: |a definir pela/);
  assert.equal(html.match(/<!-- PENDENTE-VANESSA:/g).length, 3);
  assert.ok(kit.includes('PENDENTE-VANESSA: quantidade mínima de kits') && kit.includes('PENDENTE-VANESSA: sabores do suco'));
  assert.equal(AVISO_MINIMO, '');
  assert.deepEqual(AVISOS_DE_ITEM, {});
  // nothing empty is left on the page: no paragraph for a missing note, no box at the end of Natal
  assert.match(ler('../script/kit-painel.mjs'), /AVISO_MINIMO \? \[el\('p'/);
  assert.equal(html.match(/<template id="natal-pendente">([\s\S]*?)<\/template>/)[1].replace(/<!--[\s\S]*?-->/g, '').trim(), '');
});

test('Natal: intro quote, order ahead and the Pêssego badge; no raffle, coupon or old deadline', () => {
  const intro = html.match(/<template id="natal-intro">[\s\S]*?<\/template>/)[0].replace(/\s+/g, ' ');
  assert.ok(intro.includes('“Celebre o Natal com doçura. Nossas sobremesas são feitas artesanalmente para tornar sua ceia inesquecível.”'));
  assert.ok(intro.includes('Faça sua encomenda com antecedência.'));
  assert.ok(produto('natal-pave').sabores.includes('Pêssego'));
  assert.match(ler('../script/vitrine-painel.mjs'), /'natal-pave': \{ Pêssego: 'Clássico de Natal' \}/);
  assert.doesNotMatch(html + ler('../data/produtos.json'), /sorteio|cupom|19\/12/i);
});

test('no visual Rascunho tag or resolved placeholder comment remains', () => {
  assert.doesNotMatch(html, /class="rascunho"|Rascunho para revisão|placeholder for the (watercolor|3D strawberry)/);
  // the header keeps its slot, now filled by the 3D strawberry
  assert.ok(html.includes('<span class="morango" aria-hidden="true"></span>'));
});
