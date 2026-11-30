/** Kit Festa builder shown inside the product panel (screen M7). */
import {
  AVISO_MINIMO, AVISOS_DE_ITEM, escolhaDoKit, MINIMO_DE_KITS, montarItemDoKit, opcoesDoItem, orcarKit,
  pendenciaDoKit,
} from './kit.mjs';
import { formatarBRL, ilustracaoDoPainel, ilustracaoDoProduto, precoDoCartao } from './vitrine-regras.mjs';
import { chip, el, grupoDeChips, icone, ilustracao, passo, semQuebra } from './vitrine-dom.mjs';

const LARGURA_NO_PAINEL_CORPO = '(max-width: 639.98px) calc(100vw - 32px), 608px';
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** One item of the kit: the checkbox covers the whole row. */
function linhaDoItem(produto, marcado) {
  const caixa = el('input', { type: 'checkbox', name: 'kit', value: produto.id });
  caixa.checked = marcado;
  const imagem = ilustracaoDoProduto(produto);
  return el('label', { class: 'kit-item' },
    caixa,
    el('span', { class: 'kit-item-corpo' },
      ...(imagem ? [ilustracao({ ...imagem, alt: '' }, '52px')] : []),
      el('span', { class: 'kit-item-texto' },
        el('span', { class: 'kit-item-nome' }, produto.nome),
        el('span', { class: 'preco' }, semQuebra(precoDoCartao(produto)))),
      el('span', { class: 'kit-marca' }, icone('check'))));
}

/** Controls that belong to one item: its two-option choice and the owner's pending note. */
function extrasDoItem(produto) {
  const partes = [];
  const opcoes = opcoesDoItem(produto);
  if (opcoes.length) {
    const campo = grupoDeChips(`${opcoes.join(' ou ')}?`, 'Escolha 1 opção.',
      opcoes.map((op) => chip('radio', `opcao-${produto.id}`, op, op, { item: produto.id })));
    campo.dataset.sub = produto.id;
    campo.hidden = true;
    partes.push(campo);
  }
  if (AVISOS_DE_ITEM[produto.id]) partes.push(el('p', { class: 'ajuda' }, AVISOS_DE_ITEM[produto.id]));
  return partes;
}

const linhaDoResumo = (classe) => el('p', { class: classe }, el('span', {}), el('strong', {}));

export const vistaDoKit = {
  escolhaInicial: (kit, tocado) => escolhaDoKit(tocado),
  desenhar(kit, escolha) {
    const resumo = el('div', { class: 'kit-total', 'aria-live': 'polite' },
      el('p', { class: 'kit-vazio' }, 'Escolha pelo menos 1 item acima para calcular o valor do kit.'),
      linhaDoResumo('kit-total-um'),
      linhaDoResumo('kit-total-todos'));
    return [
      ilustracao(ilustracaoDoPainel(kit), LARGURA_NO_PAINEL_CORPO, 'painel-arte-corpo'),
      el('p', { class: 'painel-desc' }, kit.regra),
      ...kit.itens.flatMap((p) => [linhaDoItem(p, escolha.marcados.includes(p.id)), ...extrasDoItem(p)]),
      passo('quantidade', 'Quantidade de kits', escolha.quantidade),
      el('p', { class: 'ajuda kit-limite' }, `Mínimo de ${plural(MINIMO_DE_KITS, 'kit', 'kits')} por pedido.`),
      ...(AVISO_MINIMO ? [el('p', { class: 'ajuda' }, AVISO_MINIMO)] : []),
      resumo,
    ];
  },
  mudar(escolha, { name, value, dataset }, corpo) {
    if (name === 'kit') escolha.marcados = [...corpo.querySelectorAll('input[name="kit"]:checked')].map((i) => i.value);
    else if (dataset.item) escolha.opcoes[dataset.item] = value;
    else return false;
    return true;
  },
  passo(kit, escolha, alvo, sentido) {
    escolha.quantidade += sentido;
  },
  atualizar(corpo, kit, escolha) {
    const { itens, porKit, quantidade, total } = orcarKit(kit, escolha);
    corpo.querySelector('.passo output').textContent = String(quantidade);
    corpo.querySelector('[data-sentido="-1"]').setAttribute('aria-disabled', String(quantidade <= MINIMO_DE_KITS));
    for (const campo of corpo.querySelectorAll('[data-sub]')) campo.hidden = !escolha.marcados.includes(campo.dataset.sub);

    const vazio = corpo.querySelector('.kit-vazio');
    const um = corpo.querySelector('.kit-total-um');
    const todos = corpo.querySelector('.kit-total-todos');
    vazio.hidden = Boolean(itens);
    um.hidden = !itens;
    todos.hidden = !itens;
    if (itens) {
      const sufixo = itens === kit.itens.length ? ' (kit completo)' : '';
      um.firstChild.textContent = `1 kit com ${plural(itens, 'item', 'itens')}${sufixo}`;
      um.lastChild.textContent = semQuebra(formatarBRL(porKit));
      todos.firstChild.textContent = `Total estimado · ${plural(quantidade, 'kit', 'kits')}`;
      todos.lastChild.textContent = semQuebra(formatarBRL(total));
    }

    return { rotulo: semQuebra(`Adicionar ${plural(quantidade, 'kit', 'kits')} · ${formatarBRL(total)}`) };
  },
  pendencia: pendenciaDoKit,
  item: montarItemDoKit,
};
