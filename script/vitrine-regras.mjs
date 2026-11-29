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

/** Products grouped by `subcategoria`, keeping menu order. */
export function gruposPorSubcategoria(produtos) {
  const grupos = new Map();
  for (const p of produtos) {
    if (!grupos.has(p.subcategoria)) grupos.set(p.subcategoria, []);
    grupos.get(p.subcategoria).push(p);
  }
  return [...grupos];
}
