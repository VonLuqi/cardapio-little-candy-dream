/**
 * Single-page menu: renders tabs, sections and cards from data/produtos.json.
 * Regular categories form one scrolling catalog (tabs are anchors); a seasonal
 * category (Natal) is its own view, with the night sky as header.
 * #p/<id> opens the product panel (or the kit builder) over the page; #sacola opens the bag sheet on
 * small screens; the search filters the visible categories.
 */
import {
  abaInicial, abasDoDia, buscar, buscaDeTeste, buscaSemId, hojeISO, normalizar, painelDoEndereco, produtosDa,
} from './vitrine-regras.mjs';
import { criarPainel } from './vitrine-painel.mjs';
import { criarSacola } from './sacola-painel.mjs';
import { guardarNaSacola } from './sacola.mjs';
import { ID_KIT, kitDo } from './kit.mjs';
import { bloqueioDaTemporada } from './pedido.mjs';
import { el } from './vitrine-dom.mjs';
import { cartao, grade, modelo, secao } from './vitrine-secoes.mjs';
import { abrirCategoria, cascata, voarAteSacola } from './movimento.mjs';

const barra = document.querySelector('.abas');
const vitrine = document.getElementById('vitrine');
const ceu = document.querySelector('.ceu');
const formulario = document.querySelector('.busca');
const campo = formulario.querySelector('input');
const botaoLimpar = formulario.querySelector('.busca-limpar');

// drop a leftover "?id=" before anything reads or rewrites the address
const endereco = new URL(location.href);
endereco.search = buscaSemId(endereco.search);
history.replaceState(history.state, '', endereco);

const hojeAgora = () => hojeISO(new Date(), buscaDeTeste(location.hostname, location.search));

let relogioDoAviso;
/** Screen readers speak it only when written after the modal panel is gone, into a region already exposed. */
function avisar(texto) {
  const aviso = document.querySelector('.aviso-sacola');
  const sumir = () => {
    aviso.classList.remove('visivel');
    // emptied after the fade, so that old text is not found by someone reading the page
    relogioDoAviso = setTimeout(() => { aviso.textContent = ''; }, 300);
  };
  clearTimeout(relogioDoAviso);
  aviso.textContent = '';
  relogioDoAviso = setTimeout(() => {
    aviso.textContent = texto;
    aviso.classList.add('visivel');
    relogioDoAviso = setTimeout(sumir, 4000);
  }, 300);
}

function iniciar(dados) {
  const hoje = hojeAgora();
  const abas = abasDoDia(dados.categorias, hoje);

  const links = abas.map((c) => {
    const link = el('a', { href: `#${c.ancora}`, 'data-ancora': c.ancora }, el('span', {}, c.aba));
    if (c.temporada) link.classList.add('aba-sazonal');
    if (c.id === 'zero-acucar') link.setAttribute('aria-label', 'Zero Açúcar');
    return link;
  });
  barra.replaceChildren(...links);

  const resultados = el('div', { class: 'resultados' });
  resultados.hidden = true;
  const contagem = el('p', { class: 'contagem', role: 'status' });
  vitrine.replaceChildren(contagem, resultados, ...abas.map((c) => secao(c, produtosDa(dados, c.id))));
  cascata(vitrine);

  const sazonal = abas.find((c) => c.temporada);
  if (sazonal) {
    ceu.querySelector('h2').textContent = sazonal.titulo;
    ceu.querySelector('p').textContent = sazonal.descricao;
  }

  let atual = null; // active tab
  const modoSazonal = () => document.body.dataset.vista === 'sazonal';
  const procurando = () => !resultados.hidden;

  function marcar(categoria) {
    if (categoria === atual) return;
    atual = categoria;
    for (const link of links) {
      const ativo = link.dataset.ancora === categoria.ancora;
      if (ativo) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
      // keeps the active tab inside the sideways-scrolling bar without moving the page
      if (ativo) {
        const sobra = link.offsetLeft - (barra.clientWidth - link.offsetWidth) / 2;
        barra.scrollLeft = Math.max(0, sobra);
      }
    }
  }

  /** Sections of the current view are visible, unless search results replace them. */
  function alternarSecoes() {
    for (const c of abas) {
      document.getElementById(c.ancora).hidden = procurando() || Boolean(c.temporada) !== modoSazonal();
    }
  }

  // ---------- search ----------
  function pesquisar() {
    const termo = campo.value;
    botaoLimpar.hidden = !termo;
    resultados.hidden = !normalizar(termo);
    alternarSecoes();
    if (!procurando()) {
      contagem.textContent = '';
      resultados.replaceChildren();
      acompanharRolagem();
      return;
    }
    const grupos = buscar(dados, modoSazonal() ? [sazonal] : abas, termo);
    const quantos = grupos.reduce((soma, g) => soma + g.produtos.length, 0);
    // the live region stays in the page: one inserted already filled is not spoken everywhere
    contagem.textContent = quantos === 1 ? '1 resultado' : quantos ? `${quantos} resultados` : 'Nenhum doce encontrado';
    contagem.classList.toggle('so-leitor', !quantos); // with nothing found, the notice below is what is seen
    resultados.replaceChildren(...(quantos
      ? grupos.map(({ categoria, produtos }) => el('section', { class: 'secao' },
        el('h2', {}, categoria.titulo), grade(produtos.map((p) => cartao(p)))))
      : [el('div', { class: 'vazio' },
        el('p', {}, `Nenhum doce encontrado para “${termo.trim()}”.`),
        el('button', { type: 'button', class: 'link' }, 'Limpar busca'))]));
    // typing from the pinned search field far down the page: bring the results into view
    if (vitrine.getBoundingClientRect().top < 0) vitrine.scrollIntoView();
  }

  function limparBusca() {
    if (!campo.value) return;
    campo.value = '';
    pesquisar();
  }

  campo.addEventListener('input', pesquisar);
  formulario.addEventListener('submit', (e) => { e.preventDefault(); campo.blur(); });
  campo.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    limparBusca();
  });
  botaoLimpar.addEventListener('click', () => { limparBusca(); campo.focus(); });
  resultados.addEventListener('click', (e) => {
    if (!e.target.closest('.link')) return;
    limparBusca();
    campo.focus();
  });
  barra.addEventListener('click', (e) => { if (e.target.closest('a')) limparBusca(); });

  // ---------- views ----------
  function mostrar(categoria) {
    const vista = categoria.temporada ? 'sazonal' : 'catalogo';
    if (document.body.dataset.vista !== vista) {
      document.body.dataset.vista = vista;
      limparBusca();
    }
    ceu.hidden = !modoSazonal();
    campo.placeholder = modoSazonal() ? 'Buscar no Natal…' : 'Buscar um doce…';
    campo.setAttribute('aria-label', campo.placeholder.replace('…', ''));
    alternarSecoes();
    marcar(categoria);
    abrirCategoria(categoria);
  }

  function irPara(categoria) {
    limparBusca();
    mostrar(categoria);
    if (categoria.temporada) window.scrollTo(0, 0);
    else document.getElementById(categoria.ancora).scrollIntoView();
    marcar(categoria);
  }

  /** Scroll spy of the catalog: the last section whose top passed under the tab bar. */
  function acompanharRolagem() {
    if (modoSazonal() || procurando()) return;
    const comuns = abas.filter((c) => !c.temporada);
    const limite = barra.getBoundingClientRect().bottom + 32;
    const noFim = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    // at the very end the last sections cannot reach the bar: keep the requested one if it is on screen
    if (noFim && window.scrollY > 0) {
      const pedida = comuns.find((c) => `#${c.ancora}` === location.hash);
      const naTela = pedida && document.getElementById(pedida.ancora).getBoundingClientRect().top < window.innerHeight;
      marcar(naTela ? pedida : comuns.at(-1));
      return;
    }
    const passadas = comuns.filter((c) => document.getElementById(c.ancora).getBoundingClientRect().top <= limite);
    marcar(passadas.at(-1) ?? comuns[0]);
  }

  // ---------- product panel ----------
  const categoriaDe = (produto) => abas.find((c) => c.id === produto.categoria);

  const kit = kitDo(dados);
  const noEndereco = (hash) => painelDoEndereco(hash, dados.produtos);

  // ---------- return place ----------
  // Going back one history entry may make the browser jump to that entry's anchor and drop the focus,
  // so the page remembers where it was left for a panel or the bag.
  let volta = null; // { abridor, y, largura }
  const barraDaSacola = document.querySelector('.sacola-barra');

  /** Button of a product (or of the kit) on screen in the current view. */
  const botaoDe = (id) => vitrine.querySelector(`.secao:not([hidden]) button[data-id="${CSS.escape(id)}"]`);

  function lembrar(abridor) {
    volta = { abridor, y: window.scrollY, largura: window.innerWidth };
    // on "back" the browser would scroll this entry to its anchor: the page restores the place itself
    history.scrollRestoration = 'manual';
  }

  function voltarDaJanela() {
    if (!volta) {
      // page reloaded with the window open: there is no opener to return to
      history.scrollRestoration = 'auto';
      vitrine.focus({ preventScroll: true });
      return;
    }
    const { abridor, y, largura } = volta;
    volta = null;
    // after a change of width (sheet closed by turning into desktop) the old position means nothing
    if (largura === window.innerWidth) window.scrollTo(0, y);
    history.scrollRestoration = 'auto';
    // the opener may be gone: the bag bar of an emptied bag
    (abridor?.getClientRects().length ? abridor : vitrine).focus({ preventScroll: true });
  }

  /** What can open a panel today: the kit builder, or a product of a visible category. */
  const produtoDoPainel = (id) => (id === ID_KIT ? kit : dados.produtos.find(
    (p) => p.id === id && p.disponivel !== false && p.categoria !== ID_KIT && categoriaDe(p),
  ));

  const sacola = criarSacola({
    dados,
    hoje: hojeAgora,
    aoFechar() {
      if (history.state?.sacola) {
        history.back();
        return;
      }
      history.replaceState(null, '', `${location.search}#${atual.ancora}`);
      vitrine.focus({ preventScroll: true }); // opened by a direct link: nothing to return to
    },
  });

  barraDaSacola.addEventListener('click', () => {
    lembrar(barraDaSacola);
    history.pushState({ sacola: true }, '', '#sacola');
    sacola.abrir();
  });

  // a link to a text block (footer, skip link) keeps the place in the entry left behind, for "back";
  // a tab drops it, because "back" to that entry then means its section again
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (!link || link.hash === location.hash) return;
    const lugar = barra.contains(link) ? null : { y: window.scrollY, ancora: atual.ancora };
    history.replaceState({ lugar }, '');
  });

  const painel = criarPainel({
    dialogo: document.querySelector('.painel'),
    alergenos: dados.meta.observacaoGeral,
    bloqueio: (produto) => bloqueioDaTemporada(dados.categorias, produto, hojeAgora()),
    aoAdicionar(item) {
      const salvo = guardarNaSacola(item);
      if (salvo) {
        voarAteSacola(item.id, sacola.atualizar);
        avisar(`Adicionado à sacola: ${item.nome}.`);
      }
      return salvo;
    },
    aoFechar(produto) {
      // opened from the page: go back one entry; opened by a direct link: just fix the address
      if (history.state?.painel) {
        history.back();
        return;
      }
      history.replaceState(null, '', `${location.search}#${categoriaDe(produto).ancora}`);
      const botao = botaoDe(produto.id);
      if (!botao) return;
      const cartaoDele = botao.closest('.card') ?? botao;
      const { top, bottom } = cartaoDele.getBoundingClientRect();
      // a card low in the list is off screen after a direct link
      if (top < barra.getBoundingClientRect().bottom || bottom > window.innerHeight) cartaoDele.scrollIntoView({ block: 'center' });
      botao.focus({ preventScroll: true });
    },
  });

  vitrine.addEventListener('click', (e) => {
    const botao = e.target.closest('button[data-id]');
    if (!botao) return;
    const produto = produtoDoPainel(botao.dataset.id);
    lembrar(botao);
    history.pushState({ painel: produto.id }, '', `#p/${produto.id}`);
    // a kit item card starts the builder with that item marked ("Montar meu kit" has no card)
    painel.abrir(produto, botao.closest('.card')?.dataset.id);
  });

  /** Opens the panel the address asks for, over the view of its category. */
  function abrirDoEndereco({ id, tocado }) {
    const produto = produtoDoPainel(id);
    if (!produto) {
      painel.fechar();
      const padrao = abaInicial(abas, '', hoje);
      history.replaceState(null, '', `${location.search}#${padrao.ancora}`);
      mostrar(padrao);
      return;
    }
    const categoria = categoriaDe(produto);
    // a direct link shows the view of the product; "forward" to a panel opened from the page leaves the
    // page behind as it was (it may be showing search results)
    const outraVista = Boolean(atual?.temporada) !== Boolean(categoria.temporada);
    if (!atual || (outraVista && !history.state?.painel)) irPara(categoria);
    painel.abrir(produto, tocado);
  }

  window.addEventListener('scroll', acompanharRolagem, { passive: true });
  window.addEventListener('hashchange', ({ oldURL }) => {
    if (location.hash === '#sacola') {
      lembrar(barraDaSacola);
      painel.fechar();
      // on desktop the bag is already on screen: keep the address of the view
      if (!sacola.abrir()) history.replaceState(null, '', `${location.search}#${atual.ancora}`);
      return;
    }
    sacola.fechar();
    const pedidoDePainel = noEndereco(location.hash);
    if (pedidoDePainel) {
      lembrar(botaoDe(pedidoDePainel.id));
      abrirDoEndereco(pedidoDePainel);
      return;
    }
    painel.fechar();
    // leaving a panel or the bag (back button): the page behind stays exactly where it was
    const anterior = new URL(oldURL).hash;
    if (anterior === '#sacola' || noEndereco(anterior) !== null) {
      voltarDaJanela();
      return;
    }
    // "back" from a text block: the place kept in the entry
    const lugar = history.state?.lugar;
    if (lugar) {
      const aba = abas.find((c) => c.ancora === lugar.ancora);
      // the season of that place may have ended before a reload: show the first tab instead
      if (!aba) {
        irPara(abas[0]);
        return;
      }
      mostrar(aba);
      window.scrollTo(0, lugar.y);
      return;
    }
    // unknown anchors (skip link, hidden season) keep the current view
    const pedida = abas.find((c) => `#${c.ancora}` === location.hash);
    if (pedida) irPara(pedida);
    else if (!location.hash) irPara(abaInicial(abas, '', hoje));
  });

  const pedidoInicial = noEndereco(location.hash);
  if (pedidoInicial) {
    abrirDoEndereco(pedidoInicial);
  } else {
    const primeira = abaInicial(abas, location.hash, hoje);
    if (location.hash === `#${primeira.ancora}`) irPara(primeira);
    else mostrar(primeira);
    // direct link to a text block: the cards rendered above it moved it down
    if (['#sobre', '#como-encomendar'].includes(location.hash)) document.querySelector(location.hash).scrollIntoView();
    // direct link to the bag: on desktop it is already on screen
    if (location.hash === '#sacola' && !sacola.abrir()) {
      history.replaceState(null, '', `${location.search}#${primeira.ancora}`);
    }
  }
  formulario.hidden = false;
  // only art already on the first screen is fetched ahead (none on a link to a text block further down)
  const naTela = [...vitrine.querySelectorAll('img.arte')].find((img) => {
    const { top, bottom, height } = img.getBoundingClientRect();
    return height > 0 && bottom > 0 && top < window.innerHeight;
  });
  if (naTela) {
    naTela.loading = 'eager';
    naTela.fetchPriority = 'high';
  }
}

try {
  const resposta = await fetch('data/produtos.json');
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
  iniciar(await resposta.json());
} catch (erro) {
  console.error(erro);
  vitrine.replaceChildren(modelo('aviso-erro'));
}
