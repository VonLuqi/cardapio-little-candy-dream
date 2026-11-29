// Bag item shape and storage, checked against the real script/carrinho.js of the old pages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { adicionarNaSacola, CHAVE, VERSAO } from '../script/sacola.mjs';
import { carrinhoAntigo, carrinhoJs, item } from './ajuda.mjs';

test('same storage key and version as carrinho.js', () => {
  assert.match(carrinhoJs, new RegExp(`STORAGE_KEY = '${CHAVE}'`));
  assert.match(carrinhoJs, new RegExp(`STORAGE_VERSION = ${VERSAO};`));
});

test('sweets by flavor: units, exact total, distribution', () => {
  const novo = item('docinhos-tradicionais', { distribuicao: { Beijinho: 60, Brigadeiro: 60 } });
  assert.deepEqual({ ...novo, preco: null }, {
    id: 'docinhos-tradicionais', nome: 'Docinhos Tradicionais', preco: null, precoLabel: 'R$ 1,82', unidade: 'unidade',
    variante: '', pedidoMinimo: 20, quantidade: 120, distribuicao: { Brigadeiro: 60, Beijinho: 60 },
  });
  assert.equal((novo.preco * novo.quantidade).toFixed(2), '218.00');
  const abaixo = item('docinhos-tradicionais', { distribuicao: { Brigadeiro: 60 } });
  assert.deepEqual([abaixo.preco, abaixo.precoLabel, abaixo.quantidade], [1.9, 'R$ 1,90', 60]);
});

test('sizes, flavors, kg, groups and simple items', () => {
  assert.deepEqual(item('natal-pave', {
    tamanho: 1, quantidade: 2, sabores: ['Bombom de Travessa'], subOpcoes: { 'Bombom de Travessa': 'Uva' },
  }), {
    id: 'natal-pave', nome: 'Pavê de Natal', preco: 110, precoLabel: 'a partir de R$ 110,00', unidade: 'kg',
    variante: 'Com Bolacha Champagne', pedidoMinimo: 1, quantidade: 2, saboresSelecionados: ['Bombom de Travessa (Uva)'],
  });
  // a sub-option left over from a flavor that is no longer selected is not saved
  assert.deepEqual(item('natal-pave', { sabores: ['Limão'], subOpcoes: { 'Bombom de Travessa': 'Uva' } }).saboresSelecionados,
    ['Limão']);
  assert.deepEqual(item('natal-gingerbread', { tamanho: 1 }).variante, 'Gingerbread Decorado');
  const pote = item('bolo-de-pote', { grupos: [{ opcao: 'Bolo Branco', texto: '' }, { opcao: 'Limão', texto: '' }] });
  assert.deepEqual([pote.unidade, pote.variante, pote.saboresSelecionados],
    ['unidade', 'Médio', ['Tipo de Bolo: Bolo Branco', 'Recheio: Limão']]);
  const aniversario = item('bolo-aniversario', { tamanho: 2, grupos: [{ opcao: 'Outro', texto: ' Cenoura ' }] });
  assert.deepEqual([aniversario.precoLabel, aniversario.saboresSelecionados], ['a partir de R$ 180,00', ['Recheio: Cenoura']]);
  assert.equal(item('torta-recheada-zero', { sabores: ['x'] }).precoLabel, 'a partir de R$ 95,00');
  assert.deepEqual(item('popcake', { sabores: ['Chocolate Branco', 'Chocolate ao Leite'] }).saboresSelecionados,
    ['Chocolate ao Leite', 'Chocolate Branco']);
  assert.deepEqual(item('kit-salada-frutas').unidade, 'porção');
  assert.deepEqual(item('morango-do-amor'), {
    id: 'morango-do-amor', nome: 'Morango do Amor', preco: 10, precoLabel: 'R$ 10,00', unidade: 'unidade', variante: '',
    pedidoMinimo: 5, quantidade: 5,
  });
});

test('adding keeps the saved items and order data; equal items add up, flavored ones stay apart', () => {
  const antigo = { id: 'surpresa-de-uva', nome: 'Surpresa de Uva', preco: 3, precoLabel: 'R$ 3,00', quantidade: 2, unidade: 'unidade', variante: '' };
  const dadosDoPedido = { nome: 'Ana', data: '2999-12-20', entrega: 'Retirada' };
  let salvo = JSON.stringify({ versao: 2, itens: [antigo], dados: dadosDoPedido });
  salvo = adicionarNaSacola(salvo, item('surpresa-de-uva'), 'a');
  salvo = adicionarNaSacola(salvo, item('cone-trufado', { sabores: ['Ninho'] }), 'b');
  salvo = adicionarNaSacola(salvo, item('cone-trufado', { sabores: ['Ninho'] }), 'c');
  const { versao, itens, dados: guardados } = JSON.parse(salvo);
  assert.equal(versao, 2);
  assert.deepEqual(guardados, { ...dadosDoPedido, obs: '' });
  assert.deepEqual(itens.map((i) => [i.id, i.quantidade, i.variante]),
    [['surpresa-de-uva', 3, ''], ['cone-trufado', 1, '__dist_b'], ['cone-trufado', 1, '__dist_c']]);
  assert.equal(itens[1].tamanho, '');
});

test('oldest format (plain array), empty and broken storage', () => {
  const lista = JSON.stringify([{ id: 'x', nome: 'X', preco: 1, quantidade: 1 }]);
  assert.equal(JSON.parse(adicionarNaSacola(lista, item('surpresa-de-uva'), 'a')).itens.length, 2);
  for (const salvo of [null, '', 'não é json', '{}', '42']) {
    const novo = JSON.parse(adicionarNaSacola(salvo, item('surpresa-de-uva'), 'a'));
    assert.equal(novo.itens.length, 1, String(salvo));
    assert.deepEqual(novo.dados, { nome: '', data: '', entrega: '', obs: '' });
  }
});

test('the old cart accepts what the panel saves: items, total and WhatsApp message', () => {
  let salvo = null;
  const novos = [
    item('docinhos-tradicionais', { distribuicao: { Brigadeiro: 60, Beijinho: 60 } }),
    item('natal-pave', { tamanho: 1, quantidade: 2, sabores: ['Limão'] }),
    item('morango-do-amor'),
  ];
  novos.forEach((n, i) => { salvo = adicionarNaSacola(salvo, n, `u${i}`); });
  const { itens, total, mensagem } = carrinhoAntigo(salvo);
  assert.equal(itens.length, 3);
  assert.equal(total.toFixed(2), '488.00'); // 218 + 220 + 50
  const texto = mensagem.replace(/\s/g, ' ');
  assert.match(texto, /• Docinhos Tradicionais — 120x — R\$ 218,00\s+_Brigadeiro: 60 · Beijinho: 60_/);
  assert.match(texto, /• Pavê de Natal \(Com Bolacha Champagne\) \[kg\] — 2x — R\$ 220,00\s+_Limão_/);
  assert.match(texto, /\*Total: R\$ 488,00\*/);
});
