// 3D "Morango do Amor" of the header: a small WebGL viewer of our own model, no library.
// The still image (css/morango-3d.css) is what everyone gets first; it stays when the device
// asks for less motion, is weak, has no WebGL or anything goes wrong.

const MODELO = new URL('../assets/3d/morango-do-amor.glb', import.meta.url);

/** Same framing as the still image, which was rendered from this model (model units, Y up). */
export const QUADRO = { pivo: 1.25, altura: 3.12, fov: 20, inclinacao: 0.24, tombo: -0.25, giro: 0.35 };

export const ABERTURA_MS = 600;
const TROCA_MS = 320; // cross-fade from the still image; nothing moves meanwhile
const VOLTA_MS = 16000; // pace of the slow turn
export const DESPERTO_MS = 4500; // motion that starts by itself is over within 5 s (WCAG 2.2.2)
const FREIO_MS = 1500; // the slow turn brakes to a stop
const BRILHO_APOS_MS = 1200; // one glint crosses the syrup each time it wakes
const BRILHO_DURA_MS = 1300;

/** How each material of the model is shaded. */
export const MATERIAIS = { calda: 0, morango: 1, semente: 2, folha: 3, palito: 4 };

/** False keeps only the still image: less motion, data saver or a weak device. */
export function podeAnimar({ menosMovimento, economia, memoria, nucleos }) {
  return !menosMovimento && !economia && !(memoria <= 2) && !(nucleos <= 2);
}

/** Extra turn, in radians, `ms` after an opening started: half a turn, easing out. */
export function giroDaAbertura(ms) {
  const t = Math.min(1, Math.max(0, ms / ABERTURA_MS));
  return Math.PI * (1 - (1 - t) ** 3);
}

/**
 * Pace of a strawberry awake for `ha` ms with `resta` ms to go: strength of the slow turn (1 down
 * to 0) and place of the glint (-9: out of sight).
 */
export function ritmo(ha, resta) {
  const ciclo = ha - BRILHO_APOS_MS;
  return {
    folego: Math.max(0, Math.min(1, resta / FREIO_MS)),
    brilho: ciclo < 0 || ciclo > BRILHO_DURA_MS ? -9 : -1.5 + (3 * ciclo) / BRILHO_DURA_MS,
  };
}

/** Reads the GLB and unpacks its meshopt-compressed buffer views. */
export async function lerModelo(arquivo, decodificador) {
  const cabecalho = new DataView(arquivo);
  if (cabecalho.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB file');
  const tamanhoJson = cabecalho.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(arquivo, 20, tamanhoJson)));
  const binario = 28 + tamanhoJson;
  await decodificador.ready;
  const vistas = json.bufferViews.map((vista) => {
    const c = vista.extensions.EXT_meshopt_compression;
    const destino = new Uint8Array(c.count * c.byteStride);
    const origem = new Uint8Array(arquivo, binario + c.byteOffset, c.byteLength);
    decodificador.decodeGltfBuffer(destino, c.count, c.byteStride, origem, c.mode, c.filter);
    return { dados: destino, passo: c.byteStride };
  });
  const atributo = (indice) => {
    const a = json.accessors[indice];
    return { vista: a.bufferView, inicio: a.byteOffset ?? 0, tipo: a.componentType, normalizado: Boolean(a.normalized) };
  };
  const { translation: deslocamento, scale: escala } = json.nodes[0];
  const partes = json.meshes[0].primitives.map((p) => ({
    material: json.materials[p.material].name,
    posicao: atributo(p.attributes.POSITION),
    normal: atributo(p.attributes.NORMAL),
    cor: atributo(p.attributes.COLOR_0),
    indices: { ...atributo(p.indices), quantidade: json.accessors[p.indices].count },
  }));
  return { vistas, partes, deslocamento, escala: escala[0] };
}

// ---------- column-major 4x4 matrices ----------
export function multiplicar(a, b) {
  const r = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let l = 0; l < 4; l++) {
      r[c * 4 + l] = a[l] * b[c * 4] + a[4 + l] * b[c * 4 + 1] + a[8 + l] * b[c * 4 + 2] + a[12 + l] * b[c * 4 + 3];
    }
  }
  return r;
}

function girar(eixo, angulo) {
  const [c, s] = [Math.cos(angulo), Math.sin(angulo)];
  const m = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const [i, j] = { x: [1, 2], y: [2, 0], z: [0, 1] }[eixo];
  m[i * 4 + i] = c;
  m[j * 4 + j] = c;
  m[i * 4 + j] = s;
  m[j * 4 + i] = -s;
  return m;
}

export const distanciaDaCamera = () => QUADRO.altura / 2 / Math.tan((QUADRO.fov * Math.PI) / 360);

function projecao() {
  const f = 1 / Math.tan((QUADRO.fov * Math.PI) / 360);
  const [perto, longe] = [2, 20];
  const p = new Float32Array([f, 0, 0, 0, 0, f, 0, 0, 0, 0, (longe + perto) / (perto - longe), -1, 0, 0, (2 * longe * perto) / (perto - longe), 0]);
  const recuo = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -distanciaDaCamera(), 1]);
  return multiplicar(p, recuo);
}

// ---------- shaders ----------
const VERTICE = `
attribute vec3 aPosicao;
attribute vec3 aNormal;
attribute vec4 aCor;
uniform mat4 uProjecao, uGiro;
uniform vec3 uDeslocamento;
uniform float uEscala, uPivo;
varying vec3 vPosicao, vNormal, vCor;
void main() {
  vec3 p = uDeslocamento + aPosicao * uEscala - vec3(0.0, uPivo, 0.0);
  vec4 mundo = uGiro * vec4(p, 1.0);
  vPosicao = mundo.xyz;
  vNormal = (uGiro * vec4(aNormal, 0.0)).xyz;
  vCor = aCor.rgb;
  gl_Position = uProjecao * mundo;
}`;

// warm studio: key from the upper left, fill on the right, rim behind and a tall strip light
const FRAGMENTO = `
precision mediump float;
uniform int uMaterial;
uniform float uCamera, uLuz, uBrilho;
varying vec3 vPosicao, vNormal, vCor;

vec3 virar(vec3 v) {
  float c = cos(uLuz), s = sin(uLuz);
  return vec3(c * v.x + s * v.z, v.y, c * v.z - s * v.x);
}

float janela(vec3 r, vec3 luz, vec2 meio, float borda) {
  vec3 lado = normalize(cross(vec3(0.0, 1.0, 0.0), luz));
  vec3 alto = cross(luz, lado);
  vec2 q = abs(vec2(dot(r, lado), dot(r, alto))) - meio;
  return step(0.0, dot(r, luz)) * (1.0 - smoothstep(-borda, borda, max(q.x, q.y)));
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(vec3(0.0, 0.0, uCamera) - vPosicao);
  vec3 chave = virar(normalize(vec3(-0.55, 0.55, 0.63)));
  vec3 cheia = virar(normalize(vec3(0.81, 0.08, 0.58)));
  vec3 contra = virar(normalize(vec3(0.53, 0.45, -0.72)));
  vec3 faixa = virar(normalize(vec3(0.70, 0.39, 0.60)));
  if (dot(n, v) < 0.0 && !gl_FrontFacing) n = -n;
  float nv = clamp(dot(n, v), 0.0, 1.0);
  float borda = 1.0 - nv;
  float difusa = max(0.0, (dot(n, chave) + 0.25) / 1.25);
  float ceu = 0.5 + 0.5 * n.y;
  vec3 luz = mix(vec3(0.17, 0.12, 0.11), vec3(0.40, 0.34, 0.31), ceu)
    + vec3(1.0, 0.93, 0.85) * difusa * 0.78
    + vec3(1.0, 0.88, 0.88) * max(0.0, dot(n, cheia)) * 0.20;
  float traseira = pow(max(0.0, dot(n, contra)), 2.0) * borda;
  vec3 r = reflect(-v, n);
  vec3 cor = vCor * luz;

  if (uMaterial == 0) {
    // syrup: deep body, light through the thin edges, clear coat
    cor = vCor * (luz * 0.98 + 0.08);
    cor += vec3(0.42, 0.0, 0.012) * pow(borda, 1.6) * 0.45 + vec3(1.0, 0.16, 0.08) * traseira * 0.55;
    float fresnel = 0.045 + 0.955 * pow(borda, 5.0);
    vec3 ambiente = mix(vec3(0.10, 0.05, 0.04), vec3(0.90, 0.74, 0.66), smoothstep(-0.5, 0.9, r.y));
    cor += ambiente * fresnel * 0.55;
    cor += vec3(1.0, 0.94, 0.90) * janela(r, chave, vec2(0.20, 0.13), 0.035) * (fresnel * 9.0 + 0.28);
    cor += vec3(1.0, 0.96, 0.94) * janela(r, faixa, vec2(0.025, 0.42), 0.025) * (fresnel * 7.0 + 0.20);
    cor += vec3(1.0, 0.80, 0.80) * janela(r, cheia, vec2(0.12, 0.24), 0.16) * fresnel * 1.6;
    cor += vec3(1.0, 0.70, 0.55) * pow(max(0.0, dot(r, contra)), 24.0) * 0.5;
    float d = (vPosicao.x * 0.82 + vPosicao.y * 0.57) - uBrilho;
    cor += vec3(1.0, 0.72, 0.66) * exp(-d * d * 55.0) * (0.10 + fresnel * 1.2);
  } else {
    vec3 meio = normalize(chave + v);
    float ponto = max(0.0, dot(n, meio));
    if (uMaterial == 1) {
      cor += vec3(1.0, 0.45, 0.38) * pow(borda, 3.0) * 0.22 + vec3(0.9, 0.10, 0.06) * traseira * 0.6;
    } else if (uMaterial == 2) {
      cor += vec3(1.0, 0.92, 0.70) * pow(ponto, 40.0) * 0.35;
    } else if (uMaterial == 3) {
      cor += vec3(0.30, 0.42, 0.14) * pow(borda, 3.0) * 0.22 + vec3(0.25, 0.40, 0.08) * traseira * 0.5;
      cor += vec3(0.9, 0.95, 0.8) * pow(ponto, 18.0) * 0.05;
    } else {
      cor += vec3(1.0, 0.9, 0.75) * pow(ponto, 12.0) * 0.05;
    }
  }

  cor = clamp(cor, 0.0, 1.0);
  gl_FragColor = vec4(mix(cor * 12.92, 1.055 * pow(cor, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, cor)), 1.0);
}`;

function criarDesenho(gl, modelo) {
  const programa = gl.createProgram();
  for (const [tipo, fonte] of [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, FRAGMENTO]]) {
    const sombreador = gl.createShader(tipo);
    gl.shaderSource(sombreador, fonte);
    gl.compileShader(sombreador);
    gl.attachShader(programa, sombreador);
  }
  gl.linkProgram(programa);
  if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(programa));
  gl.useProgram(programa);
  const u = (nome) => gl.getUniformLocation(programa, nome);

  const indices = new Set(modelo.partes.map((p) => p.indices.vista));
  const buffers = modelo.vistas.map(({ dados }, i) => {
    const alvo = indices.has(i) ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER;
    const buffer = gl.createBuffer();
    gl.bindBuffer(alvo, buffer);
    gl.bufferData(alvo, dados, gl.STATIC_DRAW);
    return buffer;
  });
  const atributos = [['aPosicao', 'posicao', 3], ['aNormal', 'normal', 3], ['aCor', 'cor', 4]].map(([nome, campo, itens]) => {
    const local = gl.getAttribLocation(programa, nome);
    gl.enableVertexAttribArray(local);
    return { local, campo, itens };
  });

  gl.enable(gl.DEPTH_TEST);
  gl.uniformMatrix4fv(u('uProjecao'), false, projecao());
  gl.uniform3fv(u('uDeslocamento'), modelo.deslocamento);
  gl.uniform1f(u('uEscala'), modelo.escala);
  gl.uniform1f(u('uPivo'), QUADRO.pivo);
  gl.uniform1f(u('uCamera'), distanciaDaCamera());
  const [uGiro, uLuz, uBrilho, uMaterial] = ['uGiro', 'uLuz', 'uBrilho', 'uMaterial'].map(u);

  return ({ giro, inclinacao, tombo, luz, brilho }) => {
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(uGiro, false, multiplicar(girar('x', inclinacao), multiplicar(girar('z', tombo), girar('y', giro))));
    gl.uniform1f(uLuz, luz);
    gl.uniform1f(uBrilho, brilho);
    for (const parte of modelo.partes) {
      for (const { local, campo, itens } of atributos) {
        const { vista, inicio, tipo, normalizado } = parte[campo];
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers[vista]);
        gl.vertexAttribPointer(local, itens, tipo, normalizado, modelo.vistas[vista].passo, inicio);
      }
      gl.uniform1i(uMaterial, MATERIAIS[parte.material]);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[parte.indices.vista]);
      gl.drawElements(gl.TRIANGLES, parte.indices.quantidade, parte.indices.tipo, parte.indices.inicio);
    }
  };
}

// ---------- page ----------
export function desenhaPorSoftware(gl) {
  let nome = gl.getParameter(gl.RENDERER);
  // Chromium and Safari mask the name; Firefox gives it here and warns when the extension is asked for
  if (nome === 'WebKit WebGL') {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    if (info) nome = gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
  }
  return /swiftshader|llvmpipe|softpipe|software/i.test(nome);
}

/**
 * Time since the previous frame (0 for the first one): `real` is the wall clock, which decides when
 * the motion is over; `dt` is capped and only moves things, so a slow frame never jumps.
 */
export function relogio(antes, agora) {
  const real = antes ? agora - antes : 0;
  return { real, dt: Math.min(64, real) };
}

function iniciar(lugar) {
  const pouco = window.matchMedia('(prefers-reduced-motion: reduce)');
  const permitido = () => podeAnimar({
    menosMovimento: pouco.matches, economia: navigator.connection?.saveData,
    memoria: navigator.deviceMemory, nucleos: navigator.hardwareConcurrency,
  });

  let tela = null; // canvas, while the 3D is loading or running
  let desenhar = null;
  let semChance = false; // no usable WebGL or the load failed: no more attempts
  let visivel = false;
  let tocou = false; // the visitor already did something on the page
  let quadro = 0;
  let antes = 0;
  let tempo = 0; // milliseconds on screen since the first frame
  let giro = QUADRO.giro;
  let despertou = 0; // time (in `tempo`) it last woke from rest
  let fim = 0; // time when the motion it makes by itself is over
  let abertura = null; // time (in `tempo`) when the half turn started
  let esperando = false; // an opening played before the model was live
  const dedo = { id: null, x: 0, y: 0 };
  let impulso = 0;
  const alvo = { x: 0, y: 0 };
  const atual = { x: 0, y: 0 };

  /** Draws one frame and goes on only while something is still moving: no endless loop. */
  function passo(agora) {
    quadro = 0;
    const { real, dt } = relogio(antes, agora);
    antes = agora;
    tempo += real;
    const parado = tempo < TROCA_MS;
    const { folego, brilho } = ritmo(tempo - despertou, fim - tempo);
    if (!parado && dedo.id === null) giro += (folego * dt * Math.PI * 2) / VOLTA_MS + impulso * dt;
    impulso *= 0.995 ** dt;
    const suave = 1 - 0.992 ** dt;
    atual.x += (alvo.x - atual.x) * suave;
    atual.y += (alvo.y - atual.y) * suave;
    let extra = 0;
    if (abertura !== null) {
      extra = giroDaAbertura(tempo - abertura);
      if (tempo - abertura >= ABERTURA_MS) {
        giro += extra;
        extra = 0;
        abertura = null;
      }
    }
    const lado = tela.clientWidth * 2; // twice the CSS size: smooth edges, still a small canvas
    if (lado && tela.width !== lado) tela.width = tela.height = lado;
    desenhar({
      giro: giro + extra,
      inclinacao: QUADRO.inclinacao + atual.y,
      tombo: QUADRO.tombo + atual.x,
      luz: Math.min(1.2, Math.max(0, window.scrollY / 260)), // the light follows the scroll
      brilho,
    });
    lugar.classList.add('vivo');
    if (tempo < fim || abertura !== null || Math.abs(impulso) > 1e-4
      || Math.hypot(alvo.x - atual.x, alvo.y - atual.y) > 1e-3) andar();
    else impulso = antes = 0; // at rest: a later redraw starts from this same moment
  }

  /** Asks for a frame when it can be seen; at rest this redraws the picture once. */
  function andar() {
    const deve = Boolean(desenhar) && visivel && !document.hidden;
    if (deve && !quadro) {
      quadro = requestAnimationFrame(passo);
    } else if (!deve) {
      cancelAnimationFrame(quadro);
      quadro = 0;
      antes = 0; // the time off screen does not count
    }
  }

  /** The visitor played with it, or an opening played: a few more seconds of motion. */
  function despertar() {
    if (tempo >= fim) despertou = tempo;
    fim = tempo + DESPERTO_MS;
    andar();
  }

  /** Back to the still image. */
  function desligar() {
    desenhar = null;
    andar();
    lugar.classList.remove('vivo', 'arrastando');
    tela?.remove();
    tela = null;
    abertura = null;
    dedo.id = null;
  }

  async function ligar() {
    if (!tocou || tela || semChance || !visivel || !permitido()) return;
    const nova = document.createElement('canvas');
    // refuses software rendering: a device that slow keeps the still image
    const opcoes = { alpha: true, antialias: true, failIfMajorPerformanceCaveat: true, powerPreference: 'low-power' };
    const gl = nova.getContext('webgl2', opcoes) ?? nova.getContext('webgl', opcoes);
    semChance = !gl || desenhaPorSoftware(gl);
    if (semChance) return;
    tela = nova;
    nova.addEventListener('webglcontextlost', () => { if (tela === nova) desligar(); });
    try {
      const [{ MeshoptDecoder }, resposta] = await Promise.all([import('./meshopt-decoder.mjs'), fetch(MODELO)]);
      if (!resposta.ok) throw new Error(`model: ${resposta.status}`);
      const modelo = await lerModelo(await resposta.arrayBuffer(), MeshoptDecoder);
      if (tela !== nova) return; // turned off while loading
      desenhar = criarDesenho(gl, modelo);
      lugar.append(nova);
      tempo = antes = despertou = 0;
      fim = DESPERTO_MS;
      giro = QUADRO.giro;
      abertura = esperando ? TROCA_MS : null;
      esperando = false;
      andar();
    } catch (erro) {
      console.warn('3D strawberry unavailable', erro);
      semChance = true;
      if (tela === nova) desligar();
    }
  }

  // contract with the page animations: every opening spins the strawberry half a turn
  document.addEventListener('lc:abertura', () => {
    if (!desenhar) {
      esperando = true;
      return;
    }
    if (!visivel || document.hidden) return;
    if (abertura !== null) giro += giroDaAbertura(tempo - abertura);
    abertura = Math.max(tempo, TROCA_MS);
    despertar();
  });

  // drag turns it; the mouse passing over the header tilts it
  const inclinar = (e, forca) => {
    const caixa = lugar.getBoundingClientRect();
    const limitar = (v) => Math.max(-1, Math.min(1, v));
    alvo.x = -limitar((e.clientX - caixa.left - caixa.width / 2) / caixa.width) * 0.2 * forca;
    alvo.y = limitar((e.clientY - caixa.top - caixa.height / 2) / caixa.height) * 0.25 * forca;
    andar();
  };
  const soltar = (e) => {
    if (e.pointerId !== dedo.id) return;
    dedo.id = null;
    alvo.x = alvo.y = 0;
    lugar.classList.remove('arrastando');
    despertar();
  };
  lugar.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') despertar(); });
  lugar.addEventListener('pointerdown', (e) => {
    if (!desenhar || !e.isPrimary || e.button !== 0) return;
    Object.assign(dedo, { id: e.pointerId, x: e.clientX, y: e.clientY });
    impulso = 0;
    lugar.setPointerCapture(e.pointerId);
    lugar.classList.add('arrastando');
    despertar();
  });
  lugar.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dedo.id) return;
    const delta = (e.clientX - dedo.x) * 0.014;
    giro += delta;
    impulso = Math.max(-0.008, Math.min(0.008, delta / 16));
    dedo.x = e.clientX;
    inclinar(e, 1);
  });
  lugar.addEventListener('pointerup', soltar);
  lugar.addEventListener('pointercancel', soltar);
  const cabecalho = lugar.parentElement;
  cabecalho.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && dedo.id === null) inclinar(e, 0.7); });
  cabecalho.addEventListener('pointerleave', () => {
    if (dedo.id !== null) return;
    alvo.x = alvo.y = 0;
    andar();
  });
  // at rest the picture is redrawn only when something changes it: the light of the scroll, the size
  window.addEventListener('scroll', andar, { passive: true });
  new ResizeObserver(andar).observe(lugar);

  // the GPU stays out of the page load: the still image holds until the visitor first does something
  const espera = new AbortController();
  const acordar = () => {
    espera.abort();
    tocou = true;
    ligar();
  };
  const opcoesDaEspera = { passive: true, signal: espera.signal };
  for (const tipo of ['pointerdown', 'touchstart', 'scroll', 'keydown']) window.addEventListener(tipo, acordar, opcoesDaEspera);
  cabecalho.addEventListener('pointermove', acordar, opcoesDaEspera); // a mouse over the header

  // loaded only when the header shows up; paused while it is off screen or the tab is hidden
  const observador = new IntersectionObserver((entradas) => {
    visivel = entradas.at(-1).isIntersecting;
    ligar();
    andar();
  });
  // watched only once the menu is drawn: until then the page may still turn into the seasonal view, without this header
  const cardapio = document.getElementById('vitrine');
  const observar = () => observador.observe(lugar);
  if (!cardapio.querySelector('.carregando')) observar();
  else new MutationObserver((_, espera) => { espera.disconnect(); observar(); }).observe(cardapio, { childList: true });
  document.addEventListener('visibilitychange', andar);
  pouco.addEventListener('change', () => (pouco.matches ? desligar() : ligar()));
}

if (typeof document !== 'undefined') {
  const lugar = document.querySelector('.morango');
  if (lugar) iniciar(lugar);
}
