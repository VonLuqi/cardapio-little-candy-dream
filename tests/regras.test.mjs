// Season window, tab order and card texts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  abaInicial, abasDoDia, buscaDeTeste, buscaSemId, formatarBRL, gruposPorSubcategoria, hojeISO, notaDoCartao,
  painelDoEndereco, precoDoCartao, produtosDa, situacaoTemporada, valorDoRotulo,
} from '../script/vitrine-regras.mjs';

const dados = JSON.parse(readFileSync(new URL('../data/produtos.json', import.meta.url), 'utf8'));
const { temporada } = dados.categorias.find((c) => c.id === 'natal');
const abas = (hoje) => abasDoDia(dados.categorias, hoje);
const REGULARES = ['Clássicos', 'Docinhos', 'Bolos', 'Zero', 'Kit Festa'];

test('season window: hidden, visible, auto-open, hidden again', () => {
  const casos = {
    '2026-10-31': [false, false],
    '2026-11-01': [true, false],
    '2026-11-30': [true, false],
    '2026-12-01': [true, true],
    '2026-12-05': [true, true],
    '2026-12-25': [true, true],
    '2026-12-26': [false, false],
    '2027-01-01': [false, false],
    '2027-12-05': [false, false], // next year stays hidden until the owner updates dates and prices
  };
  for (const [hoje, [visivel, abre]] of Object.entries(casos)) {
    assert.deepEqual(situacaoTemporada(temporada, hoje), { visivel, abre }, hoje);
  }
});

test('tab order: Natal first only in season, Kit Festa last', () => {
  assert.deepEqual(abas('2026-10-31').map((c) => c.aba), REGULARES);
  assert.deepEqual(abas('2026-11-01').map((c) => c.aba), ['Natal 2026', ...REGULARES]);
  assert.deepEqual(abas('2026-12-05').map((c) => c.aba), ['Natal 2026', ...REGULARES]);
  assert.deepEqual(abas('2026-12-26').map((c) => c.aba), REGULARES);
});

test('?hoje= works only on this machine and on Vercel previews', () => {
  const busca = '?hoje=2026-12-05';
  for (const host of ['localhost', '127.0.0.1', 'cardapio-little-candy-git-f2-base-x.vercel.app', 'cardapio-little-candy-abc123.vercel.app']) {
    assert.equal(buscaDeTeste(host, busca), busca, host);
  }
  for (const host of [
    'cardapio-little-candy.vercel.app', 'littlecandy.com.br', 'vercel.app', 'x.vercel.app.example', 'localhost.example',
    '192.168.0.10', '', 'cardapio-little-candy.vercel.app.',
  ]) {
    assert.equal(buscaDeTeste(host, busca), '', host);
  }
  const agora = new Date('2026-11-29T15:00:00Z');
  assert.equal(hojeISO(agora, buscaDeTeste('cardapio-little-candy.vercel.app', busca)), '2026-11-29');
});

test('the "?id=" left by the old product pages is dropped, other parameters stay', () => {
  const casos = {
    '?id=x': '',
    '?id=x&hoje=2026-12-05': '?hoje=2026-12-05',
    '?utm_source=a%20b&id=x&utm_medium=c+d': '?utm_source=a%20b&utm_medium=c+d',
    '?hoje=2026-12-05': '?hoje=2026-12-05',
    '?idade=1': '?idade=1',
    '': '',
  };
  for (const [busca, limpa] of Object.entries(casos)) assert.equal(buscaSemId(busca), limpa, busca);
});

test('panel addresses: products, the old Popcake link, old kit item links, anything else', () => {
  const pedido = (hash) => painelDoEndereco(hash, dados.produtos);
  assert.deepEqual(pedido('#p/bombons'), { id: 'bombons' });
  assert.deepEqual(pedido('#p/cake-pop'), { id: 'popcake' });
  assert.deepEqual(pedido('#p/kit-festa'), { id: 'kit-festa' });
  assert.deepEqual(pedido('#p/kit-suco-caixinha'), { id: 'kit-festa', tocado: 'kit-suco-caixinha' });
  assert.deepEqual(pedido('#p/nada'), { id: 'nada' });
  for (const hash of ['', '#', '#bolos', '#sacola', '#sobre']) assert.equal(pedido(hash), null, hash);
});

test('opening tab', () => {
  const inicial = (hoje, hash = '') => abaInicial(abas(hoje), hash, hoje).ancora;
  assert.equal(inicial('2026-10-31'), 'classicos');
  assert.equal(inicial('2026-11-01'), 'classicos', 'visible but not open');
  assert.equal(inicial('2026-12-05'), 'natal', 'open first');
  assert.equal(inicial('2026-12-26'), 'classicos');
  assert.equal(inicial('2026-12-05', '#bolos'), 'bolos', 'anchor wins over the season');
  assert.equal(inicial('2026-11-15', '#natal'), 'natal');
  assert.equal(inicial('2026-12-26', '#natal'), 'classicos', 'hidden season anchor falls back');
  assert.equal(inicial('2026-12-05', '#nada'), 'natal');
});

test('hojeISO: shop time zone, QA override only with a real date', () => {
  // 02:00 UTC on 1/11 is still 31/10 in São Paulo
  const agora = new Date('2026-11-01T02:00:00Z');
  assert.equal(hojeISO(agora), '2026-10-31');
  assert.equal(hojeISO(agora, '?hoje=2026-12-05'), '2026-12-05');
  for (const ruim of ['?hoje=2026-02-30', '?hoje=05-12-2026', '?hoje=2026-13-01', '?hoje=', '?outro=2026-12-05']) {
    assert.equal(hojeISO(agora, ruim), '2026-10-31', ruim);
  }
});

test('BRL parse and format', () => {
  assert.equal(valorDoRotulo('a partir de R$ 1.234,50'), 1234.5);
  assert.equal(valorDoRotulo('R$ 3,50'), 3.5);
  assert.ok(Number.isNaN(valorDoRotulo('sob consulta')));
  assert.equal(formatarBRL(23).replace(/\s/g, ' '), 'R$ 23,00');
});

test('card texts match the approved screens', () => {
  const cartao = (id) => {
    const p = dados.produtos.find((x) => x.id === id);
    return [precoDoCartao(p), notaDoCartao(p)];
  };
  assert.deepEqual(cartao('morango-do-amor'), ['R$ 10,00', 'mínimo 5 unidades']);
  assert.deepEqual(cartao('popcake'), ['a partir de R$ 4,00', 'tamanhos P e M']);
  assert.deepEqual(cartao('cone-trufado'), ['R$ 12,00', '4 recheios']);
  assert.deepEqual(cartao('docinhos-tradicionais'), ['R$ 1,90', 'cento R$ 180,00 · 7 sabores']);
  assert.deepEqual(cartao('brigadeiro-gourmet'), ['R$ 2,60', 'cento R$ 250,00 · 9 sabores']);
  assert.deepEqual(cartao('natal-pave'), ['a partir de R$ 85,00', 'por kg · escolha o sabor']);
  assert.deepEqual(cartao('natal-tortas'), ['a partir de R$ 85,00', 'tamanhos P, M e G']);
  assert.deepEqual(cartao('natal-bolo-porcelana'), ['R$ 40,00', 'tamanho grande']);
  assert.deepEqual(cartao('natal-rabanada'), ['R$ 3,50', 'unidade']);
  assert.deepEqual(cartao('natal-biscoitos'), ['R$ 80,00', 'por kg']);
  assert.deepEqual(cartao('natal-gingerbread'), ['a partir de R$ 90,00', 'por kg · simples ou decorado']);
  assert.equal(cartao('kit-salada-frutas')[0], 'R$ 7,00 por porção');
  assert.deepEqual(cartao('bolo-aniversario'), ['a partir de R$ 85,00', 'tamanhos PP, P, M, G e GG']);
  assert.deepEqual(cartao('cupcakes'), ['a partir de R$ 5,00', '2 tamanhos']);
  assert.deepEqual(cartao('pave-artesanal-zero'), ['R$ 110,00', 'por kg · 6 sabores']);
});

test('products by category and Natal groups keep menu order', () => {
  assert.deepEqual(produtosDa(dados, 'classico').map((p) => p.id), ['morango-do-amor', 'popcake', 'cone-trufado']);
  assert.deepEqual(
    gruposPorSubcategoria(produtosDa(dados, 'natal')).map(([nome, itens]) => [nome, itens.length]),
    [['Pavês e tortas', 2], ['Especiais de Natal', 4]],
  );
  const escondido = { produtos: [{ id: 'x', categoria: 'c', ordem: 1, disponivel: false }] };
  assert.deepEqual(produtosDa(escondido, 'c'), []);
});

test('kit with the 4 items costs R$ 23,00', () => {
  assert.equal(produtosDa(dados, 'kit-festa').reduce((soma, p) => soma + p.preco, 0), 23);
});
