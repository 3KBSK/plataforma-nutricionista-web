import { $ } from '../comum/dom.js';
import { api } from '../comum/api.js';
import { destino } from '../comum/acesso.js';
import { captcha } from '../comum/captcha.js';
import { aoEnviar } from '../comum/ui.js';

const senha = $('#form-entrar');
const robo = captcha(senha);
const totp = $('#form-totp');
const seguir = ({ usuario }) => location.assign(destino(usuario.papel));

aoEnviar(senha, { enviando: 'Entrando…', acao: async () => {
  const ficha = robo.ficha();
  let resposta;
  try {
    resposta = await api.post('/auth/entrar', { email: senha.email.value, senha: senha.senha.value, ...ficha });
  } catch (erro) { robo.renovar(); throw erro; }
  if (!resposta.precisa_totp) return seguir(resposta);
  senha.hidden = true;
  $('#outros-caminhos').hidden = true;
  totp.hidden = false;
  $('h1').textContent = 'Confirme que é você';
  totp.codigo.focus();
} });

aoEnviar(totp, { enviando: 'Conferindo…', acao: async () => {
  try {
    seguir(await api.post('/auth/totp', { codigo: totp.codigo.value }));
  } catch (erro) {
    if (erro.codigo === 'codigo_invalido') { totp.codigo.select(); erro.campos = { codigo: erro.message }; }
    throw erro;
  }
} });
