/**
 * Pure rules of the order: what the bag shows, what blocks sending, and the WhatsApp message
 * (layout of the old site's message, plus the estimate and add-on notices).
 */
import { abaixoDoMinimo, reprecificar, tamanhoDoItem } from './sacola.mjs';
import { formatarBRL, situacaoTemporada } from './vitrine-regras.mjs';

export const WHATSAPP_NUMERO = '5534984043941';

const diaMes = (iso) => iso.slice(5).split('-').reverse().join('/');

/**
 * Why a product cannot be ordered today: '' when it can. Seasonal categories take orders only from
 * `abreDe` to `ate`.
 */
export function bloqueioDaTemporada(categorias, produto, hoje) {
  const temporada = categorias.find((c) => c.id === produto?.categoria)?.temporada;
  if (!temporada) return '';
  if (situacaoTemporada(temporada, hoje).abre) return '';
  return `Pedidos de Natal: de ${diaMes(temporada.abreDe)} a ${diaMes(temporada.ate)}.`;
}

/**
 * The bag priced for today: lines with subtotal, estimate mark and season block. The total leaves
 * blocked lines out. `dados` = data/produtos.json.
 */
export function resumoDoPedido(sacola, dados, hoje) {
  const { itens, centos } = reprecificar(sacola.itens, dados.produtos);
  const linhas = itens.map((item) => {
    const produto = dados.produtos.find((p) => p.id === item.id);
    return {
      item,
      produto,
      centavos: Math.round(item.preco * item.quantidade * 100),
      estimativa: item.precoLabel.startsWith('a partir de'),
      bloqueio: bloqueioDaTemporada(dados.categorias, produto, hoje),
      curta: abaixoDoMinimo(item),
    };
  });
  const validas = linhas.filter((l) => !l.bloqueio);
  const presentes = new Set(validas.map((l) => l.produto));
  return {
    itens,
    linhas,
    centos,
    total: validas.reduce((soma, l) => soma + l.centavos, 0) / 100,
    estimativa: validas.some((l) => l.estimativa),
    bloqueadas: linhas.length - validas.length,
    curtas: linhas.filter((l) => l.curta).length, // lines under the minimum order: still priced, not sent
    // add-ons that are agreed in the conversation and never summed (Tortas)
    adicionais: [...presentes].filter((p) => p?.obsDestaque).map((p) => ({ nome: p.nome, texto: p.obs })),
  };
}

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** The two text lines under the name of a bag line: how much, then which flavors or items. */
export function descricaoDaLinha(item, produto) {
  const { quantidade, unidade, distribuicao, saboresSelecionados = [] } = item;
  const minimo = produto?.pedidoMinimo || item.pedidoMinimo || 1;
  let quanto;
  if (unidade === 'kit') quanto = plural(quantidade, 'kit', 'kits');
  else if (unidade === 'kg') quanto = `${quantidade} kg`;
  else if (unidade === 'porção') quanto = plural(quantidade, 'porção', 'porções');
  else if (unidade === 'cento') quanto = plural(quantidade, 'cento', 'centos');
  else if (minimo > 1 && quantidade === minimo && !distribuicao) quanto = `${quantidade} un (pedido mínimo)`;
  else quanto = plural(quantidade, 'unidade', 'unidades');
  const sabores = distribuicao
    ? Object.entries(distribuicao).filter(([, q]) => q > 0).map(([s, q]) => `${s} ${q}`).join(' · ')
    : saboresSelecionados.join(unidade === 'kit' ? ', ' : ' · ');
  return [[tamanhoDoItem(item), quanto].filter(Boolean).join(' · '), sabores].filter(Boolean);
}

export const valorComMarca = (valor, estimativa) => `${estimativa ? 'a partir de ' : ''}${formatarBRL(valor)}`;

function linhaDaMensagem({ item, centavos, estimativa }) {
  const tamanho = tamanhoDoItem(item) ? ` (${tamanhoDoItem(item)})` : '';
  const unidade = item.unidade && item.unidade !== 'unidade' ? ` [${item.unidade}]` : '';
  let sabores = '';
  if (item.distribuicao) {
    sabores = Object.entries(item.distribuicao).filter(([, q]) => q > 0).map(([s, q]) => `${s}: ${q}`).join(' · ');
  } else if (item.saboresSelecionados?.length) {
    // groups already carry "Título: valor" in each text
    sabores = item.unidade === 'kit'
      ? `Itens: ${item.saboresSelecionados.join(', ')}`
      : item.saboresSelecionados.join(' · ');
  }
  const valor = valorComMarca(centavos / 100, estimativa);
  return `• ${item.nome}${tamanho}${unidade} — ${item.quantidade}x — ${valor}${sabores ? `\n  _${sabores}_` : ''}`;
}

/** Text of the order, or null while it cannot be sent (empty bag or blocked lines). */
export function mensagemDoPedido(sacola, dados, hoje) {
  const resumo = resumoDoPedido(sacola, dados, hoje);
  if (!resumo.linhas.length || resumo.bloqueadas || resumo.curtas) return null;
  const { nome, data, entrega, obs } = sacola.dados;

  const avisos = [
    ...resumo.centos.map((c) => `_Preço de cento aplicado: ${c.quantidade} unidades de ${c.nome}._`),
    ...(resumo.estimativa ? ['_Valores com "a partir de" são estimativas, a confirmar na conversa._'] : []),
    ...resumo.adicionais.map((a) => `_${a.nome}: ${a.texto} Adicional não incluído no total._`),
  ];
  const pedido = [
    nome.trim() ? `Nome: ${nome.trim()}` : '',
    data && data >= hoje ? `Para: ${data.split('-').reverse().join('/')}` : '',
    entrega,
  ].filter(Boolean);

  return [
    'Olá! Gostaria de fazer o seguinte pedido na *Little Candy Dream*',
    resumo.linhas.map(linhaDaMensagem).join('\n'),
    `*Total: ${valorComMarca(resumo.total, resumo.estimativa)}*`,
    avisos.join('\n'),
    pedido.join('\n'),
    obs.trim() ? `_Observações: ${obs.trim()}_` : '',
    'Aguardo confirmação!',
  ].filter(Boolean).join('\n\n');
}

export const enderecoDoWhatsApp = (mensagem) => `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(mensagem)}`;
