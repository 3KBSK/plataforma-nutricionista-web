// Cartão que desliza até o item escolhido: abas, dias do calendário e menu usam este mesmo.
import { el } from './dom.js';

/** `alvo()` devolve o item atual ou nada. Com `lembrar`, reaparece vindo do último lugar. Devolve a função que leva o cartão até o alvo. */
export function deslizante(trilho, alvo, { lembrar = false } = {}) {
  const cartao = el('span', { classe: 'deslizante', 'aria-hidden': 'true' });
  trilho.prepend(cartao);
  let jaEsteve = false;
  const posicionar = ({ parado = false } = {}) => {
    const item = alvo();
    const visivel = Boolean(item?.offsetWidth);
    const surgindo = !cartao.hasAttribute('data-visivel') && !(lembrar && jaEsteve);
    cartao.toggleAttribute('data-visivel', visivel);
    if (!visivel) {
      if (parado) { cartao.setAttribute('data-parado', ''); cartao.style.width = 0; jaEsteve = false; } // largura velha alargaria a página
      return;
    }
    // Aparecendo do nada, nasce no lugar em vez de atravessar a tela.
    cartao.toggleAttribute('data-parado', parado || surgindo);
    jaEsteve = true;
    cartao.style.transform = `translate(${item.offsetLeft}px, ${item.offsetTop}px)`;
    cartao.style.width = `${item.offsetWidth}px`;
    cartao.style.height = `${item.offsetHeight}px`;
    cartao.getBoundingClientRect(); // aplica a posição antes de religar a transição
    cartao.removeAttribute('data-parado');
  };
  new ResizeObserver(() => posicionar({ parado: true })).observe(trilho);
  trilho.addEventListener('change', () => posicionar());
  posicionar();
  return posicionar;
}
