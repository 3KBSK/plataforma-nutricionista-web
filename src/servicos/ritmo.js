import { ErroApi } from './erros.js';

/**
 * Teto de pedidos por chave em janela fixa, só em memória: serve contra excesso, e o site roda em uma cópia só.
 * Senha e código usam src/auth/limitador.js, que sobrevive a reinício.
 */
export function limitarRitmo({ agora, limite, minutos, chave, quando = () => true }) {
  let contagem = new Map();
  let fim = 0;
  return (req, res, next) => {
    if (!quando(req)) return next();
    const instante = +agora();
    if (instante >= fim) { contagem = new Map(); fim = instante + minutos * 60_000; }
    const quem = chave(req);
    const total = (contagem.get(quem) ?? 0) + 1;
    if (total > limite) {
      const espera = Math.ceil((fim - instante) / 1000);
      res.set('Retry-After', String(espera));
      throw new ErroApi(429, 'muitas_tentativas', `Muitos pedidos seguidos. Aguarde ${Math.ceil(espera / 60)} min e tente de novo.`);
    }
    contagem.set(quem, total);
    next();
  };
}
