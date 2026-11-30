/**
 * Bag items and storage. Key, version and item shape are the ones of the old site's cart, so a bag
 * saved there stays valid.
 * A bag is `{ itens, dados }`; only guardarNaSacola touches the browser.
 */
import { distribuiPorSabor, formatarBRL, orcar, valorDoRotulo } from './vitrine-regras.mjs';
import { MINIMO_DE_KITS, precoDoKit } from './kit.mjs';

export const CHAVE = 'lcd_carrinho_v1';
export const VERSAO = 2;

function unidadeDoItem(produto) {
  if (produto.precoUnidade) return 'unidade';
  // sized products may carry notes like "unidade (Médio)" in precoPor
  if (produto.tamanhos?.length) return produto.precoPor === 'kg' ? 'kg' : 'unidade';
  return produto.precoPor || 'unidade';
}

/** Price label of a line; estimates start with "a partir de". */
function rotuloDoPreco(produto, tamanho, { quantidade, total, aPartirDe, centoAplicado }) {
  // with the cento price applied the unit price is the average (the line total stays exact)
  if (centoAplicado) return formatarBRL(total / quantidade);
  const rotulo = tamanho ? tamanho.precoLabel : produto.precoUnidade || produto.precoLabel;
  return aPartirDe && !rotulo.startsWith('a partir de') ? `a partir de ${rotulo}` : rotulo;
}

/** Bag item in the saved shape. `preco * quantidade` is always the line total. */
export function montarItem(produto, escolha) {
  const orcamento = orcar(produto, escolha);
  const { quantidade, total } = orcamento;
  const tamanho = escolha.tamanho === null ? null : produto.tamanhos[escolha.tamanho];

  const item = {
    id: produto.id,
    nome: produto.nome,
    preco: total / quantidade,
    precoLabel: rotuloDoPreco(produto, tamanho, orcamento),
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

// ---------- reading ----------

/** null when the saved item cannot be used; fills what old saved items may lack. */
function migrarItem(i) {
  if (!i || typeof i.id !== 'string' || !i.id) return null;
  if (typeof i.nome !== 'string' || !i.nome) return null;
  if (!Number.isInteger(i.quantidade) || i.quantidade < 1) return null;
  if (i.saboresSelecionados && !Array.isArray(i.saboresSelecionados)) return null;
  if (i.distribuicao && typeof i.distribuicao !== 'object') return null;
  const preco = Number.isFinite(i.preco) && i.preco > 0 ? i.preco : valorDoRotulo(String(i.precoLabel ?? ''));
  if (!(preco > 0)) return null;
  return {
    ...i,
    preco,
    precoLabel: String(i.precoLabel || formatarBRL(preco)),
    unidade: typeof i.unidade === 'string' && i.unidade ? i.unidade : 'unidade',
    variante: typeof i.variante === 'string' ? i.variante : '',
    tamanho: typeof i.tamanho === 'string' ? i.tamanho : '',
  };
}

/** Optional order data. */
function migrarDados(dados) {
  const texto = (v) => (typeof v === 'string' ? v : '');
  return {
    nome: texto(dados?.nome),
    data: /^\d{4}-\d{2}-\d{2}$/.test(dados?.data) ? dados.data : '',
    entrega: dados?.entrega === 'Retirada' || dados?.entrega === 'Entrega' ? dados.entrega : '',
    obs: texto(dados?.obs),
  };
}

/** Bag from the saved text (or null). Broken text gives an empty bag. */
export function lerSacola(salvo) {
  let dado = null;
  try {
    dado = salvo ? JSON.parse(salvo) : null;
  } catch {
    // unreadable: start empty
  }
  // oldest format: a plain array of items
  const lista = Array.isArray(dado) ? dado : dado?.itens;
  return {
    itens: Array.isArray(lista) ? lista.map(migrarItem).filter(Boolean) : [],
    dados: migrarDados(dado?.dados),
  };
}

export const textoDaSacola = ({ itens, dados }) => JSON.stringify({ versao: VERSAO, itens, dados });

// ---------- changes ----------

export const chaveDoItem = (i) => `${i.id}::${i.variante || ''}::${i.unidade || 'unidade'}`;

/** Size name of a line (flavored lines keep an internal key in `variante`). */
export const tamanhoDoItem = (i) => (i.variante?.startsWith('__dist_') ? i.tamanho || '' : i.variante || '');

/**
 * New storage text after adding `item` to the saved text (or null):
 * items with flavors are always separate lines; equal items add up. Saved items and order data are kept.
 */
export function adicionarNaSacola(salvo, item, uid) {
  const { itens, dados } = lerSacola(salvo);
  const novo = item.distribuicao || item.saboresSelecionados
    ? { ...item, tamanho: item.variante || '', variante: `__dist_${uid}` }
    : item;
  const posicao = itens.findIndex((i) => chaveDoItem(i) === chaveDoItem(novo));
  const lista = posicao === -1
    ? [...itens, novo]
    : itens.map((i, n) => (n === posicao ? { ...i, quantidade: i.quantidade + novo.quantidade } : i));
  return textoDaSacola({ itens: lista, dados });
}

export const remover = (itens, chave) => itens.filter((i) => chaveDoItem(i) !== chave);

/** Smallest quantity a line may have. A kit follows today's rule, whatever an old saved line says. */
export const minimoDoItem = (item, produto) => (item.unidade === 'kit'
  ? MINIMO_DE_KITS : produto?.pedidoMinimo || item.pedidoMinimo || 1);

/** A kit line saved by the old site may hold fewer kits than the minimum: it cannot be sent like that. */
export const abaixoDoMinimo = (item) => item.unidade === 'kit' && item.quantidade < MINIMO_DE_KITS;

/** The customer's choice to fix such a line: nothing is raised on its own, since the total changes. */
export function ajustarAoMinimo(itens, chave) {
  return itens.map((i) => (chaveDoItem(i) === chave && abaixoDoMinimo(i)
    ? { ...i, pedidoMinimo: MINIMO_DE_KITS, quantidade: MINIMO_DE_KITS } : i));
}

/** `de` plus `passos`, stopping at `minimo` (a value already below it does not move down). */
const somarAte = (de, passos, minimo) => Math.max(de + passos, Math.min(de, minimo));

/** One more or one less (sentido = 1 or -1) of a line, never below the minimum order. */
export function mudarQuantidade(itens, chave, sentido, produto) {
  return itens.map((i) => (chaveDoItem(i) === chave
    ? { ...i, quantidade: somarAte(i.quantidade, sentido, minimoDoItem(i, produto)) }
    : i));
}

/** One step more or less of one flavor of a line; a flavor never goes below one step. */
export function mudarSabor(itens, chave, sabor, sentido, passo) {
  return itens.map((i) => {
    if (chaveDoItem(i) !== chave || !i.distribuicao?.[sabor]) return i;
    const antes = i.distribuicao[sabor];
    const depois = somarAte(antes, sentido * passo, passo);
    return { ...i, distribuicao: { ...i.distribuicao, [sabor]: depois }, quantidade: i.quantidade + depois - antes };
  });
}

// ---------- prices ----------

/** Splits `total` cents among lines in proportion to their units; the shares add up exactly. */
function ratear(total, unidades) {
  const soma = unidades.reduce((a, b) => a + b, 0);
  const exatas = unidades.map((u) => (total * u) / soma);
  const partes = exatas.map(Math.floor);
  const sobra = total - partes.reduce((a, b) => a + b, 0);
  const resto = (i) => exatas[i] - partes[i];
  const ordem = partes.map((_, i) => i).sort((a, b) => resto(b) - resto(a) || a - b);
  for (const i of ordem.slice(0, sobra)) partes[i] += 1;
  return partes;
}

/** Quote for `quantidade` units of a product, whatever way its panel collects the quantity. */
const orcarUnidades = (produto, tamanho, quantidade) => orcar(produto, { tamanho, quantidade, distribuicao: { total: quantidade } });

/**
 * Prices of every line recomputed from today's menu (a saved price is never reused after a change):
 * the same sweet sold by the "cento" adds up across lines, and that total is shared among them.
 * Lines the menu no longer explains (removed product or size) keep what was saved.
 * Returns { itens, centos: [{ nome, quantidade, total, semCento }] }.
 */
export function reprecificar(itens, produtos) {
  const porId = new Map(produtos.map((p) => [p.id, p]));
  const centos = [];
  // the old site could save sweets counted in hundreds
  const lista = itens.map((i) => (porId.get(i.id)?.precoUnidade && i.unidade === 'cento'
    ? { ...i, quantidade: i.quantidade * 100, unidade: 'unidade', pedidoMinimo: porId.get(i.id).pedidoMinimo || 1 }
    : i));

  const docinhos = new Map(); // product id -> positions of its lines
  lista.forEach((item, n) => {
    if (porId.get(item.id)?.precoUnidade) docinhos.set(item.id, [...(docinhos.get(item.id) ?? []), n]);
  });
  for (const [id, posicoes] of docinhos) {
    const produto = porId.get(id);
    const unidades = posicoes.map((n) => lista[n].quantidade);
    const orcamento = orcarUnidades(produto, null, unidades.reduce((a, b) => a + b, 0));
    const partes = ratear(Math.round(orcamento.total * 100), unidades);
    const precoLabel = rotuloDoPreco(produto, null, orcamento);
    posicoes.forEach((n, k) => { lista[n] = { ...lista[n], preco: partes[k] / 100 / unidades[k], precoLabel }; });
    if (orcamento.centoAplicado) {
      const { quantidade, total, semCento } = orcamento;
      centos.push({ nome: produto.nome, quantidade, total, semCento });
    }
  }

  const novos = lista.map((item) => {
    if (item.unidade === 'kit') {
      const preco = precoDoKit(item.saboresSelecionados ?? [], produtos);
      return preco === null ? item : { ...item, preco, precoLabel: `${formatarBRL(preco)} / kit` };
    }
    const produto = porId.get(item.id);
    if (!produto || produto.precoUnidade) return item;
    let tamanho = null;
    if (produto.tamanhos?.length) {
      tamanho = produto.tamanhos.findIndex((t) => t.nome === tamanhoDoItem(item));
      if (tamanho === -1) return item;
    }
    const orcamento = orcarUnidades(produto, tamanho, item.quantidade);
    return {
      ...item,
      preco: orcamento.total / item.quantidade,
      precoLabel: rotuloDoPreco(produto, produto.tamanhos?.[tamanho], orcamento),
    };
  });
  return { itens: novos, centos };
}

// ---------- browser storage ----------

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
