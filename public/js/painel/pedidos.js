import { $, el } from '../comum/dom.js';
import { api } from '../comum/api.js';
import { quando } from '../comum/formato.js';
import { alerta, aviso, campo, carregar, dialogo, lerCampos, situacao, vazio } from '../comum/ui.js';

const TIPO = { exclusao: 'Exclusão da conta', copia_prontuario: 'Cópia do prontuário', correcao: 'Correção de dados' };
const SITUACAO = { aberto: ['Aguardando resposta', 'i-relogio', 'aviso'], atendido: ['Atendido', 'i-ok', 'ok'], recusado: ['Recusado', 'i-info', ''] };
const area = $('#area');

const listar = () => carregar(area, () => api.get('/admin/pedidos'), ({ itens }) => {
  if (!itens.length) { area.append(vazio('Nenhum pedido recebido.')); return; }
  area.append(el('ul', { classe: 'lista' }, itens.map((p) => el('li', {},
    el('div', {}, el('b', {}, TIPO[p.tipo]), el('a', { classe: 'elo', href: `/painel/pacientes/${p.paciente.id}` }, p.paciente.nome), el('p', { classe: 'metadado' }, `Pedido em ${quando(p.criado_em).toLowerCase()}`),
      p.mensagem && el('p', { classe: 'linhas' }, p.mensagem), p.motivo && el('p', { classe: 'secundario linhas' }, `Sua resposta: ${p.motivo}`)),
    situacao(...SITUACAO[p.situacao]),
    p.situacao === 'aberto' && el('div', { classe: 'acoes' }, el('button', { type: 'button', classe: 'botao botao-2', click: () => atender(p) }, 'Atender'),
      el('button', { type: 'button', classe: 'botao botao-3', click: () => responder(p, { situacao: 'recusado' }) }, 'Recusar'))))));
});
listar();

async function responder(p, base, corpo = []) {
  const recusa = base.situacao === 'recusado';
  const feito = await dialogo({ titulo: `${recusa ? 'Recusar' : 'Atender'}: ${TIPO[p.tipo].toLowerCase()}`, botao: recusa ? 'Recusar pedido' : 'Marcar como atendido', perigo: recusa,
    corpo: [el('p', {}, p.paciente.nome), corpo, campo({ nome: 'motivo', rotulo: recusa ? 'Motivo da recusa' : 'Resposta ao paciente', tipo: 'textarea', opcional: !recusa, required: recusa, ajuda: 'O paciente lê este texto na área dele.', maxlength: 2000 })],
    acao: (form) => api.post(`/admin/pedidos/${p.id}/responder`, { ...base, motivo: lerCampos(form).motivo }) });
  if (feito) { aviso(recusa ? 'Pedido recusado' : 'Pedido atendido'); listar(); }
}

async function atender(p) {
  if (p.tipo !== 'exclusao') {
    responder(p, { situacao: 'atendido' }, p.tipo === 'copia_prontuario' ? [alerta('info', 'Entregue a cópia por um meio seguro antes de marcar. A anotação privada precisa da sua avaliação.')] : [alerta('info', 'Faça a correção combinada antes de marcar como atendido.')]);
    return;
  }
  const feito = await dialogo({ titulo: 'Encerrar esta conta?', botao: 'Encerrar conta', perigo: true, enviando: 'Encerrando…', corpo: [
    el('p', {}, p.paciente.nome),
    alerta('erro', el('p', {}, 'Isto não pode ser desfeito:'), el('ul', {}, el('li', {}, 'a pessoa perde o acesso na hora;'), el('li', {}, 'as consultas futuras são canceladas;'), el('li', {}, 'sem prontuário, nome e contato são apagados. Com prontuário, ele fica guardado pelo prazo exigido.'))),
    campo({ nome: 'ciente', tipo: 'caixa', rotulo: 'Entendi e quero encerrar a conta' }),
    campo({ nome: 'motivo', rotulo: 'Resposta registrada', tipo: 'textarea', valor: 'Encerramos seu acesso. O prontuário fica guardado pelo prazo exigido e não será usado para outra finalidade.' })],
  acao: (form) => {
    const v = lerCampos(form);
    if (!v.ciente) throw Object.assign(new Error('Confirme para encerrar.'), { codigo: 'falta', campos: { ciente: 'Marque a caixa para encerrar a conta.' } });
    return api.post(`/admin/pedidos/${p.id}/responder`, { situacao: 'atendido', motivo: v.motivo, desativar_conta: true });
  } });
  if (feito) { aviso(feito.dados_removidos ? 'Conta encerrada e dados de contato removidos' : 'Conta encerrada. O prontuário continua guardado'); listar(); }
}
