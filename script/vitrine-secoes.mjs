/** Builders of the menu: cards and category sections. Nothing here runs on import, so tests can read the result. */
import {
  formatarBRL, gruposPorSubcategoria, ilustracaoDaCategoria, ilustracaoDoProduto, notaDoCartao, precoDoCartao,
} from './vitrine-regras.mjs';
import { ID_KIT } from './kit.mjs';
import { el, ilustracao, semQuebra } from './vitrine-dom.mjs';

/** Kit items are not sold one by one: their cards open the kit builder. */
const idDoPainel = (produto) => (produto.categoria === ID_KIT ? ID_KIT : produto.id);

// widths the art is drawn at (css/vitrine.css), for the browser to pick a file
const LARGURA_NO_CARTAO = '(max-width: 699.98px) calc(50vw - 38px), 300px';
const LARGURA_NO_DESTAQUE = '(max-width: 699.98px) 124px, 300px';
const LARGURA_NA_ABERTURA = '(max-width: 413px) calc(44vw - 14px), (max-width: 1099.98px) 168px, 232px';
const LARGURA_NO_NATAL = '(max-width: 1099.98px) 240px, 300px';

export function cartao(produto, {
  titulo = 'h3', classe = '', nota = notaDoCartao(produto),
  largura = classe === 'destaque' ? LARGURA_NO_DESTAQUE : LARGURA_NO_CARTAO,
} = {}) {
  const nome = el('button', {
    type: 'button', class: 'abrir', 'aria-haspopup': 'dialog', 'data-id': idDoPainel(produto),
  }, produto.nome);
  const texto = el('div', { class: 'texto' },
    el(titulo, { class: 'nome' }, nome),
    el('p', { class: 'desc' }, produto.descricaoCurta),
    el('p', { class: 'preco' }, semQuebra(precoDoCartao(produto))),
  );
  if (nota) texto.append(el('p', { class: 'nota' }, semQuebra(nota)));
  // only the products painted on their own have a picture; the other cards are text
  const arte = ilustracaoDoProduto(produto);
  return el('li', { class: `card ${classe}`.trim(), 'data-cat': produto.categoria, 'data-id': produto.id },
    ...(arte ? [ilustracao(arte, largura)] : []), texto);
}

export const grade = (cartoes, classe = 'grade') => el('ul', { class: classe, role: 'list' }, ...cartoes);

const dicaDoNatal = () => el('p', { class: 'dica' },
  el('span', { class: 'dica-toque' }, 'Toque'),
  el('span', { class: 'dica-clique' }, 'Clique'),
  ' num produto para escolher sabor e tamanho.',
);

/** Opening of a catalog category: its title and its watercolor. */
const topo = (categoria) => el('div', { class: 'secao-topo' },
  el('h2', {}, categoria.titulo),
  ilustracao(ilustracaoDaCategoria(categoria), LARGURA_NA_ABERTURA));

function secaoComum(categoria, produtos) {
  const cartoes = produtos.map((p) => cartao(p, { classe: p.id === categoria.cardDestaque ? 'destaque' : '' }));
  return [topo(categoria), grade(cartoes)];
}

/** Fresh copy of a text block kept in index.html. */
export const modelo = (id) => document.getElementById(id).content.cloneNode(true);

function secaoSazonal(categoria, produtos) {
  const grupos = gruposPorSubcategoria(produtos).flatMap(([nome, grupo], i) => [
    el('h2', {}, nome),
    ...(i === 0 ? [dicaDoNatal()] : []),
    grade(grupo.map((p) => cartao(p))),
  ]);
  const abertura = ilustracao(ilustracaoDaCategoria(categoria), LARGURA_NO_NATAL, 'arte-natal');
  return [abertura, modelo('natal-intro'), ...grupos, modelo('natal-pendente')];
}

function secaoKit(categoria, produtos) {
  const total = produtos.reduce((soma, p) => soma + p.preco, 0);
  const resumo = el('div', { class: 'kit-resumo' },
    el('h3', {}, 'Kit Festa personalizado'),
    el('p', { class: 'regra' }, categoria.regra),
    el('p', { class: 'itens' }, produtos.map((p) => p.nome).join(' · ')),
    el('p', { class: 'preco' }, semQuebra(`Com os ${produtos.length} itens: ${formatarBRL(total)} por kit`)),
    el('button', { type: 'button', class: 'botao montar-kit', 'aria-haspopup': 'dialog', 'data-id': ID_KIT }, 'Montar meu kit'),
  );
  // on phones the kit items are horizontal cards with a thumbnail, like the featured one
  const cartoes = produtos.map((p) => cartao(p, { titulo: 'h4', nota: '', largura: LARGURA_NO_DESTAQUE }));
  return [
    topo(categoria),
    el('p', { class: 'chamada' }, categoria.texto),
    resumo,
    el('h3', { class: 'subtitulo' }, 'O que pode entrar no kit'),
    grade(cartoes, 'grade grade-kit'),
  ];
}

export function secao(categoria, produtos) {
  const conteudo = categoria.temporada ? secaoSazonal(categoria, produtos)
    : categoria.id === ID_KIT ? secaoKit(categoria, produtos)
      : secaoComum(categoria, produtos);
  return el('section', { id: categoria.ancora, class: 'secao', 'data-cat': categoria.id }, ...conteudo);
}
