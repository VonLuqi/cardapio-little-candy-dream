// Watercolor art: every category and product resolves to a shipped file that stays light.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { COM_ARTE_PROPRIA, ilustracaoDe } from '../script/vitrine-regras.mjs';
import { dados, produto } from './ajuda.mjs';

const raiz = new URL('../', import.meta.url);
const PASTA = 'assets/images/ilustracoes/';
const categoria = (id) => dados.categorias.find((c) => c.id === id);
const usadas = [
  ...dados.categorias.map((c) => ilustracaoDe(c)),
  ...dados.produtos.map((p) => ilustracaoDe(categoria(p.categoria), p)),
];

test('every category and product has a name and an existing file, and no file is left over', () => {
  const arquivos = readdirSync(new URL(PASTA, raiz)).map((n) => PASTA + n).sort();
  assert.equal(arquivos.length, 14);
  for (const { src, nome } of usadas) assert.ok(nome && arquivos.includes(src), `${nome}: ${src}`);
  assert.deepEqual([...new Set(usadas.map((i) => i.src))].sort(), arquivos);
});

test('8 products have their own art; the others, and every kit item, show the category art', () => {
  assert.equal(COM_ARTE_PROPRIA.length, 8);
  for (const id of COM_ARTE_PROPRIA) assert.ok(produto(id), id);
  assert.deepEqual(ilustracaoDe(categoria('classico'), produto('morango-do-amor')),
    { src: `${PASTA}morango-do-amor.webp`, nome: 'Morango do Amor' });
  assert.deepEqual(ilustracaoDe(categoria('docinhos'), produto('bombons')),
    { src: `${PASTA}docinhos.webp`, nome: 'Docinhos Clássicos' });
  for (const p of dados.produtos.filter((item) => item.categoria === 'kit-festa')) {
    assert.equal(ilustracaoDe(categoria('kit-festa'), p).src, `${PASTA}kit-festa.webp`, p.id);
  }
});

test('each file is a 640x480 WebP with transparency, under 40 KB', () => {
  for (const nome of readdirSync(new URL(PASTA, raiz))) {
    const url = new URL(PASTA + nome, raiz);
    const bytes = readFileSync(url);
    assert.ok(statSync(url).size < 40 * 1024, `${nome}: ${bytes.length} bytes`);
    assert.equal(bytes.toString('latin1', 0, 4) + bytes.toString('latin1', 8, 16), 'RIFFWEBPVP8X', nome);
    assert.ok(bytes[20] & 0x10, `${nome}: no alpha`);
    assert.deepEqual([bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1], [640, 480], nome);
  }
});
