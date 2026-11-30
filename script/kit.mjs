/**
 * Pure rules of the custom Kit Festa: the customer marks items (one unit of each per kit) and sets
 * the number of kits. Same saved item shape as the old site's builder.
 */
import { formatarBRL, produtosDa } from './vitrine-regras.mjs';

export const ID_KIT = 'kit-festa';

/** The old page allows one kit; the owner still has to confirm it. */
export const MINIMO_DE_KITS = 1;
// PENDENTE-VANESSA: notes under the kit builder; an empty one is not drawn at all.
export const AVISO_MINIMO = ''; // PENDENTE-VANESSA: quantidade mínima de kits
export const AVISOS_DE_ITEM = {
  // PENDENTE-VANESSA: sabores do suco, ex.: 'kit-suco-caixinha': 'Sabores do suco: …',
};

/** "Sanduíche Natural ou Salgadinho" -> the two options; [] for an item without choice. */
export function opcoesDoItem(produto) {
  const partes = produto.nome.split(' ou ');
  return partes.length > 1 ? partes : [];
}

/** The kit as the panel receives it (it opens by the address #p/kit-festa). */
export const kitDo = (dados) => ({
  id: ID_KIT,
  categoria: ID_KIT,
  nome: 'Monte seu kit',
  regra: dados.categorias.find((c) => c.id === ID_KIT).regra,
  itens: produtosDa(dados, ID_KIT),
});

/** Choice the builder starts with: empty, or with the item whose card was tapped. */
export const escolhaDoKit = (tocado) => ({ marcados: tocado ? [tocado] : [], opcoes: {}, quantidade: MINIMO_DE_KITS });

const marcados = (kit, escolha) => kit.itens.filter((p) => escolha.marcados.includes(p.id));

/** Estimated price of one kit and of the quantity chosen. */
export function orcarKit(kit, escolha) {
  const escolhidos = marcados(kit, escolha);
  const centavos = escolhidos.reduce((soma, p) => soma + Math.round(p.preco * 100), 0);
  return {
    itens: escolhidos.length,
    porKit: centavos / 100,
    quantidade: escolha.quantidade,
    total: (centavos * escolha.quantidade) / 100,
  };
}

/** First required choice still missing, as the text of the disabled button; '' when ready. */
export function pendenciaDoKit(kit, escolha) {
  const escolhidos = marcados(kit, escolha);
  if (!escolhidos.length) return 'Escolha os itens do kit';
  for (const produto of escolhidos) {
    const opcoes = opcoesDoItem(produto);
    if (opcoes.length && !escolha.opcoes[produto.id]) return `Escolha ${opcoes.join(' ou ')}`;
  }
  return '';
}

export function montarItemDoKit(kit, escolha) {
  const { porKit, quantidade } = orcarKit(kit, escolha);
  return {
    id: ID_KIT,
    variante: '',
    nome: 'Kit Festa',
    preco: porKit,
    precoLabel: `${formatarBRL(porKit)} / kit`,
    unidade: 'kit',
    pedidoMinimo: MINIMO_DE_KITS,
    quantidade,
    saboresSelecionados: marcados(kit, escolha).map((p) => escolha.opcoes[p.id] || p.nome),
  };
}

/** Today's price of a saved kit, by item names; null when a name is not on the menu any more. */
export function precoDoKit(nomes, produtos) {
  const itens = produtos.filter((p) => p.categoria === ID_KIT);
  let centavos = 0;
  for (const nome of nomes) {
    const produto = itens.find((p) => p.nome === nome || opcoesDoItem(p).includes(nome));
    if (!produto) return null;
    centavos += Math.round(produto.preco * 100);
  }
  return centavos ? centavos / 100 : null;
}
