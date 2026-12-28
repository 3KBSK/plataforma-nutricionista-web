// Verificação contra robô (Cloudflare Turnstile). Sem as duas chaves no .env, fica desligada.
import { ErroApi } from '../servicos/erros.js';

export const ENDERECO_CAPTCHA = 'https://challenges.cloudflare.com';

/** opcoes: { segredo, buscar, log }. Devolve a função que confere o token ou lança ErroApi. */
export function criarCaptcha({ segredo, buscar = fetch, log = () => {} } = {}) {
  if (!segredo) return async () => {};
  return async function conferir(token) {
    if (typeof token !== 'string' || !token || token.length > 2048) throw recusado();
    let resultado;
    try {
      // O IP da pessoa não é enviado: é opcional para a verificação.
      const resposta = await buscar(`${ENDERECO_CAPTCHA}/turnstile/v0/siteverify`, {
        method: 'POST', body: new URLSearchParams({ secret: segredo, response: token }), signal: AbortSignal.timeout(5000),
      });
      resultado = await resposta.json();
    } catch (erro) {
      log('erro', { tipo: 'captcha_fora_do_ar', codigo: erro.name });
      throw foraDoAr();
    }
    if (resultado?.success === true) return;
    // Segredo errado é falha nossa, não da pessoa: precisa aparecer no log.
    const codigos = [resultado?.['error-codes'] ?? []].flat().map(String);
    if (codigos.some((c) => /secret|internal-error/.test(c))) {
      log('erro', { tipo: 'captcha_mal_configurado', codigo: codigos.join(',').slice(0, 200) });
      throw foraDoAr();
    }
    throw recusado();
  };
}

const recusado = () => new ErroApi(400, 'captcha_recusado', 'Não foi possível confirmar que você não é um robô. Refaça a verificação e tente de novo.');
// Fechado por padrão: sem verificação ninguém passa.
const foraDoAr = () => new ErroApi(503, 'captcha_indisponivel', 'A verificação contra robôs está fora do ar. Tente de novo em instantes.');
