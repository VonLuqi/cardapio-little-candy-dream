// Custom Kit Festa: choices, estimate, saved item.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escolhaDoKit, kitDo, MINIMO_DE_KITS, montarItemDoKit, opcoesDoItem, orcarKit, pendenciaDoKit, precoDoKit,
} from '../script/kit.mjs';
import { mensagemDoPedido, resumoDoPedido } from '../script/pedido.mjs';
import {
  abaixoDoMinimo, adicionarNaSacola, ajustarAoMinimo, chaveDoItem, lerSacola, minimoDoItem, mudarQuantidade, reprecificar,
} from '../script/sacola.mjs';
import { dados, ler, produto } from './ajuda.mjs';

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
  assert.deepEqual(escolhaDoKit(), { marcados: [], opcoes: {}, quantidade: 6 });
  assert.equal(MINIMO_DE_KITS, 6, 'minimum order set by the owner');
  assert.equal(pendenciaDoKit(kit, escolhaDoKit()), 'Escolha os itens do kit');
  assert.deepEqual(orcarKit(kit, escolhaDoKit()), { itens: 0, porKit: 0, quantidade: 6, total: 0 });
});

test('tapped card: that item starts marked; the sandwich still asks for its option', () => {
  assert.deepEqual(escolhaDoKit('kit-suco-caixinha'), { marcados: ['kit-suco-caixinha'], opcoes: {}, quantidade: 6 });
  assert.equal(pendenciaDoKit(kit, escolhaDoKit('kit-suco-caixinha')), '');
  assert.equal(orcarKit(kit, escolhaDoKit('kit-salada-frutas')).total, 6 * 7);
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

test('saved item: unit "kit", items in menu order', () => {
  assert.deepEqual(montarItemDoKit(kit, exemplo), {
    id: 'kit-festa', variante: '', nome: 'Kit Festa', preco: 16, precoLabel: 'R$ 16,00 / kit', unidade: 'kit', pedidoMinimo: 6,
    quantidade: 10, saboresSelecionados: ['Mini Cupcake', 'Salgadinho', 'Suco de Caixinha'],
  });
});

test('two equal kits stay as two lines', () => {
  let salvo = adicionarNaSacola(null, montarItemDoKit(kit, exemplo), 'a');
  salvo = adicionarNaSacola(salvo, montarItemDoKit(kit, exemplo), 'b');
  assert.deepEqual(lerSacola(salvo).itens.map((i) => i.quantidade), [10, 10]);
});

test('a saved kit is repriced by item names, including kits made on the old page', () => {
  assert.equal(precoDoKit(['Mini Cupcake', 'Sanduíche Natural ou Salgadinho'], dados.produtos), 12);
  assert.equal(precoDoKit(['Sanduíche Natural', 'Suco de Caixinha'], dados.produtos), 10);
  assert.equal(precoDoKit(['Item que saiu'], dados.produtos), null);
  const velho = { ...montarItemDoKit(kit, exemplo), preco: 1, precoLabel: 'R$ 1,00 / kit' };
  const [novo] = reprecificar(lerSacola(JSON.stringify([velho])).itens, dados.produtos).itens;
  assert.deepEqual([novo.preco, novo.precoLabel], [16, 'R$ 16,00 / kit']);
});

test('bag: a kit line starts at 6 and never goes below it; an old smaller line only goes up', () => {
  const novo = montarItemDoKit(kit, { ...escolhaDoKit('kit-mini-cupcake') });
  assert.equal(novo.quantidade, 6);
  const mais = mudarQuantidade([novo], chaveDoItem(novo), 1);
  assert.equal(mais[0].quantidade, 7);
  const volta = mudarQuantidade(mudarQuantidade(mais, chaveDoItem(novo), -1), chaveDoItem(novo), -1);
  assert.equal(volta[0].quantidade, 6);
  // saved by the old site with 3 kits and a minimum of 1: kept as it is, minus does nothing
  const antigo = { ...novo, pedidoMinimo: 1, quantidade: 3 };
  assert.equal(minimoDoItem(antigo), 6);
  assert.equal(mudarQuantidade([antigo], chaveDoItem(antigo), -1)[0].quantidade, 3);
  assert.equal(mudarQuantidade([antigo], chaveDoItem(antigo), 1)[0].quantidade, 4);
});

test('old cart with 1 kit: nothing changes on its own, sending is blocked until the customer adjusts', () => {
  const umKit = { ...montarItemDoKit(kit, escolhaDoKit('kit-mini-cupcake')), pedidoMinimo: 1, quantidade: 1, variante: '__dist_a' };
  const salva = lerSacola(JSON.stringify([umKit]));
  const antes = resumoDoPedido(salva, dados, '2026-11-30');
  assert.deepEqual([antes.curtas, antes.linhas[0].curta, antes.itens[0].quantidade, antes.total], [1, true, 1, 6]);
  assert.equal(mensagemDoPedido(salva, dados, '2026-11-30'), null);
  // one more kit is still under the minimum
  const dois = { ...salva, itens: mudarQuantidade(salva.itens, chaveDoItem(salva.itens[0]), 1) };
  assert.equal(mensagemDoPedido(dois, dados, '2026-11-30'), null);
  const ajustada = { ...salva, itens: ajustarAoMinimo(salva.itens, chaveDoItem(salva.itens[0])) };
  const depois = resumoDoPedido(ajustada, dados, '2026-11-30');
  assert.deepEqual([depois.curtas, depois.itens[0].quantidade, depois.itens[0].pedidoMinimo, depois.total], [0, 6, 6, 36]);
  assert.match(mensagemDoPedido(ajustada, dados, '2026-11-30').replace(/\s/g, ' '), /• Kit Festa \[kit\] — 6x — R\$ 36,00/);
});

test('only kit lines under the minimum are held: bigger kits and other products go through', () => {
  const sete = { ...montarItemDoKit(kit, escolhaDoKit('kit-mini-cupcake')), quantidade: 7 };
  assert.equal(abaixoDoMinimo(sete), false);
  assert.equal(abaixoDoMinimo({ unidade: 'unidade', quantidade: 1 }), false);
  assert.deepEqual(ajustarAoMinimo([sete], chaveDoItem(sete)), [sete]);
});

test('bag panel: the notice, its button and a live region that is always on the page', () => {
  const painel = ler('../script/sacola-painel.mjs');
  assert.match(painel, /`Mínimo de \$\{MINIMO_DE_KITS\} kits por pedido\.`/);
  assert.match(painel, /'item-ajustar', chave, item\.nome, `Ajustar para \$\{MINIMO_DE_KITS\}`/);
  assert.match(painel, /enviar\.disabled = parado/);
  assert.match(ler('../index.html'), /<p class="so-leitor sacola-anuncio" aria-live="polite"><\/p>/);
});

