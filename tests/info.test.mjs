// Sobre, Como encomendar, Antes de pedir, footer and the texts of the old Natal page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AVISOS_DE_ITEM, MINIMO_DE_KITS } from '../script/kit.mjs';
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

test('facts the owner still has to give point to WhatsApp, each one marked for later', () => {
  const codigo = ler('../script/kit.mjs') + ler('../script/kit-painel.mjs');
  assert.doesNotMatch(texto, /\[A |a definir|por vocês/i);
  assert.doesNotMatch(codigo, /\[[A-ZÀ-Ú][^\]\n]* [^\]\n]*: |a definir pela/);
  // Sobre, Antes de pedir and Natal: marker followed by the contact line
  const linha = `<a href="${dados.meta.whatsapp}" target="_blank" rel="noopener noreferrer">Entre em contato</a> para mais informações.</p>`;
  const marcadas = [...html.matchAll(/<!-- PENDENTE-VANESSA:(?:(?!-->)[\s\S])*-->\s*<p[^>]*>(.*)/g)].map((m) => m[1]);
  assert.deepEqual(marcadas, [linha, linha, linha]);
  assert.equal(html.match(/PENDENTE-VANESSA/g).length, 3);
  assert.doesNotMatch(codigo, /PENDENTE-VANESSA/);
});

test('kit: minimum of 6 announced, juice flavor chosen by the customer', () => {
  assert.equal(MINIMO_DE_KITS, 6);
  assert.match(ler('../script/kit-painel.mjs'), /`Mínimo de \$\{plural\(MINIMO_DE_KITS, 'kit', 'kits'\)\} por pedido\.`/);
  assert.deepEqual(AVISOS_DE_ITEM, {
    'kit-suco-caixinha': 'O sabor do suco é você quem escolhe: escreva nas Observações da sacola.',
  });
  // the free field the juice note points to exists and goes into the message
  assert.match(html, /<span>Observações \(opcional\)<\/span>\s*<textarea name="obs"/);
  assert.match(ler('../script/pedido.mjs'), /_Observações: \$\{obs\.trim\(\)\}_/);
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
