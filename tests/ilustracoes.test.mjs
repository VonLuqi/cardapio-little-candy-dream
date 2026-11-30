// Watercolor art: which cards and openings carry a picture, its text alternative, and the shipped files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import {
  COM_ARTE_PROPRIA, ilustracaoDaCategoria, ilustracaoDoPainel, ilustracaoDoProduto, produtosDa,
} from '../script/vitrine-regras.mjs';
import { kitDo } from '../script/kit.mjs';
import { secao } from '../script/vitrine-secoes.mjs';
import { dados, ler, produto } from './ajuda.mjs';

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

test('every product is painted on its own and its card picture is named after it', () => {
  assert.equal(COM_ARTE_PROPRIA.length, 35);
  assert.deepEqual([...COM_ARTE_PROPRIA].sort(), dados.produtos.map((p) => p.id).sort());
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
});

test('a product without its own painting gets a text card: no picture and no empty art box', () => {
  const novo = { ...produto('popcake'), id: 'ainda-sem-arte' };
  const [li] = secao(dados.categorias[0], [novo]).com('li');
  assert.deepEqual(li.filhos.map((f) => f.atributos.class), ['texto']);
  assert.equal(ilustracaoDoProduto(novo), null);
  assert.equal(ilustracaoDoPainel(novo).src, `${PASTA}${novo.categoria}.webp`);
  assert.equal(ilustracaoDoPainel(novo).alt, '');
});

test('kit items are horizontal cards on phones: thumbnail art, and a thumbnail download', () => {
  const kit = secoes.find((s) => s.categoria.id === 'kit-festa').no;
  for (const img of kit.com('li').flatMap((li) => li.com('img'))) assert.match(img.atributos.sizes, /^\(max-width: 699\.98px\) 124px, /);
  assert.match(ler('../css/vitrine.css'), /\.card\.destaque \.arte,\s+\.grade-kit \.arte \{\s+width: min\(124px, 36%\);/);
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

test('every picture reserves its place, offers three sizes and hides itself if the file fails', () => {
  const imagens = secoes.flatMap(({ no }) => no.com('img'));
  assert.equal(imagens.length, dados.categorias.length + COM_ARTE_PROPRIA.length);
  for (const img of imagens) {
    const { src, srcset, sizes, width, height, loading, decoding } = img.atributos;
    assert.deepEqual([width, height, loading, decoding], ['640', '480', 'lazy', 'async'], src);
    const menor = (largura) => src.replace('.webp', `-${largura}.webp`);
    assert.equal(srcset, `${menor(320)} 320w, ${menor(480)} 480w, ${src} 640w`);
    assert.match(sizes, /^(\(max-width: [\d.]+px\) (\d+px|calc\(\d+vw - \d+px\)), )+\d+px$/);
    // src last, so the browser sees the other candidate before it starts a download
    assert.ok(Object.keys(img.atributos).indexOf('src') > Object.keys(img.atributos).indexOf('srcset'), src);
    assert.equal(img.style.visibility, undefined);
    img.ouvintes.error();
    assert.equal(img.style.visibility, 'hidden', src);
  }
});

test('every category and painted product has its 320, 480 and 640 files, and none is left over', () => {
  const donos = [...dados.categorias.map((c) => c.id), ...COM_ARTE_PROPRIA];
  const esperados = donos.flatMap((id) => ['-320', '-480', ''].map((t) => `${PASTA}${id}${t}.webp`)).sort();
  const usadas = [
    ...dados.categorias.map(ilustracaoDaCategoria),
    ...dados.produtos.map(ilustracaoDoProduto).filter(Boolean),
  ].flatMap(({ srcset }) => srcset.split(', ').map((c) => c.split(' ')[0]));
  assert.equal(usadas.length, 123);
  assert.deepEqual(usadas.sort(), esperados);
  assert.deepEqual(readdirSync(new URL(PASTA, raiz)).map((n) => PASTA + n).sort(), esperados);
});

test('files are transparent WebP of their width: 320 up to 20 KB, 480 up to 24 KB, 640 under 40 KB', () => {
  const MEDIDAS = { 320: [240, 20], 480: [360, 24], 640: [480, 40] };
  for (const nome of readdirSync(new URL(PASTA, raiz))) {
    const bytes = readFileSync(new URL(PASTA + nome, raiz));
    const largura = Number(nome.match(/-(320|480)\.webp$/)?.[1] ?? 640);
    const [altura, limite] = MEDIDAS[largura];
    assert.ok(bytes.length <= limite * 1024, `${nome}: ${bytes.length} bytes`);
    assert.equal(bytes.toString('latin1', 0, 4) + bytes.toString('latin1', 8, 16), 'RIFFWEBPVP8X', nome);
    assert.ok(bytes[20] & 0x10, `${nome}: no alpha`);
    assert.deepEqual([bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1], [largura, altura], nome);
  }
});

test('panel art: own watercolor on every product, category watercolor on Kit Festa', () => {
  for (const p of dados.produtos) {
    const arte = ilustracaoDoPainel(p);
    assert.equal(arte.src, `${PASTA}${p.id}.webp`, p.id);
    assert.equal(arte.alt, `Ilustração: ${p.nome}`, p.id);
  }
  const arteKit = ilustracaoDoPainel(kitDo(dados));
  assert.equal(arteKit.src, `${PASTA}kit-festa.webp`);
  assert.equal(arteKit.alt, '');
});

test('no placeholder art helper or empty art boxes remain', () => {
  const dom = ler('../script/vitrine-dom.mjs');
  assert.doesNotMatch(dom, /export const arte\b|Placeholder for the watercolor/);
  assert.doesNotMatch(ler('../index.html'), /<div[^>]+class="(?:[^"]*\s)?arte(?:\s[^"]*)?"/);
  for (const arq of ['vitrine-painel', 'kit-painel', 'sacola-painel']) {
    assert.doesNotMatch(ler(`../script/${arq}.mjs`), /\barte\(/, arq);
  }
});
