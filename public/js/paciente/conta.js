import { $, desenho, el } from '../comum/dom.js';
import { api } from '../comum/api.js';
import { dataCurta, dataLonga, telefone } from '../comum/formato.js';
import { alerta, aoEnviar, aviso, campo, carregar, dialogo, falhou, lerCampos, situacao } from '../comum/ui.js';

const area = $('#area');
const PEDIDO = { exclusao: 'Exclusão da conta', copia_prontuario: 'Cópia do prontuário', correcao: 'Correção de dados' };
const RESPOSTA = { aberto: ['Em análise', 'i-relogio', 'aviso'], atendido: ['Atendido', 'i-ok', 'ok'], recusado: ['Recusado', 'i-info', ''] };

carregar(area, () => Promise.all([api.get('/paciente/conta'), api.get('/paciente/pedidos')]), ([conta, pedidos]) => {
  area.append(dados(conta), senha(conta), comunicacoes(conta), meusDados(pedidos.itens));
});
const secao = (titulo, ...conteudo) => el('section', { classe: 'conta-secao' }, el('h2', {}, titulo), conteudo);

function dados(conta) {
  const form = el('form', {},
    campo({ nome: 'telefone', rotulo: 'Telefone com DDD', tipo: 'tel', valor: telefone(conta.telefone), autocomplete: 'tel-national', required: true }),
    campo({ nome: 'nome_social', rotulo: 'Nome social', opcional: true, valor: conta.nome_social, autocomplete: 'nickname' }),
    el('div', { classe: 'dupla' }, campo({ nome: 'sexo', rotulo: 'Sexo', opcional: true, valor: conta.sexo }), campo({ nome: 'genero', rotulo: 'Gênero', opcional: true, valor: conta.genero })),
    el('div', { classe: 'dupla' }, campo({ nome: 'estado_civil', rotulo: 'Estado civil', opcional: true, valor: conta.estado_civil }), campo({ nome: 'profissao', rotulo: 'Profissão', opcional: true, valor: conta.profissao, autocomplete: 'organization-title' })),
    campo({ nome: 'cidade_uf', rotulo: 'Cidade e estado', opcional: true, valor: conta.cidade_uf }),
    campo({ nome: 'contato_emergencia', rotulo: 'Contato de emergência', opcional: true, ajuda: 'Nome e telefone.', valor: conta.contato_emergencia }),
    el('div', { classe: 'campo acoes' }, el('button', { type: 'submit', classe: 'botao' }, 'Salvar dados')));
  aoEnviar(form, { enviando: 'Salvando…', acao: async () => { await api.put('/paciente/conta', lerCampos(form)); aviso('Dados salvos'); } });
  return secao('Seus dados', el('p', {}, conta.nome, el('br'), el('span', { classe: 'secundario' }, `${conta.email}. Nascimento: ${dataCurta(conta.nascimento)}`)),
    el('p', { classe: 'metadado' }, 'Para mudar nome, e-mail ou nascimento, faça um pedido de correção no fim desta página.'), form);
}

function senha(conta) {
  const form = el('form', {}, el('input', { type: 'text', autocomplete: 'username', value: conta.email, hidden: true, 'aria-hidden': 'true', tabindex: '-1' }),
    campo({ nome: 'senha_atual', rotulo: 'Senha atual', type: 'password', autocomplete: 'current-password', required: true }),
    campo({ nome: 'senha_nova', rotulo: 'Senha nova', type: 'password', autocomplete: 'new-password', required: true, minlength: 12, ajuda: 'Ao menos 12 caracteres. As outras sessões abertas serão encerradas.' }),
    el('div', { classe: 'campo acoes' }, el('button', { type: 'submit', classe: 'botao botao-2' }, 'Trocar senha')));
  aoEnviar(form, { enviando: 'Trocando…', acao: async () => {
    await api.post('/auth/trocar-senha', { senha_atual: form.senha_atual.value, senha_nova: form.senha_nova.value });
    form.reset();
    aviso('Senha trocada');
  } });
  return secao('Senha', form);
}

function comunicacoes(conta) {
  const caixa = campo({ nome: 'aceita_comunicacoes', tipo: 'caixa', rotulo: 'Quero receber avisos e novidades do consultório', valor: conta.aceita_comunicacoes });
  const entrada = $('input', caixa);
  entrada.addEventListener('change', async () => {
    try {
      await api.put('/paciente/conta', { aceita_comunicacoes: entrada.checked });
      aviso(entrada.checked ? 'Você vai receber comunicações' : 'Você não vai mais receber comunicações');
    } catch (erro) { entrada.checked = !entrada.checked; falhou(erro); }
  });
  return secao('Comunicações', caixa);
}

function meusDados(itens) {
  const lista = el('ul', { classe: 'lista' });
  const listar = () => lista.replaceChildren(...itens.map((p) => el('li', {}, el('div', {}, el('b', {}, PEDIDO[p.tipo]),
    el('span', { classe: 'metadado' }, `Pedido em ${dataLonga(p.criado_em)}`), p.motivo && el('p', {}, p.motivo)), situacao(...RESPOSTA[p.situacao]))));
  listar();
  const pedir = async () => {
    const novo = await dialogo({ titulo: 'Fazer um pedido', botao: 'Enviar pedido', corpo: [
      campo({ nome: 'tipo', rotulo: 'O que você precisa?', tipo: 'select', opcoes: { copia_prontuario: PEDIDO.copia_prontuario, correcao: PEDIDO.correcao, exclusao: PEDIDO.exclusao } }),
      campo({ nome: 'mensagem', rotulo: 'Detalhes', tipo: 'textarea', opcional: true, maxlength: 2000 }),
      alerta('info', 'Na exclusão, seu acesso é encerrado. O prontuário fica guardado pelo prazo exigido e não será usado para outra finalidade.')],
    acao: (form) => api.post('/paciente/pedidos', lerCampos(form)) });
    if (novo) { itens.unshift(novo); listar(); aviso('Pedido enviado'); }
  };
  return secao('Seus dados e privacidade', el('p', {}, 'Baixe um arquivo com cadastro, pré-consulta, planos, consultas e consentimentos. A evolução do prontuário é entregue por pedido.'),
    el('div', { classe: 'acoes' }, el('a', { classe: 'botao botao-2', href: '/api/paciente/meus-dados', download: 'meus-dados.json' }, desenho('i-baixar'), 'Baixar meus dados'),
      el('button', { type: 'button', classe: 'botao botao-2', click: pedir }, 'Fazer um pedido')), lista);
}
