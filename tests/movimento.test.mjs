// Motion table and Santa storyboard: timings, "less motion" and the pure rules behind them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ler } from './ajuda.mjs';
import {
  arrastoFecha, MOLA, progressoDoTopo, TEMPOS, topoDoArco,
} from '../script/movimento.mjs';
import {
  bordas, cenaDoVoo, DURACAO, flocos, modoDaAbertura, pontosDoRastro,
} from '../script/natal-abertura.mjs';

const css = ler('../css/movimento.css').replaceAll(/\/\*[\s\S]*?\*\//g, '');
const js = ler('../script/movimento.mjs');
const natal = ler('../script/natal-abertura.mjs');

/** [head, body] of every block of a sheet at one nesting level. */
function blocos(folha) {
  const achados = [];
  let nivel = 0;
  let inicio = 0;
  let abre = 0;
  for (let i = 0; i < folha.length; i += 1) {
    if (folha[i] === '{') {
      if (nivel === 0) abre = i;
      nivel += 1;
    } else if (folha[i] === '}') {
      nivel -= 1;
      if (nivel === 0) {
        achados.push([folha.slice(inicio, abre).trim(), folha.slice(abre + 1, i)]);
        inicio = i + 1;
      }
    }
  }
  return achados;
}

test('every row of the table has its time', () => {
  assert.deepEqual({ ...TEMPOS }, {
    abertura: 600, lista: 320, cascata: 40, abas: 280, adicionar: 520, voo: 360, pulo: 160, painel: 300,
  });
  // the flight and the hop of the bag make up the 520 ms of "Adicionar"
  assert.equal(TEMPOS.voo + TEMPOS.pulo, TEMPOS.adicionar);
  assert.match(js, /duration: TEMPOS\.voo/);
  assert.match(js, /duration: TEMPOS\.pulo/);
  assert.match(js, /duration: TEMPOS\.abas, easing: MOLA/);
  // a spring: the curve goes past the target
  assert.ok(Number(MOLA.match(/cubic-bezier\([\d.]+, ([\d.]+)/)[1]) > 1);
});

test('opening: three parts of 360 ms in sequence close at 600 ms; the strawberry belongs to the 3D', () => {
  assert.match(css, /lc-subir 360ms cubic-bezier\(0\.23, 1, 0\.32, 1\) var\(--lc-atraso, 0ms\) both/);
  const atrasos = [...css.matchAll(/--lc-atraso: (\d+)ms/g)].map((m) => Number(m[1]));
  assert.deepEqual(atrasos, [120, 240]);
  assert.equal(Math.max(...atrasos) + 360, TEMPOS.abertura);
  assert.doesNotMatch(css, /\.morango/);
});

test('list 320 ms with 40 ms between cards; panel 300 ms on both layouts', () => {
  assert.match(css, /lc-card 320ms [^;]*calc\(var\(--lc-ordem, 0\) \* 40ms\)/);
  assert.match(css, /transition: translate 300ms cubic-bezier\(0\.32, 0\.72, 0, 1\);/);
  assert.match(css, /transition: opacity 300ms cubic-bezier\(0\.23, 1, 0\.32, 1\), scale 300ms/);
  assert.match(css, /translate: 0 100%;/);
});

test('keyframes move only transform and opacity', () => {
  const quadros = blocos(css).filter(([cabeca]) => cabeca.startsWith('@keyframes'));
  assert.ok(quadros.length >= 12);
  for (const [nome, corpo] of quadros) {
    for (const [, passo] of blocos(corpo)) {
      for (const [, propriedade] of passo.matchAll(/(?:^|;)\s*([\w-]+)\s*:/g)) {
        assert.ok(['transform', 'opacity', 'animation-timing-function'].includes(propriedade), `${nome}: ${propriedade}`);
      }
    }
  }
  // the same in what the scripts animate
  assert.doesNotMatch(js, /animate\([^)]*\b(width|height|top|left|margin)\s*:/);
});

test('with less motion no animation or transition of the sheet applies', () => {
  const fora = blocos(css).filter(([cabeca]) => !cabeca.startsWith('@keyframes') && !cabeca.includes('prefers-reduced-motion: no-preference'));
  for (const [cabeca, corpo] of fora) assert.doesNotMatch(`${cabeca}{${corpo}}`, /\b(animation|transition)(-[\w-]+)?\s*:/, cabeca);
  for (const trecho of [/function anunciarAbertura[^}]*!reduzido\(\)/, /if \(reduzido\(\) \|\| !\('IntersectionObserver'/,
    /deslizar && anterior && [^\n]*!reduzido\(\)/, /if \(reduzido\(\) \|\| !alvo \|\| !origem\)/, /if \(reduzido\(\) \|\| !distancia\)/]) {
    assert.match(js, trecho);
  }
});

test('long names wrap: no loop and no single line', () => {
  const vitrine = ler('../css/vitrine.css');
  assert.doesNotMatch(vitrine + css, /marquee|letreiro/i);
  for (const [cabeca, corpo] of blocos(vitrine + css)) {
    if (/\.(nome|abrir)\b/.test(cabeca)) assert.doesNotMatch(corpo, /nowrap|line-clamp/, cabeca);
  }
});

test('header bar follows the scroll; with less motion it only switches', () => {
  assert.equal(progressoDoTopo(0, 60, 180, false), 0);
  assert.equal(progressoDoTopo(120, 60, 180, false), 0.5);
  assert.equal(progressoDoTopo(500, 60, 180, false), 1);
  assert.equal(progressoDoTopo(179, 60, 180, true), 0);
  assert.equal(progressoDoTopo(180, 60, 180, true), 1);
  assert.equal(progressoDoTopo(0, 0, 0, false), 0);
});

test('drag closes when long or quick; the arc stays on screen', () => {
  assert.equal(arrastoFecha(40, 0.1, 800), false);
  assert.equal(arrastoFecha(121, 0, 800), true);
  assert.equal(arrastoFecha(101, 0, 400), true);
  assert.equal(arrastoFecha(30, 0.8, 800), true);
  assert.equal(arrastoFecha(10, 2, 800), false);
  assert.equal(topoDoArco(600, 400), 310);
  assert.equal(topoDoArco(60, 500), 8);
});

test('storyboard: 2,4 s, once per visit, still last frame with less motion', () => {
  assert.equal(DURACAO, 2400);
  assert.equal(modoDaAbertura({ jaViu: false, reduzido: false }), 'voo');
  assert.equal(modoDaAbertura({ jaViu: true, reduzido: false }), 'fim');
  assert.equal(modoDaAbertura({ jaViu: false, reduzido: true }), 'parado');
  assert.match(natal, /sessionStorage\.setItem/);
  for (const canal of ['treno-x', 'treno-y', 'treno-s', 'aceno', 'presente']) {
    assert.match(css, new RegExp(`\\.lc-${canal} \\{ animation: lc-${canal} 2400ms`), canal);
  }
  // the end of the sleigh's track is what settles the scene
  assert.match(natal, /animationName === 'lc-treno-x'/);
  for (const texto of ['Pular', 'Pausar neve', 'Continuar neve']) assert.ok(natal.includes(texto), texto);
});

test('trail reaches both sides and is gone when the opening ends', () => {
  const { esquerda, direita } = bordas(922, 260);
  assert.ok(esquerda < 0 && direita > 320);
  const phone = bordas(320, 232);
  assert.deepEqual([phone.esquerda, phone.direita, phone.escala], [0, 320, 1]);
  const pontos = pontosDoRastro(esquerda, direita);
  assert.equal(pontos[0].x, esquerda);
  assert.ok(pontos.at(-1).x > 320);
  for (const { t, d } of pontos) {
    assert.ok(t >= 200 && d >= t && d + 400 <= DURACAO, `${t} ${d}`);
  }
});

test('snow is the same on every visit; scene and snow are hidden from screen readers', () => {
  assert.deepEqual(flocos(30), flocos(30));
  for (const f of flocos(30)) assert.ok(f.x >= 0 && f.x < 1 && f.y >= 0 && f.y < 1 && f.duracao >= 6 && f.atraso <= 0);
  assert.match(natal, /setAttribute\('aria-hidden', 'true'\)/);
  assert.match(cenaDoVoo({ esquerda: 0, direita: 320, pouso: 110 }), /--pouso:110\.0px/);
  assert.match(css, /\.lc-neve \{[^}]*pointer-events: none/);
});

test('the page loads the sheet and calls the motion in three places', () => {
  assert.match(ler('../index.html'), /href="css\/info\.css" \/>\s*<link rel="stylesheet" href="css\/movimento\.css"/);
  const vitrine = ler('../script/vitrine.mjs');
  for (const chamada of ['cascata(vitrine);', 'abrirCategoria(categoria);', 'voarAteSacola(item.id, sacola.atualizar);']) {
    assert.ok(vitrine.includes(chamada), chamada);
  }
  assert.match(js, /new CustomEvent\('lc:abertura', \{ detail: \{ categoria \} \}\)/);
});

test('cards on the first screen are painted as they are; only the ones further down wait', () => {
  assert.match(js, /requestAnimationFrame\(\(\) => \{\s*for \(const cartao of raiz\.querySelectorAll/);
  assert.match(js, /if \(height && top < window\.innerHeight\) continue;\s*cartao\.classList\.add\('lc-espera'\)/);
});

test('loading: what the menu will move stays unseen, and shows up if the menu never comes', () => {
  const folha = ler('../css/vitrine.css');
  assert.match(folha, /@media \(scripting: enabled\) \{\s*body:has\(\.carregando\) :is\(\.abas, \.info, \.rodape\) \{\s*visibility: hidden;/);
  assert.match(folha, /animation: desistir-de-esperar 0s 6s forwards;/);
  assert.match(folha, /#vitrine > \.carregando \{\s*visibility: visible;/);
});

test('leaving for a panel keeps the browser from scrolling on "back"', () => {
  const vitrine = ler('../script/vitrine.mjs');
  assert.match(vitrine, /function lembrar\(abridor\) \{[^}]*\}[^}]*history\.scrollRestoration = 'manual';/);
  assert.match(vitrine, /window\.scrollTo\(0, y\);\s*history\.scrollRestoration = 'auto';/);
});
