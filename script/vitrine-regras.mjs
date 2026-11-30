/**
 * Pure rules of the single-page menu (no DOM), shared by the browser and `node --test`.
 */

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** True only for a real calendar date written as YYYY-MM-DD. */
function dataValida(texto) {
  if (!DATA_ISO.test(texto)) return false;
  const data = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().startsWith(texto);
}

/** Today in the shop's time zone as YYYY-MM-DD. `?hoje=YYYY-MM-DD` overrides it (QA only). */
export function hojeISO(agora, busca = '') {
  const forcada = new URLSearchParams(busca).get('hoje');
  if (forcada && dataValida(forcada)) return forcada;
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(agora);
}

/** The live site. Its visitors never choose the date. */
const SITE_NO_AR = 'cardapio-little-candy.vercel.app';

/**
 * The part of the address allowed to set `?hoje=`: it is a testing aid, honoured only on this machine
 * and on Vercel preview hosts.
 */
export function buscaDeTeste(host, busca) {
  const deTeste = host === 'localhost' || host === '127.0.0.1' || (host.endsWith('.vercel.app') && host !== SITE_NO_AR);
  return deTeste ? busca : '';
}

/**
 * The query without "id", the other parameters exactly as written. The redirect of the old product
 * pages passes "?id=" along, and the hash already names the panel.
 */
export function buscaSemId(busca) {
  const resto = busca.slice(1).split('&').filter((par) => par && !new URLSearchParams(par).has('id'));
  return resto.length ? `?${resto.join('&')}` : '';
}

/**
 * What an address "#p/<id>" asks to open: { id, tocado }, or null for other anchors. "cake-pop" is the
 * old link of the Popcake; the old pages of the kit items open the builder with that item marked.
 */
export function painelDoEndereco(hash, produtos) {
  if (!hash.startsWith('#p/')) return null;
  const pedido = hash.slice(3);
  const id = pedido === 'cake-pop' ? 'popcake' : pedido;
  return produtos.some((p) => p.id === id && p.categoria === 'kit-festa') ? { id: 'kit-festa', tocado: id } : { id };
}

/** `temporada` = { visivelDe, abreDe, ate }, all inclusive ISO dates. */
export function situacaoTemporada(temporada, hoje) {
  const visivel = hoje >= temporada.visivelDe && hoje <= temporada.ate;
  return { visivel, abre: visivel && hoje >= temporada.abreDe };
}

/** Tabs for the day: seasonal categories in season come first, then the others in data order. */
export function abasDoDia(categorias, hoje) {
  const sazonais = categorias.filter((c) => c.temporada && situacaoTemporada(c.temporada, hoje).visivel);
  return [...sazonais, ...categorias.filter((c) => !c.temporada)];
}

/** Tab to show on load: a valid #anchor wins, then an auto-open season, then the first regular tab. */
export function abaInicial(abas, hash, hoje) {
  const ancora = hash.replace(/^#/, '');
  return (
    abas.find((c) => c.ancora === ancora) ??
    abas.find((c) => c.temporada && situacaoTemporada(c.temporada, hoje).abre) ??
    abas.find((c) => !c.temporada)
  );
}

/** "R$ 1.234,50" or "a partir de R$ 85,00" -> number. */
export function valorDoRotulo(rotulo) {
  const achado = /R\$\s*([\d.]+(?:,\d{2})?)/.exec(rotulo);
  return achado ? Number(achado[1].replace(/\./g, '').replace(',', '.')) : NaN;
}

export function formatarBRL(valor) {
  return `R$ ${valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function juntar(itens) {
  return itens.length < 2 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`;
}

/** Price line of a card. Per-cento products show the single unit price. */
export function precoDoCartao(produto) {
  if (produto.categoria === 'kit-festa') return `${produto.precoLabel} por ${produto.precoPor}`;
  if (produto.precoUnidade) return produto.precoUnidade;
  const valores = (produto.tamanhos ?? []).map((t) => valorDoRotulo(t.precoLabel));
  const varia = produto.precoMinimo || new Set(valores).size > 1;
  return varia ? `a partir de ${produto.precoLabel}` : produto.precoLabel;
}

/** Short note under the price. `nota` in the data overrides the derived text. */
export function notaDoCartao(produto) {
  if (produto.nota) return produto.nota;
  const { tamanhos, sabores, pedidoMinimo, precoPor, precoUnidade } = produto;
  const quantosSabores = sabores?.length
    ? `${sabores.length} ${/recheio/i.test(produto.saboresTitulo ?? '') ? 'recheios' : 'sabores'}`
    : '';
  if (precoUnidade) return [`cento ${produto.precoLabel}`, quantosSabores].filter(Boolean).join(' · ');
  const porKg = precoPor === 'kg' ? 'por kg' : '';
  if (tamanhos?.length) {
    const nomes = tamanhos.map((t) => t.nome.split(' — ')[0].replace(/^Tamanho /, ''));
    const curtos = nomes.every((n) => n.length <= 6);
    const texto = curtos ? `tamanhos ${juntar(nomes)}` : `${nomes.length} tamanhos`;
    return [porKg, texto].filter(Boolean).join(' · ');
  }
  if (quantosSabores) return [porKg, quantosSabores].filter(Boolean).join(' · ');
  if (pedidoMinimo) return `mínimo ${pedidoMinimo} unidades`;
  return porKg || precoPor.replace(/\s*\(.*\)$/, '');
}

/** Available products of a category, in menu order. */
export function produtosDa(dados, categoriaId) {
  return dados.produtos
    .filter((p) => p.categoria === categoriaId && p.disponivel !== false)
    .sort((a, b) => a.ordem - b.ordem);
}

// ---------- art ----------

/** Products painted on their own, today the whole menu (ADR-063); a product left out gets a text card. */
export const COM_ARTE_PROPRIA = [
  'morango-do-amor', 'popcake', 'cone-trufado', 'docinhos-tradicionais', 'docinhos-base-ninho',
  'brigadeiro-gourmet', 'surpresa-de-uva', 'surpresa-de-morango', 'bombom-de-uva', 'copinho-de-chocolate',
  'bombom-de-cereja', 'camafeu-de-nozes', 'brigadeiro-de-colher', 'bombons', 'bolo-de-pote',
  'cenoura-com-chocolate', 'bolo-laranja-limao', 'chocolate-vulcao', 'bolo-ninho-nutella', 'bolo-aniversario',
  'cupcakes', 'pave-artesanal-zero', 'surpresa-de-frutas-zero', 'torta-recheada-zero', 'morango-do-amor-zero',
  'kit-mini-cupcake', 'kit-salada-frutas', 'kit-sanduiche-natural', 'kit-suco-caixinha', 'natal-pave',
  'natal-tortas', 'natal-bolo-porcelana', 'natal-rabanada', 'natal-biscoitos', 'natal-gingerbread',
];

/** The three sizes of a watercolor: 320, 480 and 640 wide (4:3). */
function arquivosDaArte(id, alt) {
  const base = `assets/images/ilustracoes/${id}`;
  const srcset = `${base}-320.webp 320w, ${base}-480.webp 480w, ${base}.webp 640w`;
  return { src: `${base}.webp`, srcset, alt };
}

/** Watercolor opening a category; decorative, the heading beside it names the category. */
export const ilustracaoDaCategoria = (categoria) => arquivosDaArte(categoria.id, '');

/** Watercolor of a product painted on its own, or null: that card is text only. */
export const ilustracaoDoProduto = (produto) => (COM_ARTE_PROPRIA.includes(produto.id)
  ? arquivosDaArte(produto.id, `Ilustração: ${produto.nome}`)
  : null);

/**
 * Watercolor shown inside the single-view product or kit panel: the product's own painting when
 * it has one, otherwise its category watercolor (decorative, since the heading names the item).
 */
export function ilustracaoDoPainel(produto) {
  return ilustracaoDoProduto(produto) ?? arquivosDaArte(produto.categoria, '');
}

// ---------- search ----------

/** Lowercase, no accents, single spaces: "  Paçoca " -> "pacoca". */
export function normalizar(texto) {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Products of the given categories that contain every word of `termo` (name, short text, group, flavors,
 * options or category name). Returns [{ categoria, produtos }] only for categories with matches.
 */
export function buscar(dados, categorias, termo) {
  const palavras = normalizar(termo).split(' ').filter(Boolean);
  if (!palavras.length) return [];
  return categorias
    .map((categoria) => ({
      categoria,
      produtos: produtosDa(dados, categoria.id).filter((p) => {
        const texto = normalizar([
          p.nome, p.descricaoCurta, p.subcategoria, categoria.aba, categoria.titulo,
          ...(p.sabores ?? []), ...(p.grupos ?? []).flatMap((g) => g.opcoes),
          ...(p.tamanhos ?? []).map((t) => t.nome),
        ].join(' '));
        return palavras.every((palavra) => texto.includes(palavra));
      }),
    }))
    .filter((grupo) => grupo.produtos.length);
}

// ---------- product choices and prices ----------

/** Step of the per-flavor quantity of sweets sold with a minimum of 20 per flavor. */
export const PASSO_SABOR = 20;

/** Sweets with a minimum of 20 or more per flavor: the quantity is distributed among flavors. */
export function distribuiPorSabor(produto) {
  return Boolean(produto.sabores?.length) && produto.pedidoMinimo >= PASSO_SABOR;
}

/** Choice a product panel starts with. The first size is preselected; flavors and options are not. */
export function escolhaInicial(produto) {
  return {
    tamanho: produto.tamanhos?.length ? 0 : null,
    sabores: [],
    subOpcoes: {}, // flavor -> option, e.g. { 'Bombom de Travessa': 'Uva' }
    distribuicao: {}, // flavor -> units
    grupos: (produto.grupos ?? []).map(() => ({ opcao: '', texto: '' })),
    quantidade: produto.pedidoMinimo || 1,
  };
}

export function quantidadeEscolhida(produto, escolha) {
  if (!distribuiPorSabor(produto)) return escolha.quantidade;
  return Object.values(escolha.distribuicao).reduce((soma, n) => soma + n, 0);
}

/** Every full hundred costs the "cento" price, the rest costs the unit price: 120 = cento + 20 units. */
export function totalComCento(unidades, valorUnidade, valorCento) {
  const centavos = Math.floor(unidades / 100) * Math.round(valorCento * 100)
    + (unidades % 100) * Math.round(valorUnidade * 100);
  return centavos / 100;
}

/**
 * Price of a choice. `total` is in reais; `aPartirDe` marks totals that are only a floor
 * (open price, or sold per kg with a price that changes with the size or version).
 * `semCento` is what the same units would cost one by one.
 */
export function orcar(produto, escolha) {
  const quantidade = quantidadeEscolhida(produto, escolha);
  const tamanho = escolha.tamanho === null ? null : produto.tamanhos[escolha.tamanho];
  const valoresDeTamanho = (produto.tamanhos ?? []).map((t) => valorDoRotulo(t.precoLabel));
  const aPartirDe = produto.precoMinimo || (produto.precoPor === 'kg' && new Set(valoresDeTamanho).size > 1);

  let total;
  let semCento = null;
  if (produto.precoUnidade) {
    const unidade = valorDoRotulo(produto.precoUnidade);
    total = totalComCento(quantidade, unidade, produto.preco);
    semCento = (quantidade * Math.round(unidade * 100)) / 100;
  } else {
    const valor = tamanho ? valorDoRotulo(tamanho.precoLabel) : produto.preco;
    total = (quantidade * Math.round(valor * 100)) / 100;
  }
  return { quantidade, total, aPartirDe, semCento, centoAplicado: semCento !== null && quantidade >= 100 && total < semCento };
}

/** First required choice still missing, as the text of the disabled button; '' when ready. */
export function escolhaPendente(produto, escolha) {
  if (distribuiPorSabor(produto)) return quantidadeEscolhida(produto, escolha) ? '' : 'Escolha os sabores';
  if (produto.grupos?.length) {
    for (const [i, grupo] of produto.grupos.entries()) {
      const { opcao, texto } = escolha.grupos[i];
      if (!opcao) return `Escolha: ${grupo.titulo}`;
      if (opcao === 'Outro' && !texto.trim()) return 'Descreva o recheio';
    }
    return '';
  }
  if (produto.sabores?.length) {
    if (!escolha.sabores.length) {
      const titulo = produto.saboresTitulo ?? '';
      if (/cobertura/i.test(titulo)) return 'Escolha a cobertura';
      return /recheio/i.test(titulo) ? 'Escolha o recheio' : 'Escolha o sabor';
    }
    for (const sabor of escolha.sabores) {
      const opcoes = produto.saboresOpcoes?.[sabor];
      if (opcoes && !escolha.subOpcoes[sabor]) return `Escolha ${opcoes.join(' ou ')}`;
    }
  }
  return '';
}

/** Products grouped by `subcategoria`, keeping menu order. */
export function gruposPorSubcategoria(produtos) {
  const grupos = new Map();
  for (const p of produtos) {
    if (!grupos.has(p.subcategoria)) grupos.set(p.subcategoria, []);
    grupos.get(p.subcategoria).push(p);
  }
  return [...grupos];
}
