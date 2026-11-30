// 3D strawberry of the header: weight, model integrity, fallback rules and page hooks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { ABERTURA_MS, giroDaAbertura, lerModelo, MATERIAIS, podeAnimar, QUADRO } from '../script/morango-3d.mjs';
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
