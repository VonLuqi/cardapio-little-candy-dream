// Watercolor art: which cards and openings carry a picture, its text alternative, and the shipped files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import {
  COM_ARTE_PROPRIA, ilustracaoDaCategoria, ilustracaoDoProduto, produtosDa,
} from '../script/vitrine-regras.mjs';
import { secao } from '../script/vitrine-secoes.mjs';
import { dados, produto } from './ajuda.mjs';

const raiz = new URL('../', import.meta.url);
const PASTA = 'assets/images/ilustracoes/';

/** Just enough DOM for the builders: elements that keep attributes, children and listeners. */
class No {
  constructor(tag) { Object.assign(this, { tag, atributos: {}, filhos: [], ouvintes: {}, style: {} }); }
  setAttribute(nome, valor) { this.atributos[nome] = String(valor); }
  append(...filhos) { this.filhos.push(...filhos); }
  addEventListener(tipo, funcao) { this.ouvintes[tipo] = funcao; }
  /** This element and every element under it. */
  todos() { return [this, ...this.filhos.filter((f) => f instanceof No).flatMap((f) => f.todos())]; }
  com(tag) { return this.todos().filter((n) => n.tag === tag); }
  classes() { return (this.atributos.class ?? '').split(' '); }
}
globalThis.document = {
  createElement: (tag) => new No(tag),
  getElementById: (id) => ({ content: { cloneNode: () => new No(`modelo-${id}`) } }),
};
const secoes = dados.categorias.map((categoria) => ({ categoria, no: secao(categoria, produtosDa(dados, categoria.id)) }));
const cartoes = secoes.flatMap(({ no }) => no.com('li'));

test('only the 8 products painted on their own have a card picture, named after them', () => {
  assert.equal(COM_ARTE_PROPRIA.length, 8);
  assert.equal(cartoes.length, dados.produtos.length);
  const comArte = cartoes.filter((li) => li.com('img').length);
  assert.deepEqual(comArte.map((li) => li.atributos['data-id']).sort(), [...COM_ARTE_PROPRIA].sort());
  for (const li of comArte) {
    const id = li.atributos['data-id'];
    const [img, ...outras] = li.com('img');
    assert.equal(outras.length, 0, id);
    assert.equal(li.filhos[0], img, `${id}: picture before the text`);
    assert.equal(img.atributos.alt, `Ilustração: ${produto(id).nome}`);
    assert.equal(img.atributos.src, `${PASTA}${id}.webp`);
  }
  // a text card holds its text only: no picture and no empty art box
  for (const li of cartoes.filter((c) => !comArte.includes(c))) {
    assert.deepEqual(li.filhos.map((f) => f.atributos.class), ['texto'], li.atributos['data-id']);
  }
});

test('each category opens with its own watercolor, once, decorative', () => {
  for (const { categoria, no } of secoes) {
    const dosCartoes = no.com('li').flatMap((li) => li.com('img'));
    const aberturas = no.com('img').filter((img) => !dosCartoes.includes(img));
    assert.equal(aberturas.length, 1, categoria.id);
    assert.equal(aberturas[0].atributos.src, `${PASTA}${categoria.id}.webp`);
    assert.equal(aberturas[0].atributos.alt, '', categoria.id);
    assert.equal(no.com('img')[0], aberturas[0], `${categoria.id}: the opening comes first`);
  }
  const kit = secoes.find((s) => s.categoria.id === 'kit-festa').no;
  assert.equal(kit.todos().find((n) => n.classes().includes('kit-resumo')).com('img').length, 0);
});

test('every picture reserves its place, offers both sizes and hides itself if the file fails', () => {
  const imagens = secoes.flatMap(({ no }) => no.com('img'));
  assert.equal(imagens.length, dados.categorias.length + COM_ARTE_PROPRIA.length);
  for (const img of imagens) {
    const { src, srcset, sizes, width, height, loading, decoding } = img.atributos;
    assert.deepEqual([width, height, loading, decoding], ['640', '480', 'lazy', 'async'], src);
    assert.equal(srcset, `${src.replace('.webp', '-320.webp')} 320w, ${src} 640w`);
    assert.match(sizes, /^(\(max-width: [\d.]+px\) (\d+px|calc\(\d+vw - \d+px\)), )+\d+px$/);
    // src last, so the browser sees the other candidate before it starts a download
    assert.ok(Object.keys(img.atributos).indexOf('src') > Object.keys(img.atributos).indexOf('srcset'), src);
    assert.equal(img.style.visibility, undefined);
    img.ouvintes.error();
    assert.equal(img.style.visibility, 'hidden', src);
  }
});

test('every address resolves to a shipped file and no file is left over', () => {
  const usadas = [
    ...dados.categorias.map(ilustracaoDaCategoria),
    ...dados.produtos.map(ilustracaoDoProduto).filter(Boolean),
  ].flatMap(({ srcset }) => srcset.split(', ').map((c) => c.split(' ')[0]));
  assert.equal(usadas.length, 28);
  assert.deepEqual(usadas.sort(), readdirSync(new URL(PASTA, raiz)).map((n) => PASTA + n).sort());
});

test('files are transparent WebP: 640x480 under 40 KB, 320x240 up to 20 KB', () => {
  for (const nome of readdirSync(new URL(PASTA, raiz))) {
    const bytes = readFileSync(new URL(PASTA + nome, raiz));
    const pequena = nome.endsWith('-320.webp');
    assert.ok(bytes.length <= (pequena ? 20 : 40) * 1024, `${nome}: ${bytes.length} bytes`);
    assert.equal(bytes.toString('latin1', 0, 4) + bytes.toString('latin1', 8, 16), 'RIFFWEBPVP8X', nome);
    assert.ok(bytes[20] & 0x10, `${nome}: no alpha`);
    assert.deepEqual([bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1],
      pequena ? [320, 240] : [640, 480], nome);
  }
});
