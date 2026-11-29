// Shared test helpers: menu data, panel items and the real script/carrinho.js of the old pages.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { CHAVE, montarItem } from '../script/sacola.mjs';
import { escolhaInicial } from '../script/vitrine-regras.mjs';

export const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), 'utf8');
export const dados = JSON.parse(ler('../data/produtos.json'));
export const produto = (id) => dados.produtos.find((p) => p.id === id);
export const item = (id, mudancas = {}) => montarItem(produto(id), { ...escolhaInicial(produto(id)), ...mudancas });
export const carrinhoJs = ler('../script/carrinho.js');

/** Runs the old cart over a saved text and returns what it would show, save and send. */
export function carrinhoAntigo(salvo) {
  const guardado = new Map([[CHAVE, salvo]]);
  const contexto = {
    window: {},
    document: { addEventListener() {}, dispatchEvent() {}, getElementById: () => null },
    CustomEvent: class {},
    localStorage: { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, v) },
  };
  const exposto = carrinhoJs.replace('/* ── Init ── */', 'window.teste = { Store, gerarMensagem };');
  assert.notEqual(exposto, carrinhoJs);
  vm.runInNewContext(exposto, contexto);
  const { Store, gerarMensagem } = contexto.window.teste;
  Store.carregar();
  return {
    itens: Store.getItens(),
    total: Store.getTotal(),
    dados: Store.getDados(),
    mensagem: gerarMensagem(''),
    store: Store,
    salvo: () => guardado.get(CHAVE),
  };
}
