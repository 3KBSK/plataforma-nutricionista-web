// Botão que vira progresso: cada estado vem da resposta do servidor, nunca de um relógio.
import { desenho, el } from './dom.js';

export function botaoProgresso(botao, { feito }) {
  const texto = botao.textContent.trim();
  const mostrar = (estado, icone, rotulo) => {
    botao.dataset.estado = estado;
    botao.replaceChildren(...[icone, el('span', { classe: estado === 'parado' ? undefined : 'revelar' }, rotulo)].filter(Boolean));
  };
  mostrar('parado', null, texto);
  return async (acao) => {
    if (botao.dataset.estado !== 'parado') return undefined;
    botao.style.minWidth = `min(100%, ${botao.offsetWidth}px)`;
    botao.setAttribute('aria-disabled', 'true');
    botao.dataset.estado = 'esperando';
    // Resposta em menos de 120 ms pula direto para o resultado.
    const espera = setTimeout(() => mostrar('enviando', desenho('m-concha', 'utensilio'), 'Confirmando'), 120);
    try {
      const resultado = await acao();
      clearTimeout(espera);
      mostrar('feito', desenho('i-ok'), feito);
      return resultado;
    } catch (erro) {
      clearTimeout(espera);
      mostrar('parado', null, texto);
      botao.removeAttribute('aria-disabled');
      throw erro;
    }
  };
}
