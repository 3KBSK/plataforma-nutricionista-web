// Verificação contra robô nas telas de entrar e criar conta. Sem chave na página, não carrega nada de fora.
import { $, el } from './dom.js';
import { ErroApi } from './api.js';

/** Devolve { ficha(), renovar() }. A ficha vale um envio só: renove depois de cada falha. */
export function captcha(form) {
  const area = $('[data-captcha]', form);
  const chave = area?.dataset.captcha;
  if (!chave) return { ficha: () => ({}), renovar() {} };
  area.hidden = false;
  let id;
  const script = el('script', { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit' });
  script.addEventListener('load', () => {
    id = window.turnstile.render(area, { sitekey: chave, language: 'pt-br', size: 'flexible', theme: 'light' });
  });
  document.head.append(script);
  return {
    ficha() {
      const token = id && window.turnstile.getResponse(id);
      if (!token) throw new ErroApi(400, { codigo: 'captcha_pendente', mensagem: 'Espere a verificação contra robôs terminar e tente de novo. Se ela não aparecer, recarregue a página.' });
      return { captcha: token };
    },
    renovar() { if (id) window.turnstile.reset(id); },
  };
}
