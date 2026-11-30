/**
 * Product panel: bottom sheet on small screens, centred dialog on desktop (native <dialog>, which
 * brings the focus trap, Esc and the veil). It shows one product or the Kit Festa builder.
 * The caller owns the address and history.
 */
import {
  distribuiPorSabor, escolhaInicial, escolhaPendente, formatarBRL, ilustracaoDoPainel, orcar, PASSO_SABOR,
} from './vitrine-regras.mjs';
import { montarItem } from './sacola.mjs';
import { vistaDoKit } from './kit-painel.mjs';
import { chip, el, grupoDeChips, ilustracao, ligarDialogo, passo, semQuebra } from './vitrine-dom.mjs';

const LARGURA_NO_PAINEL_CORPO = '(max-width: 639.98px) calc(100vw - 32px), 608px';
const LARGURA_NO_PAINEL_LADO = '380px';

const nomeDaUnidade = (precoPor) => (precoPor === 'kg' ? 'kg' : precoPor === 'porção' ? 'porção' : 'unidade');

function textoDoBotao(produto, escolha) {
  const { quantidade, total, aPartirDe } = orcar(produto, escolha);
  const unidade = produto.precoPor === 'kg' ? 'kg'
    : produto.precoPor === 'porção' ? (quantidade > 1 ? 'porções' : 'porção')
      : quantidade > 1 ? 'unidades' : 'unidade';
  return semQuebra(`Adicionar ${quantidade} ${unidade} · ${aPartirDe ? 'a partir de ' : ''}${formatarBRL(total)}`);
}

/** The single price line under the description (sized products show the price on each size). */
function linhaDePreco(produto) {
  if (produto.precoUnidade) return `${produto.precoUnidade} a unidade · ${produto.precoLabel} o cento`;
  if (produto.tamanhos?.length) return '';
  const prefixo = produto.precoMinimo ? 'a partir de ' : '';
  return `${prefixo}${produto.precoLabel} por ${nomeDaUnidade(produto.precoPor)}`;
}

/** Badges of the old Natal page: product id -> flavor -> text. */
const SELOS_DE_SABOR = { 'natal-pave': { Pêssego: 'Clássico de Natal' } };

function chipDeSabor(produto, tipo, sabor) {
  const no = chip(tipo, 'sabor', sabor, sabor);
  const selo = SELOS_DE_SABOR[produto.id]?.[sabor];
  if (selo) no.querySelector('.chip-corpo').append(el('span', { class: 'selo' }, selo));
  return no;
}

/** Choice controls of one product, in the order the customer decides them. */
function controles(produto, escolha) {
  const partes = [];

  if (produto.tamanhos?.length) {
    const chips = produto.tamanhos.map((t, i) => {
      const curto = t.nome.replace(/^Tamanho /, '').replace(`${produto.nome} `, '');
      return chip('radio', 'tamanho', String(i), `${curto} · ${t.precoLabel}${produto.precoPor === 'kg' ? ' o kg' : ''}`);
    });
    chips[escolha.tamanho].querySelector('input').checked = true;
    partes.push(grupoDeChips(produto.tamanhosTitulo ?? 'Tamanho', '', chips), el('p', { class: 'ajuda', 'data-fatias': '' }));
  }

  if (distribuiPorSabor(produto)) {
    const chips = produto.sabores.map((s) => chip('checkbox', 'distribuicao', s, s));
    const linhas = produto.sabores.map((s) => {
      const linha = passo(s, s, PASSO_SABOR);
      linha.hidden = true;
      return linha;
    });
    partes.push(grupoDeChips('Sabores', '', chips), el('div', { class: 'passos' }, ...linhas));
    return partes;
  }

  if (produto.grupos?.length) {
    for (const [i, grupo] of produto.grupos.entries()) {
      const campo = grupoDeChips(grupo.titulo, '', grupo.opcoes.map((op) => chip('radio', `grupo-${i}`, op, op, { grupo: i })));
      if (grupo.opcoes.includes('Outro')) {
        const outro = el('input', {
          type: 'text', class: 'outro', maxlength: '80', placeholder: 'Descreva o recheio desejado…',
          'aria-label': 'Recheio personalizado', 'data-grupo': i,
        });
        outro.hidden = true;
        campo.append(outro);
      }
      partes.push(campo);
    }
  } else if (produto.sabores?.length) {
    const tipo = produto.saborUnico ? 'radio' : 'checkbox';
    partes.push(grupoDeChips(
      produto.saboresTitulo ?? 'Sabores',
      produto.saborUnico ? 'Escolha 1.' : 'Pode escolher mais de um.',
      produto.sabores.map((s) => chipDeSabor(produto, tipo, s)),
    ));
    if (produto.saboresDescricoes) partes.push(el('p', { class: 'ajuda', 'data-descricao-sabor': '', 'aria-live': 'polite' }));
    for (const [sabor, opcoes] of Object.entries(produto.saboresOpcoes ?? {})) {
      const campo = grupoDeChips(`${sabor}: qual?`, '', opcoes.map((op) => chip('radio', `sub-${sabor}`, op, op, { sabor })));
      campo.dataset.sub = sabor;
      campo.hidden = true;
      partes.push(campo);
    }
  }

  const linha = passo('quantidade', produto.precoPor === 'kg' ? 'Quantidade (kg)' : 'Quantidade', escolha.quantidade);
  partes.push(linha);
  if (produto.pedidoMinimo) partes.push(el('p', { class: 'ajuda' }, `Mínimo de ${produto.pedidoMinimo} unidades.`));
  return partes;
}

function sobre(produto) {
  const partes = [];
  if (produto.descricao && produto.descricao !== produto.descricaoCurta) partes.push(el('p', {}, produto.descricao));
  if (produto.detalhes?.length) {
    if (produto.detalhesTitulo) partes.push(el('h3', {}, produto.detalhesTitulo));
    partes.push(el('ul', {}, ...produto.detalhes.map((d) => el('li', {}, d))));
  }
  return partes.length ? el('details', { class: 'sobre' }, el('summary', {}, 'Mais sobre este produto'), ...partes) : '';
}

/** What the panel does with a product; kit-painel.mjs has the same shape for the Kit Festa. */
const vistaDoProduto = {
  escolhaInicial,
  desenhar(produto, escolha) {
    const preco = linhaDePreco(produto);
    return [
      ilustracao(ilustracaoDoPainel(produto), LARGURA_NO_PAINEL_CORPO, 'painel-arte-corpo'),
      el('p', { class: 'painel-desc' }, produto.descricaoCurta),
      ...(produto.obs ? [el('p', { class: produto.obsDestaque ? 'painel-obs destaque' : 'painel-obs' }, semQuebra(produto.obs))] : []),
      ...(preco ? [el('p', { class: 'preco' }, semQuebra(preco))] : []),
      ...controles(produto, escolha),
      sobre(produto),
    ];
  },
  /** Applies a changed control to the choice; false when the control is not part of it. */
  mudar(escolha, target, corpo) {
    const { name, value, checked } = target;
    if (name === 'tamanho') escolha.tamanho = Number(value);
    else if (name === 'distribuicao') {
      if (checked) escolha.distribuicao[value] = PASSO_SABOR;
      else delete escolha.distribuicao[value];
    } else if (name === 'sabor') {
      escolha.sabores = [...corpo.querySelectorAll('input[name="sabor"]:checked')].map((i) => i.value);
    } else if (name.startsWith('sub-')) escolha.subOpcoes[target.dataset.sabor] = value;
    else if (name.startsWith('grupo-')) escolha.grupos[target.dataset.grupo].opcao = value;
    else if (target.classList.contains('outro')) escolha.grupos[target.dataset.grupo].texto = value;
    else return false;
    return true;
  },
  passo(produto, escolha, alvo, sentido) {
    if (distribuiPorSabor(produto)) escolha.distribuicao[alvo] += sentido * PASSO_SABOR;
    else escolha.quantidade += sentido;
  },
  atualizar(corpo, produto, escolha) {
    for (const entrada of corpo.querySelectorAll('input[name="distribuicao"]')) {
      const quantidade = escolha.distribuicao[entrada.value];
      entrada.checked = Boolean(quantidade);
      entrada.closest('.chip').querySelector('.chip-texto').textContent = quantidade ? `${entrada.value} · ${quantidade}` : entrada.value;
    }
    for (const linha of corpo.querySelectorAll('.passo')) {
      const alvo = linha.dataset.linha;
      const ehQuantidade = alvo === 'quantidade' && !distribuiPorSabor(produto);
      const valor = ehQuantidade ? escolha.quantidade : escolha.distribuicao[alvo];
      if (!ehQuantidade) linha.hidden = !valor;
      if (!valor) continue;
      linha.querySelector('output').textContent = String(valor);
      const minimo = ehQuantidade ? produto.pedidoMinimo || 1 : PASSO_SABOR;
      // aria-disabled keeps the focus on the button when it reaches the minimum
      linha.querySelector('[data-sentido="-1"]').setAttribute('aria-disabled', String(valor <= minimo));
    }

    const fatias = corpo.querySelector('[data-fatias]');
    if (fatias) fatias.textContent = produto.tamanhos[escolha.tamanho].fatias || '';
    const descricao = corpo.querySelector('[data-descricao-sabor]');
    if (descricao) descricao.textContent = escolha.sabores.map((s) => produto.saboresDescricoes[s] ?? '').join(' ');
    for (const campo of corpo.querySelectorAll('[data-sub]')) campo.hidden = !escolha.sabores.includes(campo.dataset.sub);
    for (const outro of corpo.querySelectorAll('.outro')) outro.hidden = escolha.grupos[outro.dataset.grupo].opcao !== 'Outro';

    const { quantidade, total, semCento, centoAplicado } = orcar(produto, escolha);
    return {
      rotulo: textoDoBotao(produto, escolha),
      cento: centoAplicado
        ? semQuebra(`${quantidade} unidades por ${formatarBRL(total)} em vez de ${formatarBRL(semCento)}`) : '',
    };
  },
  pendencia: escolhaPendente,
  item: montarItem,
};

/**
 * @param dialogo      the <dialog class="painel"> of the page
 * @param alergenos    general allergen notice
 * @param bloqueio     (produto) => why it cannot be ordered today, or ''
 * @param aoAdicionar  (item, produto) => boolean, false keeps the panel open with an error
 * @param aoFechar     called when the customer closed the panel (X, Esc, veil, after adding)
 */
export function criarPainel({ dialogo, alergenos, bloqueio, aoAdicionar, aoFechar }) {
  const arteLado = dialogo.querySelector('.painel-arte-lado');
  const titulo = dialogo.querySelector('#painel-titulo');
  const corpo = dialogo.querySelector('.painel-corpo');
  const avisoCento = dialogo.querySelector('.aviso-cento');
  const avisoErro = dialogo.querySelector('.painel-erro');
  const botao = dialogo.querySelector('.botao');
  dialogo.querySelector('.alergenos span').textContent = alergenos;

  let produto = null;
  let escolha = null;
  let vista = null;

  function atualizar() {
    const { rotulo, cento = '' } = vista.atualizar(corpo, produto, escolha);
    avisoCento.hidden = !cento;
    avisoCento.querySelector('span').textContent = cento;
    const motivo = bloqueio(produto) || vista.pendencia(produto, escolha);
    botao.disabled = Boolean(motivo);
    botao.textContent = motivo || rotulo;
    avisoErro.hidden = true;
  }

  // text fields report while typing ("input"); radios and checkboxes report "change"
  corpo.addEventListener('change', ({ target }) => {
    if (target.type !== 'text' && vista.mudar(escolha, target, corpo)) atualizar();
  });
  corpo.addEventListener('input', ({ target }) => {
    if (target.type === 'text' && vista.mudar(escolha, target, corpo)) atualizar();
  });

  corpo.addEventListener('click', ({ target }) => {
    const passoClicado = target.closest('[data-sentido]');
    if (!passoClicado || passoClicado.getAttribute('aria-disabled') === 'true') return;
    vista.passo(produto, escolha, passoClicado.dataset.alvo, Number(passoClicado.dataset.sentido));
    atualizar();
  });

  botao.addEventListener('click', () => {
    // asked again: the page may have stayed open past the end of a season
    if (bloqueio(produto) || vista.pendencia(produto, escolha)) {
      atualizar();
      return;
    }
    if (aoAdicionar(vista.item(produto, escolha), produto)) dialogo.close();
    else avisoErro.hidden = false;
  });

  ligarDialogo(dialogo);

  // WebKit rings the close button that a tap focused: after a tap or a click the focus starts on the title
  let porPonteiro = false;
  document.addEventListener('pointerdown', () => { porPonteiro = true; }, true);
  document.addEventListener('keydown', () => { porPonteiro = false; }, true);

  // "rota": closed because the address changed, nothing else to do
  dialogo.addEventListener('close', () => { if (dialogo.returnValue !== 'rota') aoFechar(produto); });

  return {
    /** `tocado`: kit item to start marked (ignored for a product). */
    abrir(novo, tocado) {
      if (dialogo.open && novo === produto) return;
      produto = novo;
      vista = produto.itens ? vistaDoKit : vistaDoProduto;
      escolha = vista.escolhaInicial(produto, tocado);
      dialogo.dataset.cat = produto.categoria;
      titulo.textContent = produto.nome;
      const imagemLado = ilustracao({ ...ilustracaoDoPainel(produto), alt: '' }, LARGURA_NO_PAINEL_LADO);
      imagemLado.loading = 'eager';
      arteLado.replaceChildren(imagemLado);
      corpo.replaceChildren(...vista.desenhar(produto, escolha));
      const imagemCorpo = corpo.querySelector('.painel-arte-corpo');
      if (imagemCorpo) imagemCorpo.loading = 'eager';
      atualizar();
      dialogo.returnValue = '';
      // focusable only then: some engines would otherwise start the keyboard on it too
      if (porPonteiro) titulo.tabIndex = -1;
      else titulo.removeAttribute('tabindex');
      if (!dialogo.open) dialogo.showModal();
      if (porPonteiro) titulo.focus({ preventScroll: true });
      corpo.scrollTop = 0;
      dialogo.scrollTop = 0; // short windows scroll the whole sheet
    },
    fechar() {
      if (dialogo.open) dialogo.close('rota');
    },
  };
}
