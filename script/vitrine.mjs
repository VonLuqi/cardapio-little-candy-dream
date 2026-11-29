/**
 * Single-page menu: renders tabs, sections and cards from data/produtos.json.
 * Regular categories form one scrolling catalog (tabs are anchors); a seasonal
 * category (Natal) is its own view, with the night sky as header.
 */
import {
  abaInicial, abasDoDia, formatarBRL, gruposPorSubcategoria, hojeISO,
  notaDoCartao, precoDoCartao, produtosDa,
} from './vitrine-regras.mjs';

const barra = document.querySelector('.abas');
const vitrine = document.getElementById('vitrine');
const ceu = document.querySelector('.ceu');

function el(tag, atributos = {}, ...filhos) {
  const no = document.createElement(tag);
  for (const [nome, valor] of Object.entries(atributos)) no.setAttribute(nome, valor);
  no.append(...filhos);
  return no;
}

/** Placeholder for the watercolor art of a later phase. */
const arte = () => el('div', { class: 'arte', 'aria-hidden': 'true' });

/** Narrow cards must never break between "R$" and the number. */
const semQuebra = (texto) => texto.replaceAll('R$ ', 'R$ ');

function cartao(produto, { titulo = 'h3', classe = '', nota = notaDoCartao(produto) } = {}) {
  const texto = el('div', { class: 'texto' },
    el(titulo, { class: 'nome' }, produto.nome),
    el('p', { class: 'desc' }, produto.descricaoCurta),
    el('p', { class: 'preco' }, semQuebra(precoDoCartao(produto))),
  );
  if (nota) texto.append(el('p', { class: 'nota' }, semQuebra(nota)));
  return el('li', { class: `card ${classe}`.trim(), 'data-cat': produto.categoria, 'data-id': produto.id }, arte(), texto);
}

const grade = (cartoes, classe = 'grade') => el('ul', { class: classe, role: 'list' }, ...cartoes);

function secaoComum(categoria, produtos) {
  const cartoes = produtos.map((p) => cartao(p, { classe: p.id === categoria.cardDestaque ? 'destaque' : '' }));
  return [el('h2', {}, categoria.titulo), grade(cartoes)];
}

function secaoKit(categoria, produtos) {
  const total = produtos.reduce((soma, p) => soma + p.preco, 0);
  const resumo = el('div', { class: 'kit-resumo' },
    arte(),
    el('h3', {}, 'Kit Festa personalizado'),
    el('p', { class: 'regra' }, categoria.regra),
    el('p', { class: 'itens' }, produtos.map((p) => p.nome).join(' · ')),
    el('p', { class: 'preco' }, semQuebra(`Com os ${produtos.length} itens: ${formatarBRL(total)} por kit`)),
  );
  const cartoes = produtos.map((p) => cartao(p, { titulo: 'h4', nota: '' }));
  return [
    el('h2', {}, categoria.titulo),
    el('p', { class: 'chamada' }, categoria.texto),
    resumo,
    el('h3', { class: 'subtitulo' }, 'O que pode entrar no kit'),
    grade(cartoes, 'grade grade-kit'),
  ];
}

function secao(categoria, produtos) {
  const conteudo = categoria.temporada
    ? gruposPorSubcategoria(produtos).flatMap(([nome, grupo]) => [el('h2', {}, nome), grade(grupo.map((p) => cartao(p)))])
    : categoria.id === 'kit-festa'
      ? secaoKit(categoria, produtos)
      : secaoComum(categoria, produtos);
  return el('section', { id: categoria.ancora, class: 'secao', 'data-cat': categoria.id }, ...conteudo);
}

function iniciar(dados) {
  const hoje = hojeISO(new Date(), location.search);
  const abas = abasDoDia(dados.categorias, hoje);

  const links = abas.map((c) => {
    const link = el('a', { href: `#${c.ancora}`, 'data-ancora': c.ancora }, el('span', {}, c.aba));
    if (c.temporada) link.classList.add('aba-sazonal');
    if (c.id === 'zero-acucar') link.setAttribute('aria-label', 'Zero Açúcar');
    return link;
  });
  barra.replaceChildren(...links);
  vitrine.replaceChildren(...abas.map((c) => secao(c, produtosDa(dados, c.id))));

  const sazonal = abas.find((c) => c.temporada);
  if (sazonal) {
    ceu.querySelector('h2').textContent = sazonal.titulo;
    ceu.querySelector('p').textContent = sazonal.descricao;
  }

  let atual = null;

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

  function mostrar(categoria) {
    const modoSazonal = Boolean(categoria.temporada);
    document.body.dataset.vista = modoSazonal ? 'sazonal' : 'catalogo';
    ceu.hidden = !modoSazonal;
    for (const c of abas) document.getElementById(c.ancora).hidden = Boolean(c.temporada) !== modoSazonal;
    marcar(categoria);
  }

  function irPara(categoria) {
    mostrar(categoria);
    if (categoria.temporada) window.scrollTo(0, 0);
    else document.getElementById(categoria.ancora).scrollIntoView();
    marcar(categoria);
  }

  /** Scroll spy of the catalog: the last section whose top passed under the tab bar. */
  function acompanharRolagem() {
    if (document.body.dataset.vista !== 'catalogo') return;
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

  window.addEventListener('scroll', acompanharRolagem, { passive: true });
  window.addEventListener('hashchange', () => {
    // unknown anchors (skip link, hidden season) keep the current view
    const pedida = abas.find((c) => `#${c.ancora}` === location.hash);
    if (pedida) irPara(pedida);
    else if (!location.hash) irPara(abaInicial(abas, '', hoje));
  });

  const primeira = abaInicial(abas, location.hash, hoje);
  if (location.hash === `#${primeira.ancora}`) irPara(primeira);
  else mostrar(primeira);
}

try {
  const resposta = await fetch('data/produtos.json');
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
  iniciar(await resposta.json());
} catch (erro) {
  console.error(erro);
  const aviso = document.getElementById('aviso-erro').content.cloneNode(true);
  vitrine.replaceChildren(aviso);
}
