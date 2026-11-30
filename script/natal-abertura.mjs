/**
 * Santa opening of the Natal view (storyboard, 2.4 s), played over the night sky the first time the
 * view opens in a visit. The timeline lives in css/movimento.css; this module builds the scene and
 * moves between its states, kept in `data-natal` on the sky:
 * "voo" (flying), "fim" (last frame, snow falling) and "parado" (less motion: last frame, still).
 * Without the attribute the sky is the first frame. Everything here is decoration over the sky, out
 * of the layout.
 */
export const DURACAO = 2400;
export const CHAVE_DA_VISITA = 'lc-natal-abertura';

/** Stage of the storyboard drawings. */
const LARGURA = 320;
const ALTURA = 190;

export const modoDaAbertura = ({ jaViu, reduzido }) => (reduzido ? 'parado' : jaViu ? 'fim' : 'voo');

/** Where the sides of a sky of this size fall in stage units (the stage is centred and fits inside). */
export function bordas(largura, altura) {
  const escala = Math.min(largura / LARGURA, altura / ALTURA);
  const meia = largura / escala / 2;
  return { escala, esquerda: LARGURA / 2 - meia, direita: LARGURA / 2 + meia, folga: (altura - ALTURA * escala) / 2 };
}

const curva = ([x0, y0], [cx, cy], [x1, y1], t) => [
  (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1,
  (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * y1,
];

/**
 * Dots of the sugar trail: `t` is when the sleigh lays the dot, `d` when it turns into a falling
 * flake. Every dot is gone by the end of the opening.
 */
export function pontosDoRastro(esquerda, direita) {
  const trechos = [
    { de: [esquerda, 92], por: [esquerda / 2 + 60, 70], ate: [120, 64], inicio: 250, fim: 600 },
    { de: [120, 64], por: [160, 56], ate: [190, 56], inicio: 600, fim: 950 },
    { de: [190, 56], por: [250, 46], ate: [direita + 10, 26], inicio: 1450, fim: 1850 },
  ];
  return trechos.flatMap(({ de, por, ate, inicio, fim }) => {
    const quantos = Math.max(2, Math.round(Math.hypot(ate[0] - de[0], ate[1] - de[1]) / 7));
    return Array.from({ length: quantos }, (_, i) => {
      const passo = i / quantos;
      const [x, y] = curva(de, por, ate, passo);
      const t = Math.round(inicio + passo * (fim - inicio));
      return { x, y, t, d: Math.min(2000, Math.max(1650 + (i % 4) * 50, t + 200)) };
    });
  });
}

/** Snowflakes of the storyboard: the same sequence every time. x and y are fractions of the layer. */
export function flocos(quantos, semente = 3) {
  let r = semente;
  const sorteio = () => {
    r = (r * 9301 + 49297) % 233280;
    return r / 233280;
  };
  return Array.from({ length: quantos }, (_, i) => {
    const x = sorteio();
    const y = sorteio();
    const duracao = 6 + sorteio() * 5;
    return {
      x, y, duracao, atraso: -sorteio() * duracao, vento: Math.round(sorteio() * 36 - 18),
      tamanho: 2 + (i % 3) * 1.2, opacidade: 0.45 + (i % 4) * 0.12,
    };
  });
}

// drawn facing left, as in the storyboard, and mirrored so that the reindeer leads the flight
const TRENO = `
  <g transform="scale(-1 1)">
    <path d="M-58 6q6-10 14-6l6 4q4-8 10-4l4 6" fill="none" stroke="#c98a3a" stroke-width="2"/>
    <path d="M-56 11l-5 7M-50 12l-1 8M-46 11l5 7" fill="none" stroke="#a0673f" stroke-width="1.6" stroke-linecap="round"/>
    <ellipse cx="-50" cy="8" rx="9" ry="5" fill="#a0673f"/>
    <circle cx="-42" cy="3" r="3.2" fill="#a0673f"/>
    <circle cx="-40.5" cy="2.4" r="1" fill="#e8455f"/>
    <path d="M-32 9L-12 12" stroke="#c9a227" stroke-width="1.2"/>
    <path d="M-12 4h30q8 0 8 8v4h-40z" fill="#c0203a"/>
    <path d="M-16 20h44q6 0 8-4" fill="none" stroke="#c9a227" stroke-width="2"/>
    <circle cx="6" cy="-2" r="6" fill="#f4d3b5"/>
    <path d="M0-4q6-10 12 0z" fill="#c23a52"/>
    <circle cx="13" cy="-6" r="1.8" fill="#fff8ee"/>
    <path d="M1 0q5 8 10 0" fill="#fff8ee"/>
    <g transform="translate(12 2)">
      <g class="lc-aceno">
        <path d="M0 0l8-10" stroke="#c23a52" stroke-width="3" stroke-linecap="round"/>
        <circle cx="8.5" cy="-11" r="2.4" fill="#fff8ee"/>
      </g>
    </g>
  </g>`;

const PRESENTE = `
  <rect x="-6" y="-6" width="12" height="12" rx="1.5" fill="#c23a52"/>
  <rect x="-1.2" y="-6" width="2.4" height="12" fill="#f2d58a"/>
  <rect x="-6" y="-1.2" width="12" height="2.4" fill="#f2d58a"/>`;

/** Markup of the flight; `pouso` is the height, in stage units, where the gift meets the title. */
export function cenaDoVoo({ esquerda, direita, pouso }) {
  const rastro = pontosDoRastro(esquerda, direita).map(({ x, y, t, d }) => (
    `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.2" style="--t:${t}ms;--d:${d}ms"/>`)).join('');
  return `<svg class="lc-voo" viewBox="0 0 ${LARGURA} ${ALTURA}" preserveAspectRatio="xMidYMid meet" focusable="false"
    style="--esq:${esquerda.toFixed(1)}px;--dir:${direita.toFixed(1)}px;--pouso:${pouso.toFixed(1)}px">
    <g class="lc-rastro">${rastro}</g>
    <g class="lc-presente">${PRESENTE}</g>
    <g class="lc-treno-x"><g class="lc-treno-y"><g class="lc-treno-s">${TRENO}</g></g></g>
  </svg>`;
}

/**
 * @param ceu       the night sky of the Natal view
 * @param reduzido  () => the customer asked for less motion
 */
export function criarAbertura(ceu, reduzido) {
  const titulo = ceu.querySelector('h2');
  let visivel = false;
  let pausada = false;
  let vistaNestaPagina = false; // for browsers that refuse sessionStorage
  let agendado = 0;
  let partes = [];

  const jaViu = () => {
    try {
      return vistaNestaPagina || sessionStorage.getItem(CHAVE_DA_VISITA) !== null;
    } catch {
      return vistaNestaPagina;
    }
  };

  function marcarVista() {
    vistaNestaPagina = true;
    try {
      sessionStorage.setItem(CHAVE_DA_VISITA, '1');
    } catch { /* private mode: remembered only while the page is open */ }
  }

  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'lc-natal-botao';
  botao.append(document.createElement('span'));
  const rotular = () => {
    botao.firstChild.textContent = ceu.dataset.natal === 'voo' ? 'Pular' : pausada ? 'Continuar neve' : 'Pausar neve';
  };

  function decoracao(classe, conteudo = '') {
    const no = document.createElement('div');
    no.className = classe;
    no.setAttribute('aria-hidden', 'true');
    no.innerHTML = conteudo;
    return no;
  }

  function neve() {
    return decoracao('lc-neve', flocos(30).map((f) => `<i style="--x:${(f.x * 100).toFixed(1)}%;--y:${(f.y * 100).toFixed(1)}%;`
      + `--dur:${f.duracao.toFixed(2)}s;--atraso:${f.atraso.toFixed(2)}s;--vento:${f.vento}px;`
      + `--tam:${f.tamanho.toFixed(1)}px;--opacidade:${f.opacidade.toFixed(2)}"></i>`).join(''));
  }

  function desmontar() {
    cancelAnimationFrame(agendado);
    for (const parte of partes) parte.remove();
    partes = [];
    delete ceu.dataset.natal;
  }

  function montar(modo) {
    desmontar();
    ceu.dataset.natal = modo;
    titulo.dataset.brilho = titulo.textContent;
    partes = [neve()];
    if (modo === 'voo') {
      const { escala, esquerda, direita, folga } = bordas(ceu.clientWidth, ceu.clientHeight);
      const pouso = (titulo.offsetTop - folga) / escala + 4;
      partes.unshift(decoracao('lc-natal', cenaDoVoo({ esquerda, direita, pouso })));
    }
    if (modo !== 'parado') partes.push(botao);
    ceu.append(...partes);
    rotular();
  }

  /** Last frame: the sleigh leaves the scene and does not come back in this visit. */
  function assentar() {
    if (ceu.dataset.natal !== 'voo') return;
    ceu.dataset.natal = 'fim';
    partes.find((p) => p.classList.contains('lc-natal'))?.remove();
    rotular();
  }

  /** Plays or shows the last frame, once the sky can be seen. */
  function comecar() {
    agendado = requestAnimationFrame(() => {
      if (!visivel || ceu.dataset.natal) return;
      const modo = modoDaAbertura({ jaViu: jaViu(), reduzido: reduzido() });
      // behind a panel or in a background tab the flight would be spent unseen
      if (modo === 'voo' && (document.hidden || document.querySelector('dialog[open]') || !ceu.clientWidth)) return;
      montar(modo);
      if (modo === 'voo') marcarVista();
    });
  }

  const tentarDeNovo = () => { if (visivel && !ceu.dataset.natal) comecar(); };
  document.addEventListener('close', tentarDeNovo, true);
  document.addEventListener('visibilitychange', tentarDeNovo);

  // a tap anywhere on the sky skips the flight; afterwards the button pauses the snow
  ceu.addEventListener('click', ({ target }) => {
    if (ceu.dataset.natal === 'voo') {
      assentar();
    } else if (target.closest('.lc-natal-botao')) {
      pausada = !pausada;
      ceu.classList.toggle('lc-neve-pausada', pausada);
      rotular();
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') assentar(); });
  ceu.addEventListener('animationend', ({ animationName }) => { if (animationName === 'lc-treno-x') assentar(); });

  return {
    /** `sim`: the Natal view is on screen. Leaving it ends a flight in progress. */
    mostrar(sim) {
      visivel = sim;
      if (!sim) desmontar();
      else if (!ceu.dataset.natal) comecar();
    },
    /** The motion preference changed while the page was open. */
    redesenhar() {
      if (!visivel) return;
      desmontar();
      comecar();
    },
  };
}
