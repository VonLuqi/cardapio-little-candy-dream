/**
 * Product panel: bottom sheet on small screens, centred dialog on desktop (native <dialog>, which
 * brings the focus trap, Esc and the veil). The caller owns the address and history.
 */
import {
  distribuiPorSabor, escolhaInicial, escolhaPendente, formatarBRL, orcar, PASSO_SABOR,
} from './vitrine-regras.mjs';
import { montarItem } from './sacola.mjs';
import { arte, el, icone, semQuebra } from './vitrine-dom.mjs';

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

/** Radio or checkbox drawn as a chip. */
function chip(tipo, nome, valor, rotulo, dados = {}) {
  const entrada = el('input', { type: tipo, name: nome, value: valor });
  for (const [chave, v] of Object.entries(dados)) entrada.dataset[chave] = v;
  return el('label', { class: 'chip' }, entrada,
    el('span', { class: 'chip-corpo' }, icone('check', 16), el('span', { class: 'chip-texto' }, semQuebra(rotulo))));
}

function grupoDeChips(titulo, ajuda, chips) {
  const campo = el('fieldset', { class: 'campo' }, el('legend', {}, titulo));
  if (ajuda) campo.append(el('p', { class: 'ajuda' }, ajuda));
  campo.append(el('div', { class: 'chips' }, ...chips));
  return campo;
}

function passo(alvo, rotulo, valor) {
  const botao = (sentido, nomeDoIcone, verbo) => el('button', {
    type: 'button', class: 'redondo', 'data-alvo': alvo, 'data-sentido': sentido, 'aria-label': `${verbo} ${rotulo}`,
  }, icone(nomeDoIcone));
  return el('div', { class: 'passo', 'data-linha': alvo },
    el('span', { class: 'passo-rotulo' }, rotulo),
    botao(-1, 'menos', 'Diminuir'),
    el('output', { 'aria-label': rotulo }, String(valor)),
    botao(1, 'mais', 'Aumentar'));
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
      produto.sabores.map((s) => chip(tipo, 'sabor', s, s)),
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

/**
 * @param dialogo      the <dialog class="painel"> of the page
 * @param alergenos    general allergen notice
 * @param aoAdicionar  (item, produto) => boolean, false keeps the panel open with an error
 * @param aoFechar     called when the customer closed the panel (X, Esc, veil, after adding)
 */
export function criarPainel({ dialogo, alergenos, aoAdicionar, aoFechar }) {
  const titulo = dialogo.querySelector('#painel-titulo');
  const corpo = dialogo.querySelector('.painel-corpo');
  const avisoCento = dialogo.querySelector('.aviso-cento');
  const avisoErro = dialogo.querySelector('.painel-erro');
  const botao = dialogo.querySelector('.botao');
  dialogo.querySelector('.alergenos span').textContent = alergenos;

  let produto = null;
  let escolha = null;

  function atualizar() {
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
    avisoCento.hidden = !centoAplicado;
    if (centoAplicado) {
      avisoCento.querySelector('span').textContent =
        semQuebra(`${quantidade} unidades por ${formatarBRL(total)} em vez de ${formatarBRL(semCento)}`);
    }

    const pendente = escolhaPendente(produto, escolha);
    botao.disabled = Boolean(pendente);
    botao.textContent = pendente || textoDoBotao(produto, escolha);
    avisoErro.hidden = true;
  }

  corpo.addEventListener('change', ({ target }) => {
    const { name, value, checked } = target;
    if (name === 'tamanho') escolha.tamanho = Number(value);
    else if (name === 'distribuicao') {
      if (checked) escolha.distribuicao[value] = PASSO_SABOR;
      else delete escolha.distribuicao[value];
    } else if (name === 'sabor') {
      escolha.sabores = [...corpo.querySelectorAll('input[name="sabor"]:checked')].map((i) => i.value);
    } else if (name.startsWith('sub-')) escolha.subOpcoes[target.dataset.sabor] = value;
    else if (name.startsWith('grupo-')) escolha.grupos[target.dataset.grupo].opcao = value;
    else return;
    atualizar();
  });

  corpo.addEventListener('input', ({ target }) => {
    if (!target.classList.contains('outro')) return;
    escolha.grupos[target.dataset.grupo].texto = target.value;
    atualizar();
  });

  corpo.addEventListener('click', ({ target }) => {
    const passoClicado = target.closest('[data-sentido]');
    if (!passoClicado || passoClicado.getAttribute('aria-disabled') === 'true') return;
    const { alvo } = passoClicado.dataset;
    const sentido = Number(passoClicado.dataset.sentido);
    if (distribuiPorSabor(produto)) escolha.distribuicao[alvo] += sentido * PASSO_SABOR;
    else escolha.quantidade += sentido;
    atualizar();
  });

  botao.addEventListener('click', () => {
    if (escolhaPendente(produto, escolha)) return;
    if (aoAdicionar(montarItem(produto, escolha), produto)) dialogo.close();
    else avisoErro.hidden = false;
  });

  dialogo.querySelector('.painel-fechar').addEventListener('click', () => dialogo.close());

  // the modal dialog already blocks the page; this also keeps Tab from leaving for the browser bar
  dialogo.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const alvos = [...dialogo.querySelectorAll('button:not(:disabled), input, summary')]
      .filter((no) => no.getClientRects().length);
    const [primeiro, ultimo] = [alvos[0], alvos.at(-1)];
    if (document.activeElement !== (e.shiftKey ? primeiro : ultimo)) return;
    e.preventDefault();
    (e.shiftKey ? ultimo : primeiro).focus();
  });

  // a click on the veil targets the dialog itself; ignore drags that started inside the panel
  let comecouNoVeu = false;
  dialogo.addEventListener('pointerdown', (e) => { comecouNoVeu = e.target === dialogo; });
  dialogo.addEventListener('click', (e) => { if (comecouNoVeu && e.target === dialogo) dialogo.close(); });

  // "rota": closed because the address changed, nothing else to do
  dialogo.addEventListener('close', () => { if (dialogo.returnValue !== 'rota') aoFechar(produto); });

  return {
    abrir(novo) {
      if (dialogo.open && novo === produto) return;
      produto = novo;
      escolha = escolhaInicial(produto);
      dialogo.dataset.cat = produto.categoria;
      titulo.textContent = produto.nome;
      const preco = linhaDePreco(produto);
      corpo.replaceChildren(
        arte('painel-arte-corpo'),
        el('p', { class: 'painel-desc' }, produto.descricaoCurta),
        ...(produto.obs ? [el('p', { class: produto.obsDestaque ? 'painel-obs destaque' : 'painel-obs' }, semQuebra(produto.obs))] : []),
        ...(preco ? [el('p', { class: 'preco' }, semQuebra(preco))] : []),
        ...controles(produto, escolha),
        sobre(produto),
      );
      atualizar();
      dialogo.returnValue = '';
      if (!dialogo.open) dialogo.showModal();
      corpo.scrollTop = 0;
    },
    fechar() {
      if (dialogo.open) dialogo.close('rota');
    },
  };
}
