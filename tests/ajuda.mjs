// Shared test helpers: menu data and panel items.
import { readFileSync } from 'node:fs';
import { montarItem } from '../script/sacola.mjs';
import { escolhaInicial } from '../script/vitrine-regras.mjs';

export const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), 'utf8');
export const dados = JSON.parse(ler('../data/produtos.json'));
export const produto = (id) => dados.produtos.find((p) => p.id === id);
export const item = (id, mudancas = {}) => montarItem(produto(id), { ...escolhaInicial(produto(id)), ...mudancas });
