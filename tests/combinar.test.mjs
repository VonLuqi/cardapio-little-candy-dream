// Bag changes and prices recomputed from the menu: the "cento" adds up across lines.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adicionarNaSacola, chaveDoItem, lerSacola, mudarQuantidade, mudarSabor, remover, reprecificar, textoDaSacola,
} from '../script/sacola.mjs';
import { carrinhoAntigo, dados, item, produto } from './ajuda.mjs';

const guardar = (...itens) => itens.reduce((salvo, i, n) => adicionarNaSacola(salvo, i, `u${n}`), null);
const precos = (itens) => reprecificar(itens, dados.produtos);
const valores = (itens) => itens.map((i) => Number((i.preco * i.quantidade).toFixed(2)));
const somar = (itens) => valores(itens).reduce((a, b) => a + b, 0).toFixed(2);
const brigadeiro = (n) => item('docinhos-tradicionais', { distribuicao: { Brigadeiro: n } });

test('same sweet in two lines: 60 + 60 costs the cento plus 20 units (218, not 228)', () => {
  const salvo = guardar(brigadeiro(60), brigadeiro(60));
  const { itens, centos } = precos(lerSacola(salvo).itens);
  assert.equal(itens.length, 2, 'lines stay separate');
  assert.deepEqual(valores(itens), [109, 109]);
  assert.deepEqual(itens.map((i) => i.precoLabel), ['R$ 1,82', 'R$ 1,82']);
  assert.deepEqual(centos, [{ nome: 'Docinhos Tradicionais', quantidade: 120, total: 218, semCento: 228 }]);
});

test('shares add up to the cent with uneven lines', () => {
  for (const partes of [[60, 70, 0], [20, 40, 60], [100, 20, 20], [40, 40, 40], [20, 20, 160]]) {
    const linhas = partes.filter(Boolean).map(brigadeiro);
    const unidades = partes.reduce((a, b) => a + b, 0);
    const esperado = (Math.floor(unidades / 100) * 180 + (unidades % 100) * 1.9).toFixed(2);
    assert.equal(somar(precos(lerSacola(guardar(...linhas)).itens).itens), esperado, partes.join('+'));
  }
});

test('different sweets never share a cento', () => {
  const salvo = guardar(brigadeiro(60), item('docinhos-base-ninho', { distribuicao: { Ninho: 60 } }));
  const { itens, centos } = precos(lerSacola(salvo).itens);
  assert.deepEqual([valores(itens), centos], [[114, 114], []]);
});

test('removing a line gives the other one back its own price (a saved average is never reused)', () => {
  const juntos = precos(lerSacola(guardar(brigadeiro(60), brigadeiro(60))).itens).itens;
  const sobra = precos(remover(juntos, chaveDoItem(juntos[0]))).itens;
  assert.deepEqual(valores(sobra), [114]);
  assert.equal(sobra[0].precoLabel, 'R$ 1,90');
});

test('repricing is stable: doing it twice changes nothing', () => {
  const uma = precos(lerSacola(guardar(brigadeiro(60), brigadeiro(80), item('morango-do-amor'))).itens).itens;
  assert.deepEqual(precos(uma).itens, uma);
});

test('flavor steps: quantity follows, never below one step per flavor', () => {
  let itens = lerSacola(guardar(item('docinhos-tradicionais', { distribuicao: { Brigadeiro: 40, Beijinho: 20 } }))).itens;
  const chave = chaveDoItem(itens[0]);
  itens = mudarSabor(itens, chave, 'Brigadeiro', 1, 20);
  assert.deepEqual([itens[0].distribuicao, itens[0].quantidade], [{ Brigadeiro: 60, Beijinho: 20 }, 80]);
  itens = mudarSabor(itens, chave, 'Beijinho', -1, 20);
  assert.deepEqual([itens[0].distribuicao.Beijinho, itens[0].quantidade], [20, 80]);
  itens = mudarSabor(itens, chave, 'Brigadeiro', 1, 20);
  assert.deepEqual(valores(precos(itens).itens), [180]);
});

test('quantity steps stop at the minimum order', () => {
  let itens = lerSacola(guardar(item('morango-do-amor'))).itens;
  const chave = chaveDoItem(itens[0]);
  const mudar = (sentido) => mudarQuantidade(itens, chave, sentido, produto('morango-do-amor'));
  assert.equal(mudar(-1)[0].quantidade, 5);
  itens = mudar(1);
  assert.deepEqual([itens[0].quantidade, valores(precos(itens).itens)], [6, [60]]);
});

test('prices follow today\'s menu; removed products and sizes keep what was saved', () => {
  const base = { quantidade: 2, unidade: 'unidade', variante: '' };
  const { itens } = precos([
    { ...base, id: 'surpresa-de-uva', nome: 'Surpresa de Uva', preco: 2.5, precoLabel: 'R$ 2,50' },
    { ...base, id: 'sumiu', nome: 'Antigo', preco: 7, precoLabel: 'a partir de R$ 7,00' },
    { ...base, id: 'popcake', nome: 'Popcake', variante: 'Tamanho Z', preco: 9, precoLabel: 'R$ 9,00' },
    { ...base, id: 'bolo-aniversario', nome: 'Bolo', variante: produto('bolo-aniversario').tamanhos[2].nome, preco: 1, precoLabel: 'R$ 1,00' },
  ]);
  assert.deepEqual(valores(itens), [6, 14, 18, 360]);
  assert.equal(itens[3].precoLabel, 'a partir de R$ 180,00');
});

test('a line saved by the old pages in hundreds becomes units and joins the cento', () => {
  const velho = {
    id: 'docinhos-tradicionais', nome: 'Docinhos Tradicionais', preco: 180, precoLabel: 'R$ 180,00', unidade: 'cento',
    variante: '__dist_v', pedidoMinimo: 1, quantidade: 1, distribuicao: { Brigadeiro: 100 },
  };
  const { itens } = precos([velho, ...lerSacola(guardar(brigadeiro(20))).itens]);
  assert.deepEqual([itens[0].unidade, itens[0].quantidade, itens[0].pedidoMinimo], ['unidade', 100, 20]);
  assert.equal(somar(itens), '218.00');
});

test('order data: four fields, junk dropped', () => {
  const salvo = JSON.stringify({ versao: 2, itens: [{}, null], dados: { nome: 'Ana', data: 'amanhã', entrega: 'Moto', obs: 5 } });
  assert.deepEqual(lerSacola(salvo), { itens: [], dados: { nome: 'Ana', data: '', entrega: '', obs: '' } });
});

test('the old cart reads a bag saved by the new one: same items, total and data', () => {
  const salvo = guardar(brigadeiro(60), brigadeiro(60), item('natal-tortas', { sabores: ['2 Amores'] }));
  const sacola = lerSacola(salvo);
  const novo = textoDaSacola({
    itens: precos(sacola.itens).itens,
    dados: { nome: 'Ana', data: '2999-12-20', entrega: 'Entrega', obs: 'sem amendoim' },
  });
  const antigo = carrinhoAntigo(novo);
  assert.equal(antigo.itens.length, 3);
  assert.equal(antigo.total.toFixed(2), '303.00'); // 218 + 85
  assert.deepEqual({ ...antigo.dados }, { nome: 'Ana', data: '2999-12-20', entrega: 'Entrega' });
  assert.match(antigo.mensagem.replace(/\s/g, ' '), /• Docinhos Tradicionais — 60x — R\$ 109,00/);
});
