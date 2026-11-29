// Search: accent-insensitive, every word, only the categories visible today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { abasDoDia, buscar, normalizar } from '../script/vitrine-regras.mjs';

const dados = JSON.parse(readFileSync(new URL('../data/produtos.json', import.meta.url), 'utf8'));
const ids = (termo, hoje = '2026-11-28') => buscar(dados, abasDoDia(dados.categorias, hoje), termo)
  .flatMap((g) => g.produtos.map((p) => p.id));

test('normalize drops accents, case and extra spaces', () => {
  assert.equal(normalizar('  PaÇoca   de  Limão '), 'pacoca de limao');
  assert.equal(normalizar('Açúcar'), 'acucar');
  assert.equal(normalizar('   '), '');
});

test('finds by name, flavor and category, with or without accents', () => {
  assert.deepEqual(ids('pacoca'), ids('PAÇOCA'));
  assert.deepEqual(ids('pacoca'), ['natal-pave', 'docinhos-tradicionais', 'docinhos-base-ninho']);
  assert.ok(ids('pave').includes('pave-artesanal-zero'));
  assert.deepEqual(ids('zero acucar'),
    ['pave-artesanal-zero', 'surpresa-de-frutas-zero', 'torta-recheada-zero', 'morango-do-amor-zero']);
  assert.ok(ids('cake pop').includes('popcake'));
});

test('every word must match', () => {
  assert.deepEqual(ids('morango amor zero'), ['morango-do-amor-zero']);
  assert.deepEqual(ids('morango xyz'), []);
});

test('blank term gives nothing; Natal only in season', () => {
  assert.deepEqual(ids(''), []);
  assert.deepEqual(ids('   '), []);
  assert.deepEqual(ids('rabanada'), ['natal-rabanada']);
  assert.deepEqual(ids('rabanada', '2026-12-26'), []);
  assert.deepEqual(ids('rabanada', '2026-10-31'), []);
});

test('results keep tab order and group by category', () => {
  const grupos = buscar(dados, abasDoDia(dados.categorias, '2026-11-28'), 'morango');
  assert.deepEqual(grupos.map((g) => g.categoria.id), ['natal', 'classico', 'docinhos', 'bolos', 'zero-acucar']
    .filter((id) => grupos.some((g) => g.categoria.id === id)));
  assert.equal(grupos[0].categoria.id, 'natal');
});
