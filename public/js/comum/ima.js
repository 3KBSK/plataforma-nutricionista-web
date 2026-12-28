// Botão ímã: [data-ima] chega perto do ponteiro. Usa `translate`, separado do `transform` do elástico.
import { $$, movimentoReduzido } from './dom.js';

const PUXAO = 10; // deslocamento máximo em px; data-ima="6" muda por botão
const comMouse = matchMedia('(hover: hover) and (pointer: fine)');
const botoes = $$('[data-ima]');

function atrair(botao, x, y) {
  const puxao = Number(botao.dataset.ima) || PUXAO;
  const alcance = puxao * 5; // px em volta do botão
  const [dx, dy] = ['--ima-x', '--ima-y'].map((v) => parseFloat(botao.style.getPropertyValue(v)) || 0);
  const r = botao.getBoundingClientRect(); // já inclui o deslocamento: descontar para medir do lugar original
  const [cx, cy] = [r.left - dx + r.width / 2, r.top - dy + r.height / 2];
  const [longeX, longeY] = [x - cx, y - cy];
  const perto = Math.abs(longeX) < r.width / 2 + alcance && Math.abs(longeY) < r.height / 2 + alcance;
  const puxar = (longe, limite) => (perto ? Math.max(-limite, Math.min(limite, longe * 0.28)) : 0);
  botao.style.setProperty('--ima-x', `${puxar(longeX, puxao).toFixed(1)}px`);
  botao.style.setProperty('--ima-y', `${puxar(longeY, puxao * 0.6).toFixed(1)}px`);
}

if (botoes.length) {
  let quadro;
  const seguir = (e) => {
    if (e.pointerType !== 'mouse' || !comMouse.matches || movimentoReduzido()) return;
    cancelAnimationFrame(quadro);
    quadro = requestAnimationFrame(() => botoes.forEach((b) => atrair(b, e.clientX, e.clientY)));
  };
  addEventListener('pointermove', seguir, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { cancelAnimationFrame(quadro); botoes.forEach((b) => atrair(b, -1e4, -1e4)); });
}
