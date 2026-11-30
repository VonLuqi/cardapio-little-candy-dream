/**
 * Motion of the menu (table "Animações da vitrine"). Timings that CSS plays are in css/movimento.css;
 * here are the ones that need the page: cards entering as they appear, the sliding tab indicator, the
 * header turning into a bar, the sweet flying to the bag and dragging a sheet down to close it.
 * With "less motion" every change is direct.
 *
 * Contract with the 3D strawberry: `lc:abertura` is dispatched on `document` whenever an opening
 * plays, `detail.categoria` being null for the page itself and the anchor for a category.
 */
import { criarAbertura } from './natal-abertura.mjs';

export const TEMPOS = Object.freeze({
  abertura: 600, lista: 320, cascata: 40, abas: 280, adicionar: 520, voo: 360, pulo: 160, painel: 300,
});
/** Spring of the tab indicator: passes the target a little and settles. */
export const MOLA = 'cubic-bezier(0.34, 1.4, 0.64, 1)';
export const ALTURA_DO_TOPO = 40;
const FOLHA = '(max-width: 1099.98px)'; // below this the panel and the bag are bottom sheets

/** 0 = full header, 1 = small bar. It follows the scroll; with less motion it only switches. */
export function progressoDoTopo(y, inicio, fim, reduzido) {
  if (reduzido) return y >= fim ? 1 : 0;
  return Math.min(1, Math.max(0, (y - inicio) / Math.max(1, fim - inicio)));
}

/** A drag closes the sheet when long enough, or short and quick. Speed in px/ms, downwards. */
export const arrastoFecha = (distancia, velocidade, altura) => distancia > Math.min(120, altura / 4)
  || (velocidade > 0.5 && distancia > 24);

/** Highest point of the flight to the bag: above both ends, never above the screen. */
export const topoDoArco = (y0, y1) => Math.max(8, Math.min(y0, y1) - 90);

const naPagina = typeof document !== 'undefined';
const preferencia = naPagina ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const reduzido = () => Boolean(preferencia?.matches);

function anunciarAbertura(categoria) {
  if (!reduzido()) document.dispatchEvent(new CustomEvent('lc:abertura', { detail: { categoria } }));
}

// ---------- list: cards further down come in as they appear on screen ----------
export function cascata(raiz) {
  if (reduzido() || !('IntersectionObserver' in window)) return;
  const observador = new IntersectionObserver((entradas) => {
    entradas.filter((e) => e.isIntersecting).forEach(({ target }, ordem) => {
      observador.unobserve(target);
      target.style.setProperty('--lc-ordem', ordem);
      target.classList.replace('lc-espera', 'lc-entra');
      // without the class the card does not replay when its section is hidden and shown again
      target.addEventListener('animationend', () => target.classList.remove('lc-entra'), { once: true });
    });
  });
  // next frame: the first view is laid out and scrolled, and not painted yet
  requestAnimationFrame(() => {
    for (const cartao of raiz.querySelectorAll('.secao .card')) {
      const { top, height } = cartao.getBoundingClientRect();
      // the first screen (and what is above it) is painted as it is; hidden views have no height
      if (height && top < window.innerHeight) continue;
      cartao.classList.add('lc-espera');
      observador.observe(cartao);
    }
  });
}

// ---------- tabs: one indicator slides to the chosen tab ----------
function indicadorDasAbas(barra) {
  const pilula = document.createElement('span');
  pilula.className = 'lc-pilula';
  pilula.setAttribute('aria-hidden', 'true');
  let anterior = null;

  function mover(deslizar) {
    const link = barra.querySelector('a[aria-current]');
    const alvo = link?.querySelector('span');
    pilula.hidden = !alvo?.offsetWidth;
    if (pilula.hidden) return;
    const novo = {
      x: link.offsetLeft + alvo.offsetLeft, y: link.offsetTop + alvo.offsetTop, w: alvo.offsetWidth, h: alvo.offsetHeight,
    };
    const lugar = `translate(${novo.x}px, ${novo.y}px)`;
    Object.assign(pilula.style, { width: `${novo.w}px`, height: `${novo.h}px`, transform: lugar });
    pilula.classList.toggle('lc-pilula-natal', link.classList.contains('aba-sazonal'));
    if (deslizar && anterior && anterior.x !== novo.x && !reduzido()) {
      pilula.animate([
        { transform: `translate(${anterior.x}px, ${novo.y}px) scaleX(${anterior.w / novo.w})` },
        { transform: `${lugar} scaleX(1)` },
      ], { duration: TEMPOS.abas, easing: MOLA });
    }
    anterior = novo;
  }

  const tamanhos = new ResizeObserver(() => mover(false));
  tamanhos.observe(barra);
  new MutationObserver(() => {
    if (!barra.contains(pilula)) {
      if (!barra.querySelector('a')) return;
      barra.classList.add('lc-indicador');
      barra.append(pilula);
      for (const alvo of barra.querySelectorAll('a span')) tamanhos.observe(alvo);
    }
    mover(true);
  }).observe(barra, { subtree: true, childList: true, attributeFilter: ['aria-current'] });
}

// ---------- header: shrinks with the scroll and becomes a bar with the small logo ----------
function barraDoTopo() {
  const abertura = document.querySelector('.abertura');
  const ceu = document.querySelector('.ceu');
  const topo = document.createElement('div');
  topo.className = 'lc-topo';
  topo.setAttribute('aria-hidden', 'true');
  const logo = abertura.querySelector('.logo').cloneNode();
  logo.className = 'lc-topo-logo';
  const nome = document.createElement('span');
  nome.textContent = abertura.querySelector('h1').textContent;
  topo.append(logo, nome);
  document.body.append(topo);
  document.documentElement.classList.add('lc-com-topo');

  function atualizar() {
    // on the wide Natal view the header is out of sight and the sky is what scrolls away
    const bloco = abertura.offsetHeight > 1 ? abertura : ceu;
    const fim = bloco.getBoundingClientRect().bottom + window.scrollY - ALTURA_DO_TOPO;
    const progresso = progressoDoTopo(window.scrollY, Math.max(0, fim - 120), Math.max(1, fim), reduzido());
    document.documentElement.style.setProperty('--lc-topo', progresso.toFixed(3));
    topo.classList.toggle('visivel', progresso > 0);
  }

  window.addEventListener('scroll', atualizar, { passive: true });
  window.addEventListener('resize', atualizar);
  atualizar();
  return atualizar;
}

// ---------- add: the sweet flies in an arc to the bag, which hops ----------
const naTela = (no) => {
  if (!no) return null;
  const caixa = no.getBoundingClientRect();
  return caixa.width && caixa.bottom > 0 && caixa.top < window.innerHeight ? { no, caixa } : null;
};

const alvoDaSacola = () => naTela(document.querySelector('.sacola-barra:not([hidden])'))
  ?? naTela(document.querySelector('.sacola-lateral .painel-topo'));

/**
 * Called while the panel is still open. `atualizar` redraws the bag: when the sweet lands, or right
 * away when there is nothing to fly to yet (empty bag) or the customer asked for less motion.
 */
export function voarAteSacola(id, atualizar) {
  const painel = document.querySelector('dialog.painel[open]');
  let alvo = alvoDaSacola();
  if (!alvo) {
    atualizar();
    alvo = alvoDaSacola();
  }
  const origem = painel && ([...painel.querySelectorAll('.painel-corpo .arte, .painel-arte-lado')].map(naTela).find(Boolean)
    ?? naTela(painel.querySelector('.botao')));
  if (reduzido() || !alvo || !origem) {
    atualizar();
    return;
  }

  const pintura = document.querySelector(`#vitrine .card[data-id="${CSS.escape(id)}"] img.arte`);
  const doce = pintura ? pintura.cloneNode() : document.createElement('div');
  doce.className = 'arte';
  doce.removeAttribute('loading');
  doce.setAttribute('aria-hidden', 'true');
  if (pintura) doce.alt = '';
  const voo = document.createElement('div');
  voo.className = 'lc-doce';
  voo.setAttribute('aria-hidden', 'true');
  voo.append(doce);
  document.body.append(voo);

  const centro = ({ caixa }) => [
    caixa.left + caixa.width / 2 - voo.offsetWidth / 2, caixa.top + caixa.height / 2 - voo.offsetHeight / 2,
  ];
  const [x0, y0] = centro(origem);
  const [x1, y1] = centro(alvo);
  const tempo = { duration: TEMPOS.voo, fill: 'forwards' };
  // two channels with different easing draw the arc
  voo.animate([{ transform: `translateX(${x0}px)` }, { transform: `translateX(${x1}px)` }],
    { ...tempo, easing: 'cubic-bezier(0.45, 0, 0.55, 1)' });
  const subida = doce.animate([
    { transform: `translateY(${y0}px) scale(1)`, opacity: 1, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' },
    { transform: `translateY(${topoDoArco(y0, y1)}px) scale(0.85)`, opacity: 1, offset: 0.45, easing: 'cubic-bezier(0.32, 0, 0.67, 0)' },
    { transform: `translateY(${y1}px) scale(0.3)`, opacity: 0.4 },
  ], tempo);

  const pousar = () => {
    voo.remove();
    atualizar();
    alvoDaSacola()?.no.animate([
      { transform: 'translateY(0) scale(1)' },
      { transform: 'translateY(-8px) scale(1.04)', offset: 0.4 },
      { transform: 'translateY(1px) scale(0.98)', offset: 0.75 },
      { transform: 'translateY(0) scale(1)' },
    ], { duration: TEMPOS.pulo, easing: 'ease-out' });
  };
  subida.finished.then(pousar, pousar);
}

// ---------- panel: dragging the sheet down closes it ----------
function arrastarParaFechar() {
  const folha = matchMedia(FOLHA);
  let arrasto = null;

  document.addEventListener('pointerdown', (e) => {
    const pega = e.target.closest('dialog.painel :is(.painel-alca, .painel-topo)');
    if (!pega || e.target.closest('button') || !folha.matches || !e.isPrimary || e.button !== 0) return;
    const dialogo = pega.closest('dialog');
    arrasto = { dialogo, pega, id: e.pointerId, y: e.clientY, distancia: 0, ultimoY: e.clientY, quando: e.timeStamp, velocidade: 0 };
    pega.setPointerCapture(e.pointerId);
    dialogo.style.transition = 'none';
  });

  document.addEventListener('pointermove', (e) => {
    if (e.pointerId !== arrasto?.id) return;
    arrasto.distancia = Math.max(0, e.clientY - arrasto.y);
    arrasto.velocidade = (e.clientY - arrasto.ultimoY) / Math.max(1, e.timeStamp - arrasto.quando);
    arrasto.ultimoY = e.clientY;
    arrasto.quando = e.timeStamp;
    arrasto.dialogo.style.translate = `0 ${arrasto.distancia}px`;
  });

  function soltar(e) {
    if (e.pointerId !== arrasto?.id) return;
    const { dialogo, distancia, quando } = arrasto;
    // a finger that stopped before lifting has no speed left
    const velocidade = e.timeStamp - quando > 100 ? 0 : arrasto.velocidade;
    arrasto = null;
    const limpar = () => { dialogo.style.transition = ''; dialogo.style.translate = ''; };
    const fecha = e.type === 'pointerup' && arrastoFecha(distancia, velocidade, dialogo.offsetHeight);
    if (reduzido() || !distancia) {
      limpar();
      if (fecha) dialogo.close();
      return;
    }
    const saida = dialogo.animate([{ translate: `0 ${distancia}px` }, { translate: fecha ? '0 100%' : '0 0' }],
      { duration: TEMPOS.painel, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' });
    dialogo.style.translate = fecha ? '0 100%' : '';
    saida.finished.then(() => {
      if (fecha && dialogo.open) dialogo.close();
      saida.cancel();
      limpar();
    });
  }
  document.addEventListener('pointerup', soltar);
  document.addEventListener('pointercancel', soltar);
}

// ---------- page ----------
let natal = null;
let atualizarTopo = () => {};
let primeiraVista = true;

const fimDaAbertura = () => document.documentElement.classList.add('lc-aberta');

/** The menu is showing this category (page load, tab, link or "back"). */
export function abrirCategoria(categoria) {
  // the header rises only with the page: coming back from Natal does not replay it
  if (categoria.temporada) fimDaAbertura();
  natal?.mostrar(Boolean(categoria.temporada));
  // the first view is the opening of the page, announced below
  if (!primeiraVista) anunciarAbertura(categoria.ancora);
  primeiraVista = false;
  atualizarTopo();
}

if (naPagina) {
  document.querySelector('.lema').addEventListener('animationend', fimDaAbertura, { once: true });
  // after every module of the page had the chance to listen
  document.addEventListener('DOMContentLoaded', () => anunciarAbertura(null), { once: true });
  natal = criarAbertura(document.querySelector('.ceu'), reduzido);
  indicadorDasAbas(document.querySelector('.abas'));
  atualizarTopo = barraDoTopo();
  arrastarParaFechar();
  preferencia.addEventListener('change', () => { natal.redesenhar(); atualizarTopo(); });
}
