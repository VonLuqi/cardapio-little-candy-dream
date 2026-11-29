// The order: Natal window, estimate marks, Tortas add-on notice and the WhatsApp message.
import test from 'node:test';
import assert from 'node:assert/strict';
import { adicionarNaSacola, lerSacola } from '../script/sacola.mjs';
import {
  bloqueioDaTemporada, descricaoDaLinha, enderecoDoWhatsApp, mensagemDoPedido, resumoDoPedido, WHATSAPP_NUMERO,
} from '../script/pedido.mjs';
import { escolhaDoKit, kitDo, montarItemDoKit } from '../script/kit.mjs';
import { carrinhoJs, dados, item, produto } from './ajuda.mjs';

const HOJE = '2026-12-05';
const sacola = (itens, dadosDoPedido = {}) => {
  const salvo = itens.reduce((texto, i, n) => adicionarNaSacola(texto, i, `u${n}`), null);
  const lida = lerSacola(salvo);
  return { ...lida, dados: { ...lida.dados, ...dadosDoPedido } };
};
const mensagem = (s, hoje = HOJE) => mensagemDoPedido(s, dados, hoje)?.replace(/ /g, ' ') ?? null;
const brigadeiro = item('docinhos-tradicionais', { distribuicao: { Brigadeiro: 60 } });
const pave = item('natal-pave', { tamanho: 1, quantidade: 2, sabores: ['Limão'] });
const torta = item('natal-tortas', { tamanho: 1, sabores: ['2 Amores'] });

test('same WhatsApp number as the old pages', () => {
  assert.match(carrinhoJs, new RegExp(`WHATSAPP_NUMERO = '${WHATSAPP_NUMERO}'`));
  assert.equal(enderecoDoWhatsApp('Olá & até!'), `https://wa.me/5534984043941?text=Ol%C3%A1%20%26%20at%C3%A9!`);
});

test('Natal is ordered only from 01/12 to 25/12', () => {
  const bloqueio = (id, hoje) => bloqueioDaTemporada(dados.categorias, produto(id), hoje);
  for (const [hoje, aberto] of Object.entries({
    '2026-10-31': false, '2026-11-01': false, '2026-11-30': false, '2026-12-01': true, '2026-12-25': true,
    '2026-12-26': false, '2027-12-05': false,
  })) {
    assert.equal(bloqueio('natal-pave', hoje) === '', aberto, hoje);
  }
  assert.equal(bloqueio('natal-pave', '2026-11-30'), 'Pedidos de Natal: de 01/12 a 25/12.');
  assert.equal(bloqueio('morango-do-amor', '2026-11-30'), '');
  assert.equal(bloqueioDaTemporada(dados.categorias, kitDo(dados), '2026-11-30'), '');
});

test('Natal lines outside the window: marked, left out of the total, nothing is sent', () => {
  const s = sacola([brigadeiro, torta]);
  const dentro = resumoDoPedido(s, dados, '2026-12-25');
  assert.deepEqual([dentro.total, dentro.bloqueadas, dentro.adicionais.length], [214, 0, 1]);
  const fora = resumoDoPedido(s, dados, '2026-12-26');
  assert.deepEqual([fora.total, fora.bloqueadas, fora.adicionais.length], [114, 1, 0]);
  assert.deepEqual(fora.linhas.map((l) => Boolean(l.bloqueio)), [false, true]);
  assert.equal(mensagem(s, '2026-12-26'), null);
});

test('empty bag has no message', () => {
  assert.equal(mensagem(sacola([])), null);
});

test('full message: lines, combined cento, estimate marks, Tortas notice, data and notes', () => {
  const s = sacola([brigadeiro, brigadeiro, pave, torta], {
    nome: ' Ana ', data: '2026-12-20', entrega: 'Retirada', obs: ' sem amendoim ',
  });
  assert.equal(mensagem(s), [
    'Olá! Gostaria de fazer o seguinte pedido na *Little Candy Dream*',
    '',
    '• Docinhos Tradicionais — 60x — R$ 109,00',
    '  _Brigadeiro: 60_',
    '• Docinhos Tradicionais — 60x — R$ 109,00',
    '  _Brigadeiro: 60_',
    '• Pavê de Natal (Com Bolacha Champagne) [kg] — 2x — a partir de R$ 220,00',
    '  _Limão_',
    '• Tortas Amanteigadas (M) — 1x — R$ 100,00',
    '  _2 Amores_',
    '',
    '*Total: a partir de R$ 538,00*',
    '',
    '_Preço de cento aplicado: 120 unidades de Docinhos Tradicionais._',
    '_Valores com "a partir de" são estimativas, a confirmar na conversa._',
    `_Tortas Amanteigadas: ${produto('natal-tortas').obs.replace(/ /g, ' ')} Adicional não incluído no total._`,
    '',
    'Nome: Ana',
    'Para: 20/12/2026',
    'Retirada',
    '',
    '_Observações: sem amendoim_',
    '',
    'Aguardo confirmação!',
  ].join('\n'));
});

test('exact order: no estimate, no notice, empty fields leave no trace; past date is not sent', () => {
  const texto = mensagem(sacola([item('morango-do-amor')], { data: '2026-12-04' }));
  assert.equal(texto, [
    'Olá! Gostaria de fazer o seguinte pedido na *Little Candy Dream*', '',
    '• Morango do Amor — 5x — R$ 50,00', '',
    '*Total: R$ 50,00*', '',
    'Aguardo confirmação!',
  ].join('\n'));
  assert.match(mensagem(sacola([item('morango-do-amor')], { data: HOJE })), /\nPara: 05\/12\/2026\n/);
});

test('kit line lists its items, as the old message did', () => {
  const kit = kitDo(dados);
  const kitItem = montarItemDoKit(kit, { ...escolhaDoKit(), marcados: ['kit-mini-cupcake', 'kit-suco-caixinha'], quantidade: 10 });
  assert.match(mensagem(sacola([kitItem])), /• Kit Festa \[kit\] — 10x — R\$ 100,00\n  _Itens: Mini Cupcake, Suco de Caixinha_/);
});

test('bag line text (screen M3)', () => {
  const texto = (i) => descricaoDaLinha(i, produto(i.id));
  assert.deepEqual(texto(item('docinhos-tradicionais', { distribuicao: { Brigadeiro: 40, Beijinho: 20 } })),
    ['60 unidades', 'Brigadeiro 40 · Beijinho 20']);
  assert.deepEqual(texto(item('morango-do-amor')), ['5 un (pedido mínimo)']);
  assert.deepEqual(texto(item('surpresa-de-uva')), ['1 unidade']);
  assert.deepEqual(texto(sacola([pave]).itens[0]), ['Com Bolacha Champagne · 2 kg', 'Limão']);
  assert.deepEqual(texto(sacola([item('kit-salada-frutas', { quantidade: 2 })]).itens[0]), ['2 porções']);
});
