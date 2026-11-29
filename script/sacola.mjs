/**
 * Bag items and storage, compatible with script/carrinho.js (key, version and item shape), so a bag
 * saved by the old pages stays valid and the old pages read what is added here.
 */
import { distribuiPorSabor, formatarBRL, orcar } from './vitrine-regras.mjs';

export const CHAVE = 'lcd_carrinho_v1';
export const VERSAO = 2;

function unidadeDoItem(produto) {
  if (produto.precoUnidade) return 'unidade';
  // sized products may carry notes like "unidade (Médio)" in precoPor
  if (produto.tamanhos?.length) return produto.precoPor === 'kg' ? 'kg' : 'unidade';
  return produto.precoPor || 'unidade';
}

/** Item as carrinho.js expects it. `preco * quantidade` is always the line total. */
export function montarItem(produto, escolha) {
  const { quantidade, total, aPartirDe, centoAplicado } = orcar(produto, escolha);
  const tamanho = escolha.tamanho === null ? null : produto.tamanhos[escolha.tamanho];

  let precoLabel = tamanho ? tamanho.precoLabel : produto.precoUnidade || produto.precoLabel;
  // with the cento price applied the unit price is the average (the line total stays exact)
  if (centoAplicado) precoLabel = formatarBRL(total / quantidade).replace(' ', ' ');
  if (aPartirDe && !precoLabel.startsWith('a partir de')) precoLabel = `a partir de ${precoLabel}`;

  const item = {
    id: produto.id,
    nome: produto.nome,
    preco: total / quantidade,
    precoLabel,
    unidade: unidadeDoItem(produto),
    variante: tamanho ? tamanho.nome : '',
    pedidoMinimo: produto.pedidoMinimo || 1,
    quantidade,
  };

  if (distribuiPorSabor(produto)) {
    item.distribuicao = Object.fromEntries(
      produto.sabores.filter((s) => escolha.distribuicao[s] > 0).map((s) => [s, escolha.distribuicao[s]]),
    );
  } else if (produto.grupos?.length) {
    item.saboresSelecionados = produto.grupos.map((g, i) => {
      const { opcao, texto } = escolha.grupos[i];
      return `${g.titulo}: ${opcao === 'Outro' ? texto.trim() : opcao}`;
    });
  } else if (escolha.sabores.length) {
    item.saboresSelecionados = produto.sabores
      .filter((s) => escolha.sabores.includes(s))
      .map((s) => (escolha.subOpcoes[s] && produto.saboresOpcoes?.[s] ? `${s} (${escolha.subOpcoes[s]})` : s));
  }
  return item;
}

function ler(salvo) {
  try {
    const dado = salvo ? JSON.parse(salvo) : null;
    // oldest format: a plain array of items
    if (Array.isArray(dado)) return { itens: dado };
    return { itens: Array.isArray(dado?.itens) ? dado.itens : [], dados: dado?.dados };
  } catch {
    return { itens: [] };
  }
}

const chaveDoItem = (i) => `${i.id}::${i.variante || ''}::${i.unidade || 'unidade'}`;

/**
 * New storage text after adding `item` to the saved text (or null). Same rules as carrinho.js:
 * items with flavors are always separate lines; equal items add up. Saved items and order data are kept.
 */
export function adicionarNaSacola(salvo, item, uid) {
  const { itens, dados = { nome: '', data: '', entrega: '' } } = ler(salvo);
  const novo = item.distribuicao || item.saboresSelecionados
    ? { ...item, tamanho: item.variante || '', variante: `__dist_${uid}` }
    : item;
  const posicao = itens.findIndex((i) => i && chaveDoItem(i) === chaveDoItem(novo));
  const lista = posicao === -1
    ? [...itens, novo]
    : itens.map((i, n) => (n === posicao ? { ...i, quantidade: i.quantidade + novo.quantidade } : i));
  return JSON.stringify({ versao: VERSAO, itens: lista, dados });
}

/** Saves the item in this browser. False when storage is blocked or full. */
export function guardarNaSacola(item) {
  try {
    const uid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    localStorage.setItem(CHAVE, adicionarNaSacola(localStorage.getItem(CHAVE), item, uid));
    return true;
  } catch (erro) {
    console.error(erro);
    return false;
  }
}
