// Faixa das frutas: o popup nasce no clique e a fruta se abre pelas marcas do próprio SVG.
import { $, $$, movimentoReduzido } from '../comum/dom.js';

const ATRASO = 90; // ms entre uma peça e a seguinte
const ESPERA = 220; // ms para o popup crescer antes de a fruta abrir
const CURVA = 'cubic-bezier(.45, .05, .2, 1)'; // arranca devagar, para a casca ser vista saindo
const numeros = (texto) => texto.trim().split(/[\s,]+/).map(Number);
const token = (nome) => getComputedStyle(document.documentElement).getPropertyValue(nome).trim();

/** Deixa a peça no estado final e, com movimento, anima até ele. */
function levar(peca, quadros, tempo) {
  Object.assign(peca.style, quadros.at(-1));
  if (!movimentoReduzido()) peca.animate(quadros, { fill: 'backwards', ...tempo });
}

function abrirFruta(cena) {
  const tempo = { duration: parseFloat(token('--casca')), easing: CURVA, delay: ESPERA };
  for (const peca of $$('[data-abre]', cena)) {
    const [dx, dy, graus, ex, ey] = numeros(peca.dataset.abre);
    const [px, py] = numeros(peca.dataset.pivo);
    const daPeca = { ...tempo, delay: ESPERA + Number(peca.dataset.ordem ?? 0) * ATRASO };
    peca.style.transformOrigin = `${px}px ${py}px`;
    levar(peca, [
      { transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)' },
      { transform: `translate(${dx}px, ${dy}px) rotate(${graus}deg) scale(${ex}, ${ey})` },
    ], daPeca);
    // O avesso da casca aparece na metade da virada
    for (const avesso of $$('[data-avesso]', peca)) {
      levar(avesso, [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }], daPeca);
    }
  }
  for (const some of $$('[data-some]', cena)) levar(some, [{ opacity: 1 }, { opacity: 0 }], { ...tempo, duration: 120 });
}

/** Troca a imagem pelo desenho em si, para mexer nas peças. Se falhar, fica a imagem. */
async function trazerDesenho(imagem) {
  const resposta = await fetch(imagem.src);
  if (!resposta.ok) return;
  const svg = new DOMParser().parseFromString(await resposta.text(), 'image/svg+xml').documentElement;
  if (svg.localName !== 'svg') return;
  svg.setAttribute('aria-hidden', 'true');
  imagem.replaceWith(document.importNode(svg, true));
}

for (const botao of $$('.fruta')) {
  const popup = document.getElementById(botao.getAttribute('aria-controls'));
  const cena = $('.fruta-cena', popup);
  trazerDesenho($('img', cena)).catch(() => {});

  botao.addEventListener('click', () => {
    popup.showModal();
    const r = botao.getBoundingClientRect();
    popup.style.transformOrigin = `${r.left + r.width / 2 - popup.offsetLeft}px ${r.top + r.height / 2 - popup.offsetTop}px`;
    abrirFruta(cena);
  });

  // Clique ou tecla durante a abertura só adianta; não fecha
  let adiantou = false;
  const adiantar = () => {
    const correndo = popup.getAnimations({ subtree: true });
    adiantou = correndo.length > 0;
    correndo.forEach((a) => a.finish());
  };
  popup.addEventListener('pointerdown', adiantar);
  popup.addEventListener('keydown', adiantar);
  popup.addEventListener('click', (e) => { if ((e.target === popup && !adiantou) || e.target.closest('.fruta-fechar')) popup.close(); });
  popup.addEventListener('close', () => botao.focus({ preventScroll: true }));
}
