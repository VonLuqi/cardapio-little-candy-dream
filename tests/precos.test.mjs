// Every price rule and the required choices of the product panel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  distribuiPorSabor, escolhaInicial, escolhaPendente, orcar, quantidadeEscolhida, totalComCento,
} from '../script/vitrine-regras.mjs';

const dados = JSON.parse(readFileSync(new URL('../data/produtos.json', import.meta.url), 'utf8'));
const produto = (id) => dados.produtos.find((p) => p.id === id);
/** Price of a product with some choices changed. */
const preco = (id, mudancas = {}) => orcar(produto(id), { ...escolhaInicial(produto(id)), ...mudancas });
const pendente = (id, mudancas = {}) => escolhaPendente(produto(id), { ...escolhaInicial(produto(id)), ...mudancas });

test('cento: unit price below 100, cento at 100, cento + rest by unit above', () => {
  const tradicionais = (unidades) => totalComCento(unidades, 1.9, 180);
  assert.equal(tradicionais(20), 38);
  assert.equal(tradicionais(99), 188.1);
  assert.equal(tradicionais(100), 180);
  assert.equal(tradicionais(120), 218);
  assert.equal(tradicionais(120).toFixed(2), '218.00');
  assert.equal(tradicionais(200), 360);
  assert.equal(tradicionais(220), 398);
});

test('120 un of the traditional sweets = R$ 218,00 and the notice only from 100 units', () => {
  const com = (n) => preco('docinhos-tradicionais', { distribuicao: { Brigadeiro: n } });
  assert.equal(com(120).total, 218);
  assert.deepEqual([com(80).total, com(80).centoAplicado], [152, false]);
  assert.deepEqual([com(100).total, com(100).centoAplicado, com(100).semCento], [180, true, 190]);
  assert.deepEqual([com(120).centoAplicado, com(120).semCento], [true, 228]);
  assert.equal(preco('docinhos-base-ninho', { distribuicao: { Ninho: 60, Beijinho: 60 } }).total, 218);
});

test('gourmet cento has its own prices', () => {
  const com = (n) => preco('brigadeiro-gourmet', { distribuicao: { Oreo: n } });
  assert.equal(com(80).total, 208);
  assert.equal(com(100).total, 250);
  assert.equal(com(120).total, 302);
});

test('flavor distribution: minimum 20 per flavor, quantity is the sum', () => {
  assert.deepEqual(dados.produtos.filter(distribuiPorSabor).map((p) => p.id),
    ['docinhos-tradicionais', 'docinhos-base-ninho', 'brigadeiro-gourmet']);
  const p = produto('docinhos-tradicionais');
  assert.equal(quantidadeEscolhida(p, escolhaInicial(p)), 0);
  assert.equal(quantidadeEscolhida(p, { ...escolhaInicial(p), distribuicao: { Brigadeiro: 40, Beijinho: 20 } }), 60);
  assert.equal(pendente('docinhos-tradicionais'), 'Escolha os sabores');
  assert.equal(pendente('docinhos-tradicionais', { distribuicao: { Ninho: 20 } }), '');
});

test('minimum order starts the quantity', () => {
  assert.equal(escolhaInicial(produto('morango-do-amor')).quantidade, 5);
  assert.equal(preco('morango-do-amor').total, 50);
  assert.equal(preco('morango-do-amor-zero').total, 75);
  assert.equal(escolhaInicial(produto('surpresa-de-uva')).quantidade, 1);
});

test('sizes set the unit price', () => {
  assert.equal(preco('popcake', { quantidade: 3 }).total, 12);
  assert.equal(preco('popcake', { tamanho: 1, quantidade: 3 }).total, 21);
  assert.deepEqual([preco('natal-tortas', { tamanho: 2 }).total, preco('natal-tortas', { tamanho: 2 }).aPartirDe], [130, false],
    'tortas add-on is agreed on WhatsApp and never summed');
  assert.equal(preco('bolo-de-pote', { tamanho: 1, quantidade: 4 }).total, 60);
  assert.equal(preco('copinho-de-chocolate', { quantidade: 3 }).total, 10.5);
});

test('open prices are "a partir de"', () => {
  for (const [id, mudancas, total] of [
    ['bolo-aniversario', { tamanho: 2 }, 180], ['cupcakes', { quantidade: 10 }, 50], ['torta-recheada-zero', {}, 95],
  ]) {
    assert.deepEqual([preco(id, mudancas).total, preco(id, mudancas).aPartirDe], [total, true], id);
  }
});

test('per kg: whole kilos, "a partir de" only when version or size changes the price', () => {
  const resumo = (id, mudancas) => [preco(id, mudancas).total, preco(id, mudancas).aPartirDe];
  assert.deepEqual(resumo('natal-pave', { tamanho: 1, quantidade: 2 }), [220, true]);
  assert.deepEqual(resumo('natal-pave', {}), [85, true]);
  assert.deepEqual(resumo('natal-gingerbread', { tamanho: 1, quantidade: 3 }), [300, true]);
  assert.deepEqual(resumo('natal-biscoitos', { quantidade: 2 }), [160, false]);
  assert.deepEqual(resumo('pave-artesanal-zero', { quantidade: 2 }), [220, false]);
});

test('required choices, in order, then ready', () => {
  assert.equal(pendente('cone-trufado'), 'Escolha o recheio');
  assert.equal(pendente('cone-trufado', { sabores: ['Ninho'] }), '');
  assert.equal(pendente('popcake'), 'Escolha a cobertura');
  assert.equal(pendente('natal-tortas'), 'Escolha o sabor');
  // Pavê: one flavor per pavê is an assumption [owner confirms]
  assert.equal(produto('natal-pave').saborUnico, true);
  assert.equal(pendente('natal-pave', { sabores: ['Bombom de Travessa'] }), 'Escolha Uva ou Morango');
  assert.equal(pendente('natal-pave', { sabores: ['Bombom de Travessa'], subOpcoes: { 'Bombom de Travessa': 'Uva' } }), '');
  assert.equal(pendente('natal-pave', { sabores: ['Limão'] }), '');
  assert.equal(pendente('natal-gingerbread'), '');

  const grupos = (...opcoes) => ({ grupos: opcoes.map(([opcao, texto = '']) => ({ opcao, texto })) });
  assert.equal(pendente('bolo-de-pote'), 'Escolha: Tipo de Bolo');
  assert.equal(pendente('bolo-de-pote', grupos(['Bolo Branco'], [''])), 'Escolha: Recheio');
  assert.equal(pendente('bolo-de-pote', grupos(['Bolo Branco'], ['Limão'])), '');
  assert.equal(pendente('bolo-aniversario', grupos(['Outro', '  '])), 'Descreva o recheio');
  assert.equal(pendente('bolo-aniversario', grupos(['Outro', 'Cenoura'])), '');
});
