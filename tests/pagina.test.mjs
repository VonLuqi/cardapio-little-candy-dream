// New page: everything served by the site itself, own icons, readable colors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const ler = (caminho) => readFileSync(new URL(caminho, raiz), 'utf8');
const html = ler('index.html');
const css = ['tokens', 'vitrine', 'painel', 'sacola', 'info', 'movimento'].map((n) => ler(`css/${n}.css`)).join('');
const scripts = [
  'vitrine', 'vitrine-regras', 'vitrine-dom', 'vitrine-secoes', 'vitrine-painel', 'sacola', 'sacola-painel', 'pedido', 'kit', 'kit-painel',
  'movimento', 'natal-abertura',
].map((n) => ler(`script/${n}.mjs`)).join('');

/** Every file the site serves (the license texts quote addresses but load nothing). */
const publicados = [
  'index.html', 'vercel.json', 'data/produtos.json', 'assets/icons.svg', 'assets/images/logo/LogoIMG.svg',
  ...['css', 'script'].flatMap((pasta) => readdirSync(new URL(`${pasta}/`, raiz)).map((n) => `${pasta}/${n}`)),
];
// the only addresses allowed: the shop contacts and the XML namespace of SVG
const PERMITIDOS = /^(https:\/\/(wa\.me\/5534984043941|www\.instagram\.com\/nessaconfeitariaartistica\/)|http:\/\/www\.w3\.org\/2000\/svg)/;

test('no shipped file points to a CDN or any other outside address', () => {
  assert.ok(publicados.length >= 17);
  for (const arquivo of publicados) {
    // the one address built in a script uses the shop number constant
    const conteudo = ler(arquivo).replaceAll('https://wa.me/${WHATSAPP_NUMERO}', '');
    for (const [url] of conteudo.matchAll(/(?:https?:)?\/\/[\w-]+(?:\.[\w-]+)+[^"'\s)]*/g)) assert.match(url, PERMITIDOS, `${arquivo}: ${url}`);
  }
});

test('only the new page and its files are left', () => {
  assert.deepEqual(readdirSync(raiz).filter((n) => n.endsWith('.html')), ['index.html']);
  assert.deepEqual(readdirSync(new URL('css/', raiz)).sort(), ['info.css', 'morango-3d.css', 'movimento.css', 'painel.css', 'sacola.css', 'tokens.css', 'vitrine.css']);
  assert.deepEqual(readdirSync(new URL('script/', raiz)).filter((n) => !n.endsWith('.mjs')), []);
});

test('index.html loads only files of the site', () => {
  const assets = [...html.matchAll(/<(?:link|script|img|source|use)\b[^>]*?(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(assets.length >= 6);
  for (const url of assets) {
    assert.doesNotMatch(url, /^(?:https?:)?\/\//, url);
    assert.ok(existsSync(new URL(url.split('#')[0], raiz)), `missing ${url}`);
  }
});

test('CSS points only to local files that exist', () => {
  const urls = [...css.matchAll(/url\(\s*['"]?([^'")]+)/g)].map((m) => m[1]);
  assert.equal(urls.length, 2);
  for (const url of urls) assert.ok(existsSync(new URL(url, new URL('css/', raiz))), url);
});

test('self-hosted fonts: woff2, preloaded, swap, with their OFL license', () => {
  for (const arquivo of ['fraunces-600-latin.woff2', 'figtree-400-700-latin.woff2']) {
    const bytes = readFileSync(new URL(`assets/fonts/${arquivo}`, raiz));
    assert.equal(bytes.subarray(0, 4).toString('latin1'), 'wOF2', arquivo);
    assert.match(html, new RegExp(`rel="preload" href="assets/fonts/${arquivo}" as="font" type="font/woff2" crossorigin`));
  }
  assert.equal(css.match(/font-display: swap/g).length, 2);
  for (const nome of ['Fraunces', 'Figtree']) assert.match(ler(`assets/fonts/OFL-${nome}.txt`), /SIL Open Font License/);
});

test('icon sprite has the 12 own icons', () => {
  const ids = [...ler('assets/icons.svg').matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ['busca', 'sacola', 'mais', 'menos', 'fechar', 'check', 'seta', 'conversa', 'retirada', 'entrega',
    'data', 'alergeno']);
});

test('every icon used by the page exists in the sprite', () => {
  const sprite = ler('assets/icons.svg');
  const usados = [...html.matchAll(/icons\.svg#([\w-]+)/g), ...scripts.matchAll(/icone\('([\w-]+)'/g), ...scripts.matchAll(/'(mais|menos)'/g)]
    .map((m) => m[1]);
  assert.ok(usados.length >= 6);
  for (const nome of usados) assert.ok(sprite.includes(`<symbol id="${nome}"`), nome);
});

test('panel is a labelled native dialog; search is a labelled search landmark', () => {
  assert.match(html, /<dialog class="painel" aria-labelledby="painel-titulo">/);
  assert.match(html, /<h2 id="painel-titulo">/);
  assert.match(html, /<form class="busca" role="search"/);
  assert.match(html, /<input type="search"[^>]*aria-label="[^"]+"/);
  assert.match(html, /<p class="aviso-sacola" role="status">/);
  assert.match(html, /<dialog class="painel folha-sacola" aria-labelledby="sacola-titulo">/);
  assert.match(html, /<h2 id="sacola-titulo" tabindex="-1">Sua sacola<\/h2>/);
  // the product panel is found as the first ".painel" of the page
  assert.ok(html.indexOf('<dialog class="painel" ') < html.indexOf('<dialog class="painel folha-sacola"'));
  // the four optional fields have visible labels
  for (const rotulo of ['Seu nome', 'Para quando?', 'Retirada ou entrega', 'Observações']) {
    assert.ok(html.includes(`${rotulo.replace('?', '?')} (opcional)</`), rotulo);
  }
  assert.equal(html.match(/<input type="radio" name="entrega"/g).length, 2);
});

test('page keeps PT-BR; tests and local analysis folders stay out of the deploy', () => {
  assert.match(html, /<html lang="pt-BR">/);
  for (const pasta of ['tests', 'graphify-out', '\\.code-review-graph']) assert.match(ler('.vercelignore'), new RegExp(`^${pasta}/$`, 'm'));
});

// ---------- contrast of the text pairs the page uses (WCAG 2.x) ----------
const tokens = Object.fromEntries([...ler('css/tokens.css').matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/gi)].map((m) => [m[1], m[2]]));

function luminancia(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a, b) {
  const [claro, escuro] = [luminancia(tokens[a]), luminancia(tokens[b])].sort((x, y) => y - x);
  return (claro + 0.05) / (escuro + 0.05);
}

const TEXTO = [
  ['cacau', 'creme'], ['cacau', 'papel'], ['cacau', 'tinta-suave'],
  ['cacau-2', 'creme'], ['cacau-2', 'papel'], ['cacau-2', 'tinta-suave'],
  ['caramelo', 'papel'], ['vinho', 'creme'], ['morango', 'papel'],
  ['papel', 'vinho'], ['papel', 'morango'], ['papel', 'vinho-2'],
  // panel, chips, notices and search (F2b)
  ['vinho', 'papel'], ['vinho', 'tinta-suave'], ['pistache', 'tinta-suave'], ['creme', 'cacau'],
  ['creme-noite', 'noite'], ['creme-noite', 'noite-2'], ['estrela', 'noite'], ['estrela', 'noite-2'],
  // price on a marked kit item (F2c)
  ['caramelo', 'tinta-suave'],
  // footer (F2d)
  ['creme', 'cacau'],
];

test('19 color tokens', () => assert.equal(Object.keys(tokens).length, 19));

test('text pairs reach 4.5:1', () => {
  for (const [texto, fundo] of TEXTO) assert.ok(contraste(texto, fundo) >= 4.5, `${texto}/${fundo} ${contraste(texto, fundo).toFixed(2)}`);
});

test('focus ring and seasonal outline reach 3:1', () => {
  for (const [cor, fundo] of [
    ['cacau', 'creme'], ['cacau', 'papel'], ['morango', 'papel'], ['morango', 'creme'],
    ['contorno', 'papel'], ['contorno', 'creme'], ['vinho', 'creme'], ['pistache', 'tinta-suave'],
  ]) {
    assert.ok(contraste(cor, fundo) >= 3, `${cor}/${fundo}`);
  }
});
