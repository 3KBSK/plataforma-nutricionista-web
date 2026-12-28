import { $, $$, el, movimentoReduzido, utensilio } from '../comum/dom.js';
import { quando } from '../comum/formato.js';
import { escolhaDeHorario, guardarEscolha } from '../comum/horarios.js';

const token = (nome) => getComputedStyle(document.documentElement).getPropertyValue(nome).trim();

// ---------------------------------------------------------------- lista de públicos: uma linha por item
for (const texto of $$('[data-lista]')) {
  const itens = texto.textContent.split('\n').map((l) => l.trim()).filter(Boolean);
  texto.replaceWith(el('ul', { classe: 'lista-publicos' }, itens.map((i) => el('li', {}, i))));
}

// ---------------------------------------------------------------- Trocar na cozinha
function animar(alvo, quadros, duracao, curva) {
  if (movimentoReduzido()) return Promise.resolve();
  try {
    return alvo.animate(quadros, { duration: duracao, easing: curva, fill: 'backwards' }).finished.catch(() => {});
  } catch { return Promise.resolve(); } // navegador sem linear(): troca direta
}

for (const linha of $$('#trocas .medida:has(.troca)')) {
  const caixa = $('.troca', linha);
  const resumo = $('summary', caixa);
  const medida = $('strong', linha);
  const alimento = $('.medida-alimento', linha);
  const lista = $('.opcoes', caixa);
  let atual = { medida: medida.textContent, alimento: alimento.textContent };
  const opcoes = [atual, ...$$('li', lista).map((li) => ({ medida: li.dataset.medida, alimento: li.dataset.alimento }))];

  const listar = () => lista.replaceChildren(...opcoes.filter((o) => o !== atual).map((o) =>
    el('li', {}, el('button', { type: 'button', click: () => trocar(o) }, `${o.alimento}, ${o.medida}`))));

  async function trocar(nova) {
    atual = nova;
    caixa.open = false;
    resumo.focus({ preventScroll: true });
    resumo.setAttribute('aria-label', `Trocar: ${nova.alimento}`);
    $('#trocado').textContent = `Trocado por ${nova.alimento}, ${nova.medida}`;
    listar();
    const velho = $('.utensilio', linha);
    await animar(velho, [{}, { transform: 'rotate(-12deg) translateY(6px)', opacity: 0 }], 140, token('--curva'));
    if (atual !== nova) return; // já trocaram de novo
    medida.textContent = nova.medida;
    alimento.textContent = nova.alimento;
    const novo = utensilio(nova.medida, nova.alimento);
    $('.utensilio', linha).replaceWith(novo);
    animar(novo, [{ transform: 'rotate(12deg)', opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'none', opacity: 1 }], 420, token('--mola-botao'));
    animar(medida.parentElement, [{ opacity: 0 }, { opacity: 1 }], 220, token('--curva'));
  }
  listar();
}

// ---------------------------------------------------------------- prato que gira
const prato = $('#prato');
let angulo = 0;
let velocidade = 0; // graus por segundo
let ultimo = null;
let quadro = 0;

// A dica aparece até a pessoa girar o prato uma vez.
const dica = $('#prato-dica');
dica.hidden = Boolean(localStorage.getItem('prato-girado'));
const aprendeu = () => { dica.dataset.usada = ''; localStorage.setItem('prato-girado', '1'); };

const girar = (graus) => { angulo += graus; prato.style.transform = `rotate(${angulo}deg)`; };
const anguloDe = (e) => {
  const r = prato.getBoundingClientRect();
  return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI;
};
const parar = () => { cancelAnimationFrame(quadro); quadro = 0; };

function soltar() {
  if (!ultimo) return;
  aprendeu();
  const paradoHa = performance.now() - ultimo.tempo;
  ultimo = null;
  prato.classList.remove('girando');
  if (movimentoReduzido() || paradoHa > 80) return;
  velocidade = Math.max(-540, Math.min(540, velocidade));
  let antes = performance.now();
  const passo = (agora) => {
    const dt = Math.min(agora - antes, 64);
    antes = agora;
    velocidade *= Math.exp(-dt / 325);
    if (Math.abs(velocidade) < 4 || document.hidden) { quadro = 0; return; }
    girar(velocidade * dt / 1000);
    quadro = requestAnimationFrame(passo);
  };
  quadro = requestAnimationFrame(passo);
}

prato.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  parar();
  prato.style.animation = 'none';
  prato.setPointerCapture(e.pointerId);
  prato.classList.add('girando');
  velocidade = 0;
  ultimo = { angulo: anguloDe(e), tempo: performance.now() };
});
prato.addEventListener('pointermove', (e) => {
  if (!ultimo) return;
  const novo = anguloDe(e);
  const agora = performance.now();
  const delta = ((novo - ultimo.angulo + 540) % 360) - 180; // menor caminho ao cruzar 180°
  girar(delta);
  velocidade = 0.6 * velocidade + 0.4 * (delta / Math.max(agora - ultimo.tempo, 1)) * 1000;
  ultimo = { angulo: novo, tempo: agora };
});
prato.addEventListener('pointerup', soltar);
prato.addEventListener('pointercancel', soltar);

// ---------------------------------------------------------------- próximos horários
const caixa = $('#horarios');
const acao = $('.acoes', caixa);
const continuar = $('button', acao);
let inicio = null;
escolhaDeHorario($('[data-escolha]', caixa), {
  filtro: () => ({ tipo: 'primeira', modalidade: 'presencial' }),
  aoEscolher(novo) {
    inicio = novo;
    acao.hidden = !novo;
    if (novo) continuar.textContent = `Continuar com ${quando(novo).toLowerCase().replace(/ de \d{4}/, '')}`;
  },
});
continuar.addEventListener('click', () => {
  guardarEscolha({ tipo: 'primeira', modalidade: 'presencial', inicio });
  location.assign('/agendar');
});
