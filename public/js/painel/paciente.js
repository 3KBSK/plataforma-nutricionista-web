import { $, desenho, el } from '../comum/dom.js';
import { api } from '../comum/api.js';
import { MODALIDADE, SITUACAO, TIPO, dataCurta, dataLonga, hora, idade, quando, telefone } from '../comum/formato.js';
import { alerta, aviso, botaoDeAcao, campo, carregar, dialogo, dialogoLink, ligarAbas, menuDeOpcoes, situacao, vazio } from '../comum/ui.js';
import { respostasEscritas } from '../comum/pre-consulta.js';
import { painelEvolucao } from './evolucao.js';
import { acoesDaConsulta, marcarConsulta } from './marcar.js';

const id = location.pathname.split('/').filter(Boolean).at(-1);
const topo = $('#topo');
let abasLigadas = false;
const atualizar = () => carregar(topo, () => api.get(`/admin/pacientes/${id}`), desenhar);
atualizar();

const PLANO = { rascunho: ['Rascunho', 'i-editar', 'aviso'], publicado: ['Publicado', 'i-ok', 'ok'], substituido: ['Substituído', 'i-historico', ''] };

function desenhar(d) {
  const p = d.paciente;
  const nome = p.nome_social || p.nome;
  document.title = `${nome} | Painel`;
  const r = d.pre_consulta.respostas ?? {};
  // “Nenhuma” não é alerta: só chama atenção o que muda a conduta.
  const haAlgo = (v) => v && !/^\s*(nenhum|nenhuma|não|nao)\s*\.?\s*$/i.test(v);
  const cuidados = [haAlgo(r.alergias) && `Alergias: ${r.alergias}`, haAlgo(r.intolerancias) && `Intolerâncias: ${r.intolerancias}`].filter(Boolean);
  topo.append(el('div', { classe: 'ficha-topo' },
    el('div', { classe: 'painel-topo' }, el('h1', {}, nome), el('div', { classe: 'acoes' },
      p.situacao === 'ativa' && el('button', { type: 'button', classe: 'botao', click: async () => { if (await marcarConsulta({ paciente: p })) atualizar(); } }, desenho('i-calendario-mais'), 'Marcar consulta'),
      p.situacao === 'ativa' && menuDeOpcoes('Mais ações do paciente', [[p.ativado ? 'Gerar link de nova senha' : 'Gerar link de ativação', 'i-chave', () => gerarLink(p)]]))),
    el('div', { classe: 'ficha-linha' }, p.nome_social && el('span', {}, `Registro: ${p.nome}`), el('span', {}, `${idade(p.nascimento)} anos, nascimento em ${dataCurta(p.nascimento)}`),
      el('span', {}, telefone(p.telefone)), el('span', {}, p.email), p.profissao && el('span', {}, p.profissao), p.cidade_uf && el('span', {}, p.cidade_uf)),
    p.situacao !== 'ativa' && alerta('aviso', 'Conta desativada. O prontuário continua guardado.'),
    cuidados.length > 0 && alerta('aviso', cuidados.map((t) => el('p', {}, t)))));

  $('#p-consultas').replaceChildren(d.consultas.length ? el('ul', { classe: 'lista' }, d.consultas.map((c) => el('li', {},
    el('div', {}, el('b', {}, quando(c.inicio)), el('span', { classe: 'secundario' }, `${TIPO[c.tipo]}, ${MODALIDADE[c.modalidade].toLowerCase()}`),
      c.situacao === 'agendada' && c.modalidade === 'online' && el('div', {}, d.termo_teleconsulta_aceito ? situacao('Termo aceito', 'i-ok', 'ok') : situacao('Falta aceitar o termo da teleconsulta', 'i-relogio', 'aviso'))),
    situacao(...SITUACAO[c.situacao]), el('span', { classe: 'linha-acoes' }, menuDeOpcoes(`Ações da consulta de ${dataLonga(c.inicio)}`, acoesDaConsulta(c, atualizar).slice(1))))))
    : vazio('Nenhuma consulta registrada.'));

  preConsulta(d.pre_consulta);
  planos(d.planos);
  painelEvolucao($('#p-evolucao'), { pacienteId: id, consultas: d.consultas, evolucoes: d.evolucoes });
  $('#abas').hidden = false;
  if (!abasLigadas) { ligarAbas($('[role="tablist"]')); abasLigadas = true; }
}

async function gerarLink(p) {
  const feito = await dialogo({ titulo: p.ativado ? 'Link de nova senha' : 'Link de ativação', botao: 'Gerar link', enviando: 'Gerando…', corpo: [
    el('p', {}, 'Antes, confirme por telefone ou pessoalmente que é o próprio paciente quem pede.'),
    campo({ nome: 'identidade_conferida', tipo: 'caixa', rotulo: `Conferi a identidade de ${p.nome}` })],
  acao: (form) => api.post(`/admin/pacientes/${id}/link-senha`, { identidade_conferida: $('input', form).checked }) });
  if (feito) dialogoLink('Link pronto', `Vale até ${quando(feito.expira_em).toLowerCase()} e só funciona uma vez.${p.ativado ? ' Ao usar, as sessões antigas são encerradas.' : ''}`, feito.link);
}

function preConsulta(pre) {
  const alvo = $('#p-pre');
  if (pre.situacao === 'nenhuma') { alvo.replaceChildren(vazio('O paciente ainda não começou a pré-consulta.')); return; }
  const versoes = pre.versoes ?? [];
  const texto = { enviada: `Enviada em ${pre.enviada_em ? quando(pre.enviada_em).toLowerCase() : ''}`, rascunho: 'Em rascunho, ainda não enviada', reaberta: 'Reaberta, esperando o paciente enviar de novo. Abaixo, a última versão enviada' }[pre.situacao];
  // Rascunho não chega ao painel; aberta ou reaberta, `respostas` já é a última versão enviada.
  const anteriores = pre.situacao === 'rascunho' ? versoes : versoes.slice(1);
  alvo.replaceChildren(el('section', {},
    el('div', { classe: 'acoes' }, situacao(texto, pre.situacao === 'enviada' ? 'i-ok' : 'i-relogio', pre.situacao === 'enviada' ? 'ok' : 'aviso'),
      pre.situacao === 'enviada' && botaoDeAcao('botao-2', 'Reabrir para o paciente', 'Reabrindo…', async () => {
        await api.post(`/admin/pacientes/${id}/pre-consulta/reabrir`); aviso('Pré-consulta reaberta'); atualizar();
      })),
    pre.situacao === 'rascunho' ? el('p', { classe: 'secundario' }, 'As respostas aparecem aqui depois que o paciente enviar.') : respostasEscritas(pre.respostas, 'h2')),
  ...anteriores.map((v) => el('details', {}, el('summary', { classe: 'elo' }, `Versão ${v.versao}, enviada em ${dataLonga(v.enviada_em)}`), respostasEscritas(v.respostas, 'h3'))));
}

function planos(itens) {
  const criar = (rotulo, corpo, tipo = '') => botaoDeAcao(tipo, rotulo, 'Criando…', async () => {
    const novo = await api.post(`/admin/pacientes/${id}/planos`, corpo);
    location.assign(`/painel/planos/${novo.id}`);
  });
  $('#p-planos').replaceChildren(el('section', {}, el('div', { classe: 'acoes' }, criar('Criar plano', {})),
    itens.length ? el('ul', { classe: 'lista' }, itens.map((p) => el('li', {},
      el('div', {}, el('b', {}, p.titulo), el('span', { classe: 'metadado' }, p.versao ? `Versão ${p.versao}, de ${dataLonga(p.publicado_em)}${p.recebido_em ? `. Recebido em ${dataLonga(p.recebido_em)}, ${hora(p.recebido_em)}` : '. Recebimento não confirmado'}` : 'O paciente ainda não vê')),
      situacao(...PLANO[p.situacao]), el('div', { classe: 'acoes' }, el('a', { classe: 'botao botao-2', href: `/painel/planos/${p.id}`, 'aria-label': `${p.situacao === 'rascunho' ? 'Editar' : 'Ver'} ${p.titulo}` }, p.situacao === 'rascunho' ? 'Editar' : 'Ver'),
        criar('Duplicar', { duplicar_de: p.id }, 'botao-3'))))) : vazio('Nenhum plano ainda.', null, 'm-prato')));
}
