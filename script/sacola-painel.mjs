/**
 * Bag on screen (M3, D3, D4): one block that lives in the side column on desktop and in a bottom
 * sheet on smaller screens, opened by the bag bar. The saved text is the only state of the order.
 */
import {
  ajustarAoMinimo, CHAVE, chaveDoItem, lerSacola, mudarQuantidade, mudarSabor, minimoDoItem, remover, textoDaSacola,
} from './sacola.mjs';
import {
  descricaoDaLinha, enderecoDoWhatsApp, mensagemDoPedido, resumoDoPedido, valorComMarca,
} from './pedido.mjs';
import { MINIMO_DE_KITS } from './kit.mjs';
import { distribuiPorSabor, formatarBRL, ilustracaoDoProduto, PASSO_SABOR } from './vitrine-regras.mjs';
import { el, icone, ilustracao, ligarDialogo, passo, semQuebra } from './vitrine-dom.mjs';

const DESKTOP = '(min-width: 1100px)';
const AVISO_DO_MINIMO = `Mínimo de ${MINIMO_DE_KITS} kits por pedido.`;

const rotuloDaQuantidade = (unidade) => (unidade === 'kit' ? 'Quantidade de kits'
  : unidade === 'kg' ? 'Quantidade (kg)' : unidade === 'cento' ? 'Quantidade (centos)' : 'Quantidade');

/** Stepper of the bag: knows its minimum. `data-foco` brings the focus back after a redraw. */
function passoDaLinha(chave, alvo, rotulo, valor, minimo) {
  const linha = passo(alvo, rotulo, valor);
  for (const botao of linha.querySelectorAll('button')) botao.dataset.foco = `${chave}|${alvo}|${botao.dataset.sentido}`;
  // aria-disabled keeps the focus on the button when it reaches the minimum
  linha.querySelector('[data-sentido="-1"]').setAttribute('aria-disabled', String(valor <= minimo));
  return linha;
}

function botaoDeLinha(classe, chave, nome, texto, atributos = {}) {
  return el('button', { type: 'button', class: `link ${classe}`, 'data-foco': `${chave}|${classe}`, ...atributos },
    texto, el('span', { class: 'so-leitor' }, ` ${nome}`));
}

function editor({ item, produto }, chave) {
  const passos = [];
  if (!item.distribuicao) {
    passos.push(passoDaLinha(chave, 'quantidade', rotuloDaQuantidade(item.unidade), item.quantidade,
      minimoDoItem(item, produto)));
  } else if (produto && distribuiPorSabor(produto)) {
    for (const [sabor, quantidade] of Object.entries(item.distribuicao)) {
      passos.push(passoDaLinha(chave, sabor, sabor, quantidade, PASSO_SABOR));
    }
  }
  return el('div', { class: 'item-editor' }, ...passos, botaoDeLinha('item-remover', chave, item.nome, 'Remover'));
}

function linha(dadosDaLinha, aberta) {
  const { item, produto, centavos, estimativa, bloqueio, curta } = dadosDaLinha;
  const chave = chaveDoItem(item);
  const valor = el('p', { class: 'preco' }, ...(estimativa ? [el('small', {}, 'a partir de ')] : []),
    semQuebra(formatarBRL(centavos / 100)));
  const acao = bloqueio
    ? botaoDeLinha('item-remover', chave, item.nome, 'Remover')
    : botaoDeLinha('item-editar', chave, item.nome, aberta ? 'Pronto' : 'Editar', { 'aria-expanded': String(aberta) });
  const imagem = produto ? ilustracaoDoProduto(produto) : null;
  const no = el('li', { class: bloqueio ? 'item bloqueado' : 'item', 'data-chave': chave },
    ...(imagem ? [ilustracao({ ...imagem, alt: '' }, '56px')] : []),
    el('div', { class: 'item-texto' },
      el('h3', {}, item.nome),
      ...descricaoDaLinha(item, produto).map((texto) => el('p', {}, texto))),
    el('div', { class: 'item-lado' }, valor, acao));
  if (bloqueio) {
    no.append(el('p', { class: 'item-bloqueio' }, icone('alergeno'),
      el('span', {}, `Fora do período. ${bloqueio} Não entra no total.`)));
  } else {
    if (curta) {
      no.append(el('div', { class: 'item-bloqueio item-minimo' }, icone('alergeno'), el('span', {}, AVISO_DO_MINIMO),
        botaoDeLinha('item-ajustar', chave, item.nome, `Ajustar para ${MINIMO_DE_KITS}`)));
    }
    if (aberta) no.append(editor(dadosDaLinha, chave));
  }
  return no;
}

function avisos({ centos, adicionais }) {
  return [
    ...centos.map((c) => el('p', { class: 'aviso-cento' }, icone('check', 22),
      el('strong', {}, 'Preço de cento aplicado'),
      el('span', {}, semQuebra(`${c.quantidade} unidades de ${c.nome} por ${formatarBRL(c.total)} em vez de ${formatarBRL(c.semCento)}`)))),
    ...adicionais.map((a) => el('p', { class: 'painel-obs destaque' }, el('strong', {}, `${a.nome}: `),
      semQuebra(`${a.texto} Adicional não incluído no total.`))),
  ];
}

/**
 * @param dados     data/produtos.json
 * @param hoje      () => today as YYYY-MM-DD
 * @param aoFechar  called when the customer closed the sheet (X, Esc, veil)
 */
export function criarSacola({ dados, hoje, aoFechar }) {
  const dialogo = document.querySelector('.folha-sacola');
  const coluna = document.querySelector('.sacola-lateral');
  const bloco = document.querySelector('.sacola');
  const barra = document.querySelector('.sacola-barra');
  const achar = (seletor) => bloco.querySelector(seletor);
  const lista = achar('.sacola-itens');
  const formulario = achar('.sacola-dados');
  const campos = formulario.elements;
  const enviar = achar('.sacola-enviar');
  const erro = achar('.painel-erro');
  const anuncio = achar('.sacola-anuncio'); // always on the page, so screen readers hear it change
  const desktop = matchMedia(DESKTOP);

  let aberta = ''; // key of the line being edited

  function gravar(sacola) {
    try {
      localStorage.setItem(CHAVE, textoDaSacola(sacola));
      erro.hidden = true;
      return true;
    } catch (falha) {
      console.error(falha);
      erro.hidden = false;
      return false;
    }
  }

  /** Saved bag priced for today; the new prices are written back. */
  function carregar() {
    let salvo = null;
    try {
      salvo = localStorage.getItem(CHAVE);
    } catch (falha) {
      console.error(falha);
    }
    const sacola = lerSacola(salvo);
    const resumo = resumoDoPedido(sacola, dados, hoje());
    const atual = { itens: resumo.itens, dados: sacola.dados };
    if (salvo !== null && salvo !== textoDaSacola(atual)) gravar(atual);
    return { sacola: atual, resumo };
  }

  function preencher({ nome, data, entrega, obs }) {
    for (const [campo, valor] of [[campos.nome, nome], [campos.data, data], [campos.obs, obs]]) {
      // never rewrite the field being typed in
      if (campo !== document.activeElement) campo.value = valor;
    }
    campos.data.min = hoje();
    for (const opcao of formulario.querySelectorAll('[name="entrega"]')) opcao.checked = opcao.value === entrega;
    achar('.sacola-data-aviso').hidden = !data || data >= hoje();
  }

  function desenhar() {
    const { sacola, resumo } = carregar();
    const { linhas, total, estimativa, bloqueadas, curtas } = resumo;
    const vazia = !linhas.length;
    const foco = lista.contains(document.activeElement) ? document.activeElement.dataset.foco : null;

    achar('.sacola-vazia').hidden = !vazia;
    for (const parte of bloco.querySelectorAll('[data-com-itens]')) parte.hidden = vazia;
    lista.replaceChildren(...linhas.map((l) => linha(l, chaveDoItem(l.item) === aberta)));
    achar('.sacola-avisos').replaceChildren(...avisos(resumo));
    const valor = semQuebra(valorComMarca(total, estimativa));
    achar('.sacola-total strong').textContent = valor;
    preencher(sacola.dados);

    const parado = Boolean(bloqueadas || curtas);
    enviar.disabled = parado;
    enviar.querySelector('span').textContent = bloqueadas ? 'Remova os itens fora do período'
      : curtas ? 'Ajuste o kit para enviar' : 'Enviar pedido pelo WhatsApp';
    achar('.sacola-legenda').hidden = parado;
    avisar(curtas ? AVISO_DO_MINIMO : '');
    // "de a partir de" does not read well: estimates show their value only in the total
    achar('.sacola-legenda-valor').textContent = estimativa ? '' : ` de ${valor}`;

    barra.hidden = vazia;
    document.body.classList.toggle('com-sacola', !vazia);
    barra.querySelector('.sacola-barra-itens').textContent =
      `Sacola · ${linhas.length} ${linhas.length === 1 ? 'item' : 'itens'}`;
    barra.querySelector('.sacola-barra-total').textContent = valor;

    if (foco) {
      const alvo = lista.querySelector(`[data-foco="${CSS.escape(foco)}"]`)
        ?? lista.querySelector('.link') ?? achar('#sacola-titulo');
      alvo.focus({ preventScroll: true });
    }
  }

  /** Speaks a notice, only when it changes. */
  function avisar(texto) {
    if (anuncio.textContent !== texto) anuncio.textContent = texto;
  }

  /** Applies a change to today's lines, saves and redraws. */
  function mudar(transformar) {
    const { sacola } = carregar();
    if (gravar({ ...sacola, itens: transformar(sacola.itens) })) desenhar();
  }

  /** Opens or closes a line in place: the focused button stays the same, so its new state is spoken. */
  function alternarEdicao(chave) {
    aberta = aberta === chave ? '' : chave;
    for (const daLinha of carregar().resumo.linhas) {
      const dela = chaveDoItem(daLinha.item);
      const no = [...lista.children].find((li) => li.dataset.chave === dela);
      const botao = no?.querySelector('.item-editar');
      if (!botao) continue;
      const abrir = dela === aberta;
      botao.setAttribute('aria-expanded', String(abrir));
      botao.firstChild.textContent = abrir ? 'Pronto' : 'Editar';
      no.querySelector('.item-editor')?.remove();
      if (abrir) no.append(editor(daLinha, dela));
    }
  }

  lista.addEventListener('click', ({ target }) => {
    const botao = target.closest('button');
    if (!botao || botao.getAttribute('aria-disabled') === 'true') return;
    const { chave } = botao.closest('.item').dataset;
    if (botao.classList.contains('item-editar')) {
      alternarEdicao(chave);
    } else if (botao.classList.contains('item-remover')) {
      mudar((itens) => remover(itens, chave));
    } else if (botao.classList.contains('item-ajustar')) {
      mudar((itens) => ajustarAoMinimo(itens, chave));
      // the button is gone with the notice: the focus stays on the same line
      lista.querySelector(`[data-foco="${CSS.escape(`${chave}|item-editar`)}"]`)?.focus({ preventScroll: true });
      if (!anuncio.textContent) avisar(`Quantidade ajustada para ${MINIMO_DE_KITS} kits.`);
    } else if (botao.dataset.sentido) {
      const sentido = Number(botao.dataset.sentido);
      const { alvo } = botao.dataset;
      mudar((itens) => {
        const item = itens.find((i) => chaveDoItem(i) === chave);
        const produto = dados.produtos.find((p) => p.id === item?.id);
        return item?.distribuicao
          ? mudarSabor(itens, chave, alvo, sentido, PASSO_SABOR)
          : mudarQuantidade(itens, chave, sentido, produto);
      });
    }
  });

  // ---------- optional order data ----------
  function guardarDados() {
    const { sacola } = carregar();
    const entrega = formulario.querySelector('[name="entrega"]:checked')?.value ?? '';
    gravar({
      ...sacola,
      dados: { nome: campos.nome.value, data: campos.data.value, entrega, obs: campos.obs.value },
    });
    achar('.sacola-data-aviso').hidden = !campos.data.value || campos.data.value >= hoje();
  }

  // a second tap (or Space) on the marked option clears it: the choice is optional
  let entregaMarcada = '';
  const lembrarEntrega = ({ target }) => {
    if (target.closest('.opcoes')) entregaMarcada = formulario.querySelector('[name="entrega"]:checked')?.value ?? '';
  };
  function alternarEntrega(opcao) {
    if (opcao.value === entregaMarcada) opcao.checked = false;
    entregaMarcada = opcao.checked ? opcao.value : '';
    guardarDados();
  }
  formulario.addEventListener('pointerdown', lembrarEntrega);
  formulario.addEventListener('keydown', lembrarEntrega);
  formulario.addEventListener('click', ({ target }) => { if (target.name === 'entrega') alternarEntrega(target); });
  // browsers send no click for Space on a radio that is already marked
  formulario.addEventListener('keyup', (e) => {
    if (e.key !== ' ' || e.target.name !== 'entrega' || e.target.value !== entregaMarcada) return;
    e.preventDefault();
    alternarEntrega(e.target);
  });
  formulario.addEventListener('input', guardarDados);
  formulario.addEventListener('submit', (e) => e.preventDefault());

  achar('.sacola-limpar').addEventListener('click', () => {
    if (!confirm('Deseja remover todos os itens do pedido?')) return;
    mudar(() => []);
    // the button just disappeared: keep the focus inside the bag
    achar('#sacola-titulo').focus({ preventScroll: true });
  });

  enviar.addEventListener('click', () => {
    // read again: the page may have stayed open past the end of a season
    const mensagem = mensagemDoPedido(carregar().sacola, dados, hoje());
    if (mensagem) window.open(enderecoDoWhatsApp(mensagem), '_blank', 'noopener,noreferrer');
    else desenhar();
  });

  // ---------- column or sheet ----------
  function acomodar() {
    if (desktop.matches && dialogo.open) dialogo.close();
    (desktop.matches ? coluna : dialogo).append(bloco);
  }

  ligarDialogo(dialogo);
  // "rota": closed because the address changed, nothing else to do
  dialogo.addEventListener('close', () => { if (dialogo.returnValue !== 'rota') aoFechar(); });
  desktop.addEventListener('change', acomodar);
  window.addEventListener('storage', ({ key }) => { if (key === CHAVE || key === null) desenhar(); });
  // a page left open overnight prices and blocks for the new day
  document.addEventListener('visibilitychange', () => { if (!document.hidden) desenhar(); });
  window.addEventListener('pageshow', ({ persisted }) => { if (persisted) desenhar(); });

  acomodar();
  desenhar();

  return {
    atualizar: desenhar,
    /** Opens the sheet; false on desktop, where the bag is always on screen. */
    abrir() {
      if (desktop.matches) return false;
      aberta = '';
      desenhar();
      dialogo.returnValue = '';
      if (!dialogo.open) dialogo.showModal();
      achar('.painel-corpo').scrollTop = 0;
      dialogo.scrollTop = 0; // short windows scroll the whole sheet
      // a notice written while the sheet was closed was never heard: write it again once it shows
      const pendente = anuncio.textContent;
      if (pendente) {
        anuncio.textContent = '';
        setTimeout(() => avisar(pendente), 150);
      }
      return true;
    },
    fechar() {
      if (dialogo.open) dialogo.close('rota');
    },
  };
}
