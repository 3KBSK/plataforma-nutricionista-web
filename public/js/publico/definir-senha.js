import { $, el } from '../comum/dom.js';
import { api } from '../comum/api.js';
import '../comum/acesso.js';
import { alerta, aoEnviar } from '../comum/ui.js';

const form = $('#form-senha');
const token = location.hash.slice(1);
history.replaceState(null, '', location.pathname); // o token fica só na memória
addEventListener('hashchange', () => location.reload()); // outro link aberto na mesma aba
const aceite = $('[data-campo="aceite_privacidade"]', form);
const semLink = () => form.replaceWith(alerta('erro', el('p', {}, 'Este link não vale mais ou está incompleto. Abra de novo o link que você recebeu ou peça outro ao consultório.'), el('a', { href: '/contato' }, 'Ver contatos')));

if (!token) semLink();
aoEnviar(form, { enviando: 'Salvando…', acao: async () => {
  const corpo = { token, senha: form.senha.value };
  if (!aceite.hidden) corpo.aceite_privacidade = form.aceite_privacidade.checked;
  try {
    await api.post('/auth/definir-senha', corpo);
  } catch (erro) {
    if (erro.codigo === 'link_invalido') return semLink();
    if (erro.codigo === 'aceite_necessario') {
      const jaVisivel = !aceite.hidden;
      aceite.hidden = false;
      erro.campos = { aceite_privacidade: jaVisivel ? 'Marque a caixa para continuar.' : 'Falta só isto: leia e aceite a política de privacidade.' };
    }
    throw erro;
  }
  $('h1').textContent = 'Senha criada';
  const entrar = el('a', { classe: 'botao botao-largo', href: '/entrar' }, 'Entrar');
  form.replaceWith(el('p', { role: 'status' }, 'Agora entre com seu e-mail e a senha nova.'), entrar);
  entrar.focus();
} });
