// vercel.json: nothing but redirects, one for every address of the old site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dados, ler } from './ajuda.mjs';

const config = JSON.parse(ler('../vercel.json'));
const antigos = JSON.parse(ler('./fixtures/produtos-69a9381.json')).map(([id]) => id);

/** Pure reading of the map: first entry whose path (and query, when asked) fits; ":name" takes the capture. */
function destino(endereco) {
  const url = new URL(endereco, 'https://loja.invalid');
  for (const regra of config.redirects) {
    if (new URL(regra.source, url).pathname !== url.pathname) continue;
    const nomes = {};
    const serve = (regra.has ?? []).every(({ type, key, value }) => {
      assert.equal(type, 'query');
      const achado = new RegExp(`^(?:${value})$`).exec(url.searchParams.get(key) ?? '\0');
      Object.assign(nomes, achado?.groups);
      return achado !== null;
    });
    if (serve) return regra.destination.replace(/(?<=\/#p\/):(\w+)/, (_, nome) => nomes[nome]);
  }
  return null;
}

test('the file is only a redirect map, all permanent and inside the site', () => {
  assert.deepEqual(Object.keys(config), ['redirects']);
  for (const regra of config.redirects) {
    assert.equal(regra.permanent, true, regra.source);
    assert.match(regra.destination, /^\/(#[\w/:-]+)?$/, regra.source);
    assert.deepEqual(Object.keys(regra).filter((k) => k !== 'has'), ['source', 'destination', 'permanent']);
  }
});

test('every old menu page goes to its tab', () => {
  const paginas = {
    '/cardapio-classico.html': '/#classicos',
    '/cardapio-docinhos-classicos.html': '/#docinhos',
    '/cardapio-bolos.html': '/#bolos',
    '/cardapio-sem-açucar.html': '/#zero-acucar',
    '/cardapio-kit-festa.html': '/#kit-festa',
    '/cardapio-de-natal.html': '/#natal',
  };
  for (const [pagina, esperado] of Object.entries(paginas)) assert.equal(destino(pagina), esperado, pagina);
  // each category of the data names its old page and its tab
  for (const c of dados.categorias) assert.equal(destino(`/${c.pagina}`), `/#${c.ancora}`, c.id);
});

test('both spellings of the page with "ç" are listed: encoded and raw', () => {
  const fontes = config.redirects.map((r) => r.source);
  assert.ok(fontes.includes('/cardapio-sem-a%C3%A7ucar.html'));
  assert.ok(fontes.includes('/cardapio-sem-açucar.html'));
});

test('old product links open the same product in the panel', () => {
  for (const id of antigos) assert.equal(destino(`/produto.html?id=${id}`), `/#p/${id}`, id);
  assert.equal(destino('/produto.html?id=cake-pop'), '/#p/popcake');
  assert.equal(destino('/produto.html?utm=x&id=bombons'), '/#p/bombons');
});

test('product link without a usable id goes home', () => {
  for (const endereco of ['/produto.html', '/produto.html?id=', '/produto.html?outra=1', '/produto.html?id=%22%3E', '/produto.html?id=A%20B']) {
    assert.equal(destino(endereco), '/', endereco);
  }
});

test('the new page itself is never redirected', () => {
  for (const endereco of ['/', '/index.html', '/data/produtos.json', '/script/vitrine.mjs']) assert.equal(destino(endereco), null, endereco);
});
