// Customers may still have a bag saved by the old site. The fixture is what its cart really saved
// (script/carrinho.js at 2b60cca, removed afterwards): docinhos by unit and by "cento", a sized
// product, merged simple items, a kit and the order data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ajustarAoMinimo, chaveDoItem, CHAVE, lerSacola, VERSAO } from '../script/sacola.mjs';
import { mensagemDoPedido, resumoDoPedido } from '../script/pedido.mjs';
import { dados, ler } from './ajuda.mjs';

const salvo = ler('./fixtures/sacola-antiga.json');
const HOJE = '2026-12-05';

test('same storage key and version as the old site', () => {
  assert.deepEqual([CHAVE, VERSAO], ['lcd_carrinho_v1', 2]);
  assert.equal(JSON.parse(salvo).versao, VERSAO);
});

test('every saved line and the order data are read', () => {
  const sacola = lerSacola(salvo);
  assert.deepEqual(sacola.itens.map((i) => [i.id, i.quantidade, i.unidade]), [
    ['docinhos-tradicionais', 60, 'unidade'], ['docinhos-base-ninho', 1, 'cento'], ['popcake', 3, 'unidade'],
    ['morango-do-amor', 10, 'unidade'], ['kit-festa', 3, 'kit'],
  ]);
  assert.deepEqual(sacola.dados, { nome: 'Ana', data: '2999-12-20', entrega: 'Entrega', obs: '' });
});

test('same total as the old cart showed (R$ 454,00) and a complete message', () => {
  const sacola = lerSacola(salvo);
  const resumo = resumoDoPedido(sacola, dados, HOJE);
  assert.deepEqual([resumo.total, resumo.bloqueadas], [454, 0]);
  assert.deepEqual([resumo.itens[1].quantidade, resumo.itens[1].unidade], [100, 'unidade']);
  // 3 kits saved by the old site: priced as saved, but under the minimum of 6 until the customer adjusts
  assert.equal(resumo.curtas, 1);
  assert.equal(mensagemDoPedido(sacola, dados, HOJE), null);
  const kitAntigo = sacola.itens.find((i) => i.unidade === 'kit');
  const ajustada = { ...sacola, itens: ajustarAoMinimo(sacola.itens, chaveDoItem(kitAntigo)) };
  assert.equal(resumoDoPedido(ajustada, dados, HOJE).total, 454 + 3 * 13);
  const mensagem = mensagemDoPedido(ajustada, dados, HOJE).replace(/\s/g, ' ');
  assert.match(mensagem, /• Popcake \(Cake Pop\) \(Tamanho M\) — 3x — R\$ 21,00\s+_Chocolate Branco_/);
  assert.match(mensagem, /• Kit Festa \[kit\] — 6x — R\$ 78,00\s+_Itens: Mini Cupcake, Salada de Frutas_/);
  assert.match(mensagem, /Nome: Ana\s+Para: 20\/12\/2999\s+Entrega/);
});
