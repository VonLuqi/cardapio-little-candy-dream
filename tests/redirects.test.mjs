// vercel.json: nothing but redirects, one for every address of the old site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { painelDoEndereco } from '../script/vitrine-regras.mjs';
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
  // one old page per category of the data, each pointing at its tab
  assert.deepEqual(Object.values(paginas).sort(), dados.categorias.map((c) => `/#${c.ancora}`).sort());
});

test('every spelling of the page with "ç" is listed: encoded (both cases) and raw', () => {
  const fontes = config.redirects.map((r) => r.source);
  for (const nome of ['a%C3%A7ucar', 'a%c3%a7ucar', 'açucar']) assert.ok(fontes.includes(`/cardapio-sem-${nome}.html`), nome);
});

test('old kit item links reach the kit builder with that item marked', () => {
  const kit = dados.produtos.filter((p) => p.categoria === 'kit-festa');
  assert.equal(kit.length, 4);
  for (const { id } of kit) {
    const para = destino(`/produto.html?id=${id}`);
    assert.equal(para, `/#p/${id}`);
    assert.deepEqual(painelDoEndereco(para.slice(1), dados.produtos), { id: 'kit-festa', tocado: id });
  }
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
