// 3D strawberry of the header: weight, model integrity, fallback rules and page hooks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import {
  ABERTURA_MS, desenhaPorSoftware, DESPERTO_MS, giroDaAbertura, lerModelo, MATERIAIS, podeAnimar, QUADRO, relogio,
  ritmo,
} from '../script/morango-3d.mjs';
import { MeshoptDecoder } from '../script/meshopt-decoder.mjs';
import { ler } from './ajuda.mjs';

const caminho = (nome) => new URL(`../${nome}`, import.meta.url);
const CARGA = [
  'assets/3d/morango-do-amor.glb', 'assets/3d/morango-do-amor.webp',
  'script/morango-3d.mjs', 'script/meshopt-decoder.mjs', 'css/morango-3d.css',
];

test('everything the 3D strawberry downloads stays under 1.5 MB', () => {
  const total = CARGA.reduce((soma, nome) => soma + statSync(caminho(nome)).size, 0);
  assert.ok(total <= 1.5 * 1024 * 1024, `${total} bytes`);
});

test('still image is a 480 px transparent WebP of up to 40 KB', () => {
  const b = readFileSync(caminho('assets/3d/morango-do-amor.webp'));
  assert.equal(b.toString('latin1', 8, 16), 'WEBPVP8X');
  assert.ok(b[20] & 0x10, 'alpha flag');
  assert.deepEqual([b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1], [480, 480]);
  assert.ok(b.length <= 40 * 1024, `${b.length} bytes`);
});

test('the model unpacks: five known materials, valid indices, fits the frame', async () => {
  const bytes = readFileSync(caminho('assets/3d/morango-do-amor.glb'));
  const modelo = await lerModelo(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), MeshoptDecoder);
  assert.deepEqual(modelo.partes.map((p) => p.material).sort(), Object.keys(MATERIAIS).sort());
  let triangulos = 0;
  for (const parte of modelo.partes) {
    const posicoes = modelo.vistas[parte.posicao.vista];
    const indices = modelo.vistas[parte.indices.vista].dados;
    const lista = new Uint16Array(indices.buffer, parte.indices.inicio, parte.indices.quantidade);
    assert.equal(parte.indices.tipo, 5123, 'unsigned short indices (WebGL 1)');
    const leitura = new DataView(posicoes.dados.buffer);
    for (const i of lista) {
      const inicio = parte.posicao.inicio + i * posicoes.passo;
      assert.ok(inicio + 6 <= posicoes.dados.length, `${parte.material}: index ${i}`);
      const [x, y, z] = [0, 1, 2].map((e) => modelo.deslocamento[e] + leitura.getUint16(inicio + e * 2, true) * modelo.escala);
      // the stick top and the tip drop stay inside the picture; the berry stays near the spin axis
      assert.ok(Math.abs(y - QUADRO.pivo) < QUADRO.altura / 2, `${parte.material}: height ${y}`);
      assert.ok(Math.hypot(x, z) < 1.4, `${parte.material}: radius ${Math.hypot(x, z)}`);
    }
    triangulos += lista.length / 3;
  }
  assert.ok(triangulos > 20000 && triangulos < 100000, `${triangulos} triangles`);
});

test('a broken file is refused (the page keeps the still image)', async () => {
  await assert.rejects(lerModelo(new ArrayBuffer(64), MeshoptDecoder), /not a GLB/);
});

test('less motion, data saver and weak devices keep the still image', () => {
  const bom = { menosMovimento: false, economia: false, memoria: 8, nucleos: 8 };
  assert.equal(podeAnimar(bom), true);
  // browsers that do not report memory or cores still get the 3D
  assert.equal(podeAnimar({ menosMovimento: false }), true);
  for (const caso of [{ menosMovimento: true }, { economia: true }, { memoria: 2 }, { memoria: 0.5 }, { nucleos: 2 }]) {
    assert.equal(podeAnimar({ ...bom, ...caso }), false, JSON.stringify(caso));
  }
});

test('an opening adds half a turn in 600 ms, easing out', () => {
  assert.equal(ABERTURA_MS, 600);
  assert.equal(giroDaAbertura(-50), 0);
  assert.equal(giroDaAbertura(0), 0);
  assert.ok(giroDaAbertura(300) > Math.PI / 2 && giroDaAbertura(300) < Math.PI);
  assert.equal(giroDaAbertura(600), Math.PI);
  assert.equal(giroDaAbertura(5000), Math.PI);
});

test('by itself the strawberry moves less than 5 s, brakes to a stop and shows one glint', () => {
  assert.ok(DESPERTO_MS <= 5000, `${DESPERTO_MS} ms`);
  const quadros = Array.from({ length: 101 }, (_, i) => ritmo((DESPERTO_MS * i) / 100, DESPERTO_MS * (1 - i / 100)));
  assert.equal(quadros[0].folego, 1);
  assert.equal(quadros.at(-1).folego, 0);
  assert.ok(quadros.every((q, i) => i === 0 || q.folego <= quadros[i - 1].folego), 'only slows down');
  // the glint is one pass, over before the rest
  const aceso = quadros.map((q) => q.brilho !== -9);
  assert.equal(aceso.filter((a, i) => a && !aceso[i - 1]).length, 1);
  assert.equal(aceso.at(-1), false);
  assert.equal(ritmo(DESPERTO_MS * 3, -DESPERTO_MS * 2).folego, 0);
});

test('slow devices stop on time too: rest follows the wall clock, movement stays capped', () => {
  assert.deepEqual(relogio(0, 5000), { real: 0, dt: 0 });
  assert.deepEqual(relogio(1000, 1016), { real: 16, dt: 16 });
  assert.deepEqual(relogio(1000, 1200), { real: 200, dt: 64 });
  for (const fps of [60, 14, 12, 10, 5]) {
    const intervalo = 1000 / fps;
    let antes = 0;
    let tempo = 0;
    let agora = 1000;
    for (; tempo < DESPERTO_MS; agora += intervalo) {
      tempo += relogio(antes, agora).real;
      antes = agora;
    }
    const parede = agora - intervalo - 1000;
    assert.ok(parede <= 5000, `${fps} fps: stops after ${Math.round(parede)} ms`);
  }
  // the viewer counts its time with that clock
  assert.match(ler('../script/morango-3d.mjs'), /const \{ real, dt \} = relogio\(antes, agora\);\s+antes = agora;\s+tempo \+= real;/);
});

test('software renderers are refused; the debug extension is asked only where the name is masked', () => {
  const placa = (nome, real) => {
    const pedidos = [];
    return {
      pedidos,
      RENDERER: 1,
      getExtension: (qual) => { pedidos.push(qual); return real ? { UNMASKED_RENDERER_WEBGL: 2 } : null; },
      getParameter: (qual) => (qual === 1 ? nome : real),
    };
  };
  const firefox = placa('llvmpipe, or similar');
  assert.equal(desenhaPorSoftware(firefox), true);
  const firefoxBom = placa('NVIDIA GeForce GTX 980, or similar');
  assert.equal(desenhaPorSoftware(firefoxBom), false);
  assert.deepEqual([...firefox.pedidos, ...firefoxBom.pedidos], []);
  assert.equal(desenhaPorSoftware(placa('WebKit WebGL', 'ANGLE (Google, Vulkan (SwiftShader Device))')), true);
  assert.equal(desenhaPorSoftware(placa('WebKit WebGL', 'Apple GPU')), false);
  assert.equal(desenhaPorSoftware(placa('WebKit WebGL')), false);
});

/**
 * Runs the viewer on a bare page of event targets, records the WebGL contexts it asks for and
 * hands the page to `usar`.
 */
async function comPaginaFalsa(caso, usar) {
  const pedidos = [];
  const alvo = (extra) => Object.assign(new EventTarget(), extra);
  const cabecalho = alvo();
  const lugar = alvo({
    parentElement: cabecalho,
    classList: { add() {}, remove() {} },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1, height: 1 }),
  });
  const menosMovimento = alvo({ matches: false });
  const pagina = { pedidos, cabecalho, menosMovimento };
  const globais = {
    window: alvo({ matchMedia: () => menosMovimento, scrollY: 0 }),
    document: alvo({
      hidden: false,
      querySelector: () => lugar,
      getElementById: () => ({ querySelector: () => null }),
      createElement: () => ({ getContext: (tipo) => { pedidos.push(tipo); return null; } }),
    }),
    navigator: {},
    cancelAnimationFrame() {},
    ResizeObserver: class { observe() {} },
    IntersectionObserver: class {
      constructor(avisar) { pagina.aparecer = () => avisar([{ isIntersecting: true }]); }

      observe() {}
    },
  };
  const antes = Object.keys(globais).map((nome) => [nome, Object.getOwnPropertyDescriptor(globalThis, nome)]);
  for (const [nome, value] of Object.entries(globais)) Object.defineProperty(globalThis, nome, { value, configurable: true });
  try {
    await import(`../script/morango-3d.mjs?${caso}`); // a fresh copy of the module starts on this page
    usar({ ...pagina, aparecer: pagina.aparecer, janela: globais.window });
  } finally {
    for (const [nome, descritor] of antes) {
      if (descritor) Object.defineProperty(globalThis, nome, descritor);
      else delete globalThis[nome];
    }
  }
}

const evento = (tipo) => Object.assign(new Event(tipo), { pointerType: 'mouse' });

test('no WebGL context until the visitor does something', async () => {
  for (const [caso, onde, tipo] of [
    ['toque', 'janela', 'pointerdown'], ['dedo', 'janela', 'touchstart'], ['rolagem', 'janela', 'scroll'],
    ['tecla', 'janela', 'keydown'], ['mouse', 'cabecalho', 'pointermove'],
  ]) {
    await comPaginaFalsa(caso, (pagina) => {
      pagina.aparecer();
      // neither showing up nor the setting for less motion changing starts it
      pagina.menosMovimento.dispatchEvent(evento('change'));
      assert.deepEqual(pagina.pedidos, [], `${caso}: before`);
      pagina[onde].dispatchEvent(evento(tipo));
      assert.deepEqual(pagina.pedidos, ['webgl2', 'webgl'], `${caso}: after ${tipo}`);
      // once: no second attempt on a device without WebGL
      pagina[onde].dispatchEvent(evento(tipo));
      assert.equal(pagina.pedidos.length, 2, `${caso}: once`);
    });
  }
});

test('a touch before the header shows up starts the 3D when it does', async () => {
  await comPaginaFalsa('antes', (pagina) => {
    pagina.janela.dispatchEvent(evento('pointerdown'));
    assert.deepEqual(pagina.pedidos, []);
    pagina.aparecer();
    assert.deepEqual(pagina.pedidos, ['webgl2', 'webgl']);
  });
});

test('page hooks: slot, stylesheet, script, still image and the lc:abertura contract', () => {
  const html = ler('../index.html');
  assert.match(html, /<span class="morango" aria-hidden="true"><\/span>/);
  assert.ok(html.indexOf('css/morango-3d.css') > html.indexOf('css/vitrine.css'), 'loaded after the slot sizes');
  assert.match(html, /<script type="module" src="script\/morango-3d\.mjs"><\/script>/);
  assert.match(ler('../css/morango-3d.css'), /url\('\.\.\/assets\/3d\/morango-do-amor\.webp'\)/);
  const visor = ler('../script/morango-3d.mjs');
  assert.match(visor, /document\.addEventListener\('lc:abertura'/);
  // the decoder is only fetched together with the model
  assert.match(visor, /import\('\.\/meshopt-decoder\.mjs'\)/);
  assert.doesNotMatch(visor, /^import .*meshopt/m);
  assert.match(ler('../assets/3d/LICENSE-meshoptimizer.txt'), /MIT License/);
});
