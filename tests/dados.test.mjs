// data/produtos.json: schema, nothing lost from the old menu, Natal as in the old Natal page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { valorDoRotulo } from '../script/vitrine-regras.mjs';

const ler = (caminho) => JSON.parse(readFileSync(new URL(caminho, import.meta.url), 'utf8'));
const dados = ler('../data/produtos.json');
const antigos = ler('./fixtures/produtos-69a9381.json');
const { categorias, produtos } = dados;
const natal = produtos.filter((p) => p.categoria === 'natal');
const porId = new Map(produtos.map((p) => [p.id, p]));

const TIPOS = {
  id: 'string', categoria: 'string', subcategoria: 'string', ordem: 'number', nome: 'string', descricaoCurta: 'string',
  descricao: 'string', precoLabel: 'string', preco: 'number', precoPor: 'string', precoMinimo: 'boolean',
  disponivel: 'boolean',
};

test('29 old products + 6 Natal families, unique ids', () => {
  assert.equal(antigos.length, 29);
  assert.equal(natal.length, 6);
  assert.equal(produtos.length, 35);
  assert.equal(porId.size, 35);
});

test('every product follows the schema', () => {
  const idsDeCategoria = new Set(categorias.map((c) => c.id));
  for (const p of produtos) {
    for (const [campo, tipo] of Object.entries(TIPOS)) assert.equal(typeof p[campo], tipo, `${p.id}.${campo}`);
    assert.ok(idsDeCategoria.has(p.categoria), `${p.id}: categoria ${p.categoria}`);
    assert.ok(p.preco > 0, `${p.id}: preco`);
    // per-cento products keep the cento value in preco; every label must match its number
    assert.equal(valorDoRotulo(p.precoLabel), p.preco, `${p.id}: precoLabel x preco`);
    for (const t of p.tamanhos ?? []) {
      assert.ok(t.nome && valorDoRotulo(t.precoLabel) > 0, `${p.id}: tamanho`);
    }
    if (p.tamanhos) assert.equal(Math.min(...p.tamanhos.map((t) => valorDoRotulo(t.precoLabel))), p.preco, `${p.id}: menor tamanho`);
  }
});

test('every old product is still there with the same names and prices', () => {
  for (const [id, categoria, nome, precoLabel, preco, precoPor, precoUnidade, tamanhos, sabores] of antigos) {
    const p = porId.get(id);
    assert.ok(p, `missing ${id}`);
    assert.deepEqual(
      [p.categoria, p.nome, p.precoLabel, p.preco, p.precoPor, p.precoUnidade ?? null,
        (p.tamanhos ?? []).map((t) => [t.nome, t.precoLabel]), p.sabores ?? []],
      [categoria, nome, precoLabel, preco, precoPor, precoUnidade, tamanhos, sabores],
      id,
    );
  }
});

test('categories carry the vitrine fields', () => {
  assert.deepEqual(categorias.map((c) => c.id), ['classico', 'docinhos', 'bolos', 'zero-acucar', 'kit-festa', 'natal']);
  for (const c of categorias) {
    for (const campo of ['descricao', 'ancora', 'aba', 'titulo']) assert.ok(c[campo], `${c.id}.${campo}`);
    // fields of the old pages that nothing reads any more
    for (const campo of ['nome', 'cor', 'corSecundaria', 'icone', 'pagina']) assert.ok(!(campo in c), `${c.id}.${campo}`);
  }
  assert.equal(new Set(categorias.map((c) => c.ancora)).size, categorias.length);
  const comTemporada = categorias.filter((c) => c.temporada);
  assert.deepEqual(comTemporada.map((c) => c.id), ['natal']);
  assert.deepEqual(comTemporada[0].temporada, { visivelDe: '2026-11-01', abreDe: '2026-12-01', ate: '2026-12-25' });
  assert.equal(porId.get(categorias[0].cardDestaque).categoria, 'classico');
  const kit = categorias.find((c) => c.id === 'kit-festa');
  assert.ok(kit.texto && kit.regra);
});

test('Natal: one card per family with the page prices', () => {
  const resumo = natal.map((p) => [
    p.nome, p.precoPor,
    p.tamanhos ? p.tamanhos.map((t) => `${t.nome} ${t.precoLabel}`) : p.precoLabel,
  ]);
  assert.deepEqual(resumo, [
    ['Pavê de Natal', 'kg', ['Com Bolacha Maisena R$ 85,00', 'Com Bolacha Champagne R$ 110,00']],
    ['Tortas Amanteigadas', 'unidade', ['P R$ 85,00', 'M R$ 100,00', 'G R$ 130,00']],
    ['Bolo de Porcelana', 'unidade', 'R$ 40,00'],
    ['Rabanada', 'unidade', 'R$ 3,50'],
    ['Biscoitos Decorados', 'kg', 'R$ 80,00'],
    ['Gingerbread', 'kg', ['Gingerbread Simples R$ 90,00', 'Gingerbread Decorado R$ 100,00']],
  ]);
});

test('Natal flavors and add-on notice match the old Natal page', () => {
  const pagina = readFileSync(new URL('../data/produtos.json', import.meta.url), 'utf8');
  assert.ok(!pagina.includes('Manjar'), 'Manjar de Coco is pending with the owner');
  assert.deepEqual(porId.get('natal-pave').sabores, [
    'Chocolate', 'Morango', 'Limão', 'Café (Tiramisu Brasileiro)', 'Bombom de Travessa', 'Paçoca',
    'Doce de Leite', 'Banoffe', 'Pêssego', 'Abacaxi', 'Especiais',
  ]);
  assert.deepEqual(porId.get('natal-tortas').sabores,
    ['Torta Alemã', 'Torta Holandesa', 'Torta de Limão', '2 Amores', 'Torta de Pêssego']);
  assert.match(porId.get('natal-tortas').obs, /acréscimo no valor mínimo de R\$ 15,00/);
  assert.deepEqual(Object.keys(porId.get('natal-pave').saboresDescricoes), porId.get('natal-pave').sabores);
});
