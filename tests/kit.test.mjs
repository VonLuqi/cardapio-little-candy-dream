// Custom Kit Festa: choices, estimate, saved item.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escolhaDoKit, kitDo, MINIMO_DE_KITS, montarItemDoKit, opcoesDoItem, orcarKit, pendenciaDoKit, precoDoKit,
} from '../script/kit.mjs';
import { adicionarNaSacola, lerSacola, reprecificar } from '../script/sacola.mjs';
import { carrinhoAntigo, dados, ler, produto } from './ajuda.mjs';

const kit = kitDo(dados);
const escolha = (mudancas) => ({ ...escolhaDoKit(), ...mudancas });
const SANDUICHE = 'kit-sanduiche-natural';
/** The approved M7 example: 3 items, 10 kits. */
const exemplo = escolha({
  marcados: ['kit-suco-caixinha', 'kit-mini-cupcake', SANDUICHE], opcoes: { [SANDUICHE]: 'Salgadinho' }, quantidade: 10,
});

test('four items with the menu prices', () => {
  assert.deepEqual(kit.itens.map((p) => [p.nome, p.preco]), [
    ['Mini Cupcake', 6], ['Salada de Frutas', 7], ['Sanduíche Natural ou Salgadinho', 6], ['Suco de Caixinha', 4],
  ]);
});

test('start: nothing marked, one kit, not ready', () => {
  assert.deepEqual(escolhaDoKit(), { marcados: [], opcoes: {}, quantidade: 1 });
  assert.equal(MINIMO_DE_KITS, 1, 'owner pending: the old page allows one kit');
  assert.equal(pendenciaDoKit(kit, escolhaDoKit()), 'Escolha os itens do kit');
  assert.deepEqual(orcarKit(kit, escolhaDoKit()), { itens: 0, porKit: 0, quantidade: 1, total: 0 });
});

test('tapped card: that item starts marked; the sandwich still asks for its option', () => {
  assert.deepEqual(escolhaDoKit('kit-suco-caixinha'), { marcados: ['kit-suco-caixinha'], opcoes: {}, quantidade: 1 });
  assert.equal(pendenciaDoKit(kit, escolhaDoKit('kit-suco-caixinha')), '');
  assert.equal(orcarKit(kit, escolhaDoKit('kit-salada-frutas')).total, 7);
  assert.equal(pendenciaDoKit(kit, escolhaDoKit(SANDUICHE)), 'Escolha Sanduíche Natural ou Salgadinho');
});

test('estimate: all four = 23 per kit; M7 example = 16 per kit, 160 for ten', () => {
  assert.equal(orcarKit(kit, escolha({ marcados: kit.itens.map((p) => p.id) })).porKit, 23);
  assert.deepEqual(orcarKit(kit, exemplo), { itens: 3, porKit: 16, quantidade: 10, total: 160 });
});

test('sandwich or savory snack: one of the two must be chosen', () => {
  assert.deepEqual(opcoesDoItem(produto(SANDUICHE)), ['Sanduíche Natural', 'Salgadinho']);
  assert.deepEqual(opcoesDoItem(produto('kit-mini-cupcake')), []);
  assert.equal(pendenciaDoKit(kit, escolha({ marcados: [SANDUICHE] })), 'Escolha Sanduíche Natural ou Salgadinho');
  assert.equal(pendenciaDoKit(kit, exemplo), '');
  // an option left over from an unmarked item asks for nothing and is not saved
  const sem = escolha({ marcados: ['kit-mini-cupcake'], opcoes: { [SANDUICHE]: 'Salgadinho' } });
  assert.deepEqual([pendenciaDoKit(kit, sem), montarItemDoKit(kit, sem).saboresSelecionados], ['', ['Mini Cupcake']]);
});

test('saved item: unit "kit", menu order, same shape as the old builder', () => {
  const item = montarItemDoKit(kit, exemplo);
  assert.deepEqual(item, {
    id: 'kit-festa', variante: '', nome: 'Kit Festa', preco: 16, precoLabel: 'R$ 16,00 / kit', unidade: 'kit', pedidoMinimo: 1,
    quantidade: 10, saboresSelecionados: ['Mini Cupcake', 'Salgadinho', 'Suco de Caixinha'],
  });
  const antigo = ler('../script/menu-renderer.js');
  for (const campo of Object.keys(item)) assert.match(antigo, new RegExp(`\\n\\s+${campo}[:,]`), campo);
});

test('two kits stay as two lines; the old cart reads them', () => {
  let salvo = adicionarNaSacola(null, montarItemDoKit(kit, exemplo), 'a');
  salvo = adicionarNaSacola(salvo, montarItemDoKit(kit, exemplo), 'b');
  const { itens, total, mensagem } = carrinhoAntigo(salvo);
  assert.deepEqual([itens.length, total], [2, 320]);
  assert.match(mensagem.replace(/\s/g, ' '), /• Kit Festa \[kit\] — 10x — R\$ 160,00\s+_Itens: Mini Cupcake, Salgadinho, Suco de Caixinha_/);
});

test('a saved kit is repriced by item names, including kits made on the old page', () => {
  assert.equal(precoDoKit(['Mini Cupcake', 'Sanduíche Natural ou Salgadinho'], dados.produtos), 12);
  assert.equal(precoDoKit(['Sanduíche Natural', 'Suco de Caixinha'], dados.produtos), 10);
  assert.equal(precoDoKit(['Item que saiu'], dados.produtos), null);
  const velho = { ...montarItemDoKit(kit, exemplo), preco: 1, precoLabel: 'R$ 1,00 / kit' };
  const [novo] = reprecificar(lerSacola(JSON.stringify([velho])).itens, dados.produtos).itens;
  assert.deepEqual([novo.preco, novo.precoLabel], [16, 'R$ 16,00 / kit']);
});
