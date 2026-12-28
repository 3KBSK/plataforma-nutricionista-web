/** Erro previsto: vira a resposta { erro: { codigo, mensagem, ... } } do contrato. */
export class ErroApi extends Error {
  constructor(status, codigo, mensagem, extras = {}) {
    super(mensagem);
    Object.assign(this, { status, codigo, extras });
  }
}

export const naoEncontrado = () => new ErroApi(404, 'nao_encontrado', 'Não encontramos o que você procura.');
export const conflito = (codigo, mensagem, extras) => new ErroApi(409, codigo, mensagem, extras);
export const invalido = (campos, mensagem = 'Confira os campos indicados.') =>
  new ErroApi(400, 'dados_invalidos', mensagem, { campos });

export const corpoDoErro = (e) => ({ erro: { codigo: e.codigo, mensagem: e.message, ...e.extras } });
