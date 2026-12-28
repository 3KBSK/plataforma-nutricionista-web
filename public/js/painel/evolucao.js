// Aba Evolução: histórico, tabela de medidas e registro. Sem cor de "bom" ou "ruim".
import { $, desenho, el } from '../comum/dom.js';
import { api } from '../comum/api.js';
import { MODALIDADE, TIPO, dataCurta, dataLonga, numero, quando } from '../comum/formato.js';
import { criarRascunho, podeSair } from '../comum/rascunho.js';
import { aviso, campo, carregar, dialogo, lerCampos, limparErros, mostrarErros, ocupar, situacao, vazio } from '../comum/ui.js';

const MEDIDAS = [['peso_kg', 'Peso (kg)'], ['altura_cm', 'Altura (cm)'], ['imc', 'IMC'], ['cintura_cm', 'Cintura (cm)'], ['quadril_cm', 'Quadril (cm)'], ['gordura_pct', 'Gordura (%)']];
const ORIGEM = { aferida: 'Aferida', autorreferida: 'Autorreferida' };
const META = { aberta: 'Aberta', cumprida: 'Cumprida', revista: 'Revista' };
const ENCERRAMENTO = { alta: 'Alta', abandono: 'Abandono', obito: 'Óbito' };
let aberto = null; // rascunho do registro na tela

export function painelEvolucao(alvo, contexto) {
  if (aberto) return; // não joga fora um registro aberto
  const { evolucoes, pacienteId } = contexto;
  const recarregar = () => carregar(alvo, () => api.get(`/admin/pacientes/${pacienteId}`), (d) => painelEvolucao(alvo, { ...contexto, evolucoes: d.evolucoes, consultas: d.consultas }));
  const abrir = (evolucao) => formulario(alvo, contexto, evolucao, recarregar);
  const comMedida = evolucoes.filter((e) => MEDIDAS.some(([c]) => typeof e[c] === 'number'));
  alvo.replaceChildren(
    el('section', {}, el('div', { classe: 'acoes' }, el('button', { type: 'button', classe: 'botao', click: () => abrir(null) }, desenho('i-evolucao'), 'Registrar evolução'))),
    ...(comMedida.length ? [el('section', {}, el('h2', {}, 'Medidas'), tabela(comMedida))] : []),
    evolucoes.length ? el('section', {}, el('h2', {}, 'Registros'), evolucoes.map((e) => registro(e, abrir, recarregar))) : vazio('Nenhuma evolução registrada.'));
}

const tabela = (lista) => el('div', { classe: 'rolavel folha', tabindex: '0', role: 'region', 'aria-label': 'Medidas por consulta' }, el('table', { classe: 'tabela' },
  el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Medida'), lista.map((e) => el('th', { scope: 'col', classe: 'n' }, dataCurta(e.data_hora), el('br'), ORIGEM[e.origem_medidas] ?? 'Sem origem')))),
  el('tbody', {}, MEDIDAS.filter(([c]) => lista.some((e) => typeof e[c] === 'number')).map(([c, nome]) => el('tr', {}, el('th', { scope: 'row' }, nome),
    lista.map((e) => el('td', { classe: 'n' }, typeof e[c] === 'number' ? numero(e[c]) : 'não medido')))))));

function registro(e, abrir, recarregar) {
  const par = (t, v, inteira) => v && el('div', { classe: inteira ? 'inteira' : undefined }, el('dt', {}, t), el('dd', {}, v));
  const adendo = async () => {
    if (await dialogo({ titulo: 'Registrar adendo', botao: 'Registrar adendo', enviando: 'Registrando…', corpo: [
      el('p', {}, 'O adendo entra com data e seu nome. O registro original não muda.'), campo({ nome: 'texto', rotulo: 'Texto do adendo', tipo: 'textarea', rows: 5, required: true })],
    acao: (form) => api.post(`/admin/evolucoes/${e.id}/adendos`, lerCampos(form)) })) { aviso('Adendo registrado'); recarregar(); }
  };
  return el('article', { classe: 'folha registro' },
    el('header', {}, el('div', {}, el('h3', {}, dataLonga(e.data_hora)), el('p', { classe: 'metadado' }, `${TIPO[e.tipo]}, ${MODALIDADE[e.modalidade].toLowerCase()}`)),
      e.situacao === 'rascunho' ? el('div', { classe: 'acoes' }, situacao('Rascunho', 'i-editar', 'aviso'), el('button', { type: 'button', classe: 'botao botao-2', click: () => abrir(e) }, 'Continuar'))
        : el('div', { classe: 'acoes' }, situacao('Finalizada', 'i-ok', 'ok'), el('button', { type: 'button', classe: 'botao botao-3', click: adendo }, desenho('i-adendo'), 'Registrar adendo'))),
    el('dl', { classe: 'ficha' }, par('Relato', e.relato, true), par('Triagem', e.triagem), par('Exame físico', e.exame_fisico),
      par('Exames', e.exames.map((x) => `${x.nome}: ${x.valor}${x.unidade ? ` ${x.unidade}` : ''}${x.data ? `, ${dataCurta(x.data)}` : ''}`).join('\n')),
      par('Diagnóstico nutricional', e.diagnostico), par('Conduta', e.conduta), par('Metas', e.metas.map((m) => `${m.texto} (${META[m.situacao].toLowerCase()})`).join('\n')),
      par('Próximo retorno', e.proximo_retorno && dataLonga(e.proximo_retorno)), par('Encerramento', ENCERRAMENTO[e.encerramento]), par('Anotação privada', e.anotacao_privada)),
    e.adendos.map((a) => el('div', { classe: 'adendo' }, el('p', { classe: 'metadado' }, `Adendo de ${quando(a.criado_em).toLowerCase()}, ${a.autor_nome}, ${a.autor_crn}`), el('p', { classe: 'linhas' }, a.texto))),
    e.situacao === 'finalizada' && el('p', { classe: 'metadado' }, `${e.autor_nome}, nutricionista, ${e.autor_crn}. Finalizada em ${quando(e.finalizada_em).toLowerCase()}.`));
}

/** Lista de linhas com adicionar e remover (exames e metas). */
function lista(nome, titulo, adicionar, classe, campos, valores) {
  const caixa = el('div');
  const nova = (valor = {}, foco) => {
    const linha = el('div', { classe: 'linha-lista' }, el('div', { classe: `campos ${classe}` }, campos.map((c) => campo({ ...c, valor: valor[c.nome] ?? c.valor }))));
    linha.append(el('button', { type: 'button', classe: 'botao botao-3 botao-icone', 'aria-label': `Remover ${titulo.toLowerCase()}`, click: () => { linha.remove(); aberto.mudou(); botao.focus(); } }, desenho('i-excluir')));
    caixa.append(linha);
    if (foco) $('input', linha).focus();
  };
  const botao = el('button', { type: 'button', classe: 'botao botao-3', click: () => { nova({}, true); aberto.mudou(); } }, desenho('i-mais'), adicionar);
  valores.forEach((v) => nova(v));
  const grupo = el('div', { 'data-campo': nome }, caixa, botao);
  grupo.ler = () => [...caixa.children].map(lerCampos).filter((v) => campos.some((c) => c.tipo !== 'select' && v[c.nome]));
  // Erro "exames.0.valor" vai para a linha certa.
  grupo.numerar = () => [...caixa.children].forEach((l, i) => { for (const c of l.querySelectorAll('[data-campo]')) c.dataset.campo = `${nome}.${i}.${c.dataset.campo.split('.').at(-1)}`; });
  grupo.restaurar = () => { for (const c of caixa.querySelectorAll('[data-campo]')) c.dataset.campo = c.dataset.campo.split('.').at(-1); };
  return grupo;
}

function formulario(alvo, { pacienteId, consultas, evolucoes }, evolucao, voltar) {
  let atual = evolucao;
  let incerta = false; // a criação foi pedida e a resposta não chegou
  const v = evolucao ?? {};
  const usaveis = consultas.filter((c) => ['agendada', 'realizada'].includes(c.situacao));
  const sugerida = evolucao ? evolucao.consulta_id : usaveis.find((c) => Date.parse(c.inicio) <= Date.now())?.id;
  const daConsulta = consultas.find((c) => c.id === sugerida);
  const texto = (nome, rotulo, extra) => campo({ nome, rotulo, tipo: 'textarea', valor: v[nome], ...extra });
  const medida = (nome, rotulo, unidade) => campo({ nome, rotulo, unidade, tipo: 'numero', valor: v[nome], opcional: true });
  const parte = (titulo, ...campos) => el('fieldset', { classe: 'parte' }, el('legend', {}, titulo), campos);
  const imc = el('p', { classe: 'secundario', role: 'status' });
  const exames = lista('exames', 'Exame', 'Adicionar exame', 'exame', [{ nome: 'nome', rotulo: 'Exame' }, { nome: 'valor', rotulo: 'Valor' }, { nome: 'unidade', rotulo: 'Unidade' }, { nome: 'data', rotulo: 'Data', tipo: 'date' }], v.exames ?? []);
  const metas = lista('metas', 'Meta', 'Adicionar meta', 'meta', [{ nome: 'texto', rotulo: 'Meta' }, { nome: 'situacao', rotulo: 'Situação', tipo: 'select', opcoes: META, valor: 'aberta' }], v.metas ?? []);
  const estado = el('p', { classe: 'metadado', role: 'status' }, evolucao ? 'Rascunho' : 'Ainda não salvo');
  const salvarBotao = el('button', { type: 'button', classe: 'botao botao-2', click: () => tentar(salvarBotao, 'Salvando…', () => rascunho.salvar({ exato: true })) }, 'Salvar rascunho');
  const finalizarBotao = el('button', { type: 'button', classe: 'botao', click: finalizar }, 'Finalizar evolução');

  const form = el('form', { classe: 'formulario', input: () => { rascunho.mudou(); calcular(); }, submit: (e) => e.preventDefault() },
    el('div', {}, el('h2', { tabindex: '-1' }, evolucao ? `Evolução de ${dataLonga(evolucao.data_hora)}` : 'Nova evolução'), el('p', { classe: 'secundario' }, 'Relato, diagnóstico e conduta são obrigatórios só para finalizar.')),
    parte('Atendimento',
      campo({ nome: 'consulta_id', rotulo: 'Consulta', tipo: 'select', valor: sugerida ?? '', opcoes: Object.fromEntries([['', 'Sem consulta vinculada'], ...usaveis.map((c) => [`c${c.id}`, `${quando(c.inicio)}, ${TIPO[c.tipo].toLowerCase()}`])]) }),
      el('div', { classe: 'dupla' }, campo({ nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: TIPO, valor: v.tipo ?? daConsulta?.tipo ?? 'primeira' }),
        campo({ nome: 'modalidade', rotulo: 'Modalidade', tipo: 'select', opcoes: MODALIDADE, valor: v.modalidade ?? daConsulta?.modalidade ?? 'presencial' })),
      texto('relato', 'Relato do paciente', { rows: 5 }), texto('triagem', 'Triagem ou nível de assistência', { opcional: true, rows: 2 })),
    parte('Medidas', campo({ nome: 'origem_medidas', rotulo: 'Origem das medidas', tipo: 'select', valor: v.origem_medidas ?? '', opcoes: { '': 'Não informada', ...ORIGEM } }),
      el('div', { classe: 'dupla' }, medida('peso_kg', 'Peso', 'kg'), medida('altura_cm', 'Altura', 'cm')), imc,
      el('div', { classe: 'dupla' }, medida('cintura_cm', 'Cintura', 'cm'), medida('quadril_cm', 'Quadril', 'cm')),
      el('div', { classe: 'dupla' }, medida('gordura_pct', 'Gordura corporal', '%'), campo({ nome: 'gordura_metodo', rotulo: 'Método', opcional: true, valor: v.gordura_metodo })),
      texto('exame_fisico', 'Exame físico nutricional', { opcional: true })),
    parte('Exames', exames),
    parte('Avaliação e conduta', texto('diagnostico', 'Diagnóstico nutricional'), texto('conduta', 'Conduta', { rows: 5 })),
    parte('Metas', metas),
    parte('Continuidade', el('div', { classe: 'dupla' }, campo({ nome: 'proximo_retorno', rotulo: 'Próximo retorno sugerido', tipo: 'date', opcional: true, valor: v.proximo_retorno }),
      campo({ nome: 'encerramento', rotulo: 'Encerramento do acompanhamento', tipo: 'select', valor: v.encerramento ?? '', opcoes: { '': 'Em acompanhamento', ...ENCERRAMENTO } })),
    texto('anotacao_privada', 'Anotação privada', { opcional: true, ajuda: 'Não entra na cópia automática. Avalie se houver pedido de prontuário.' })),
    el('div', { classe: 'barra-salvar' }, salvarBotao, finalizarBotao, el('button', { type: 'button', classe: 'botao botao-3', click: fechar }, 'Voltar aos registros'), estado));
  $('[name="consulta_id"]', form).value = sugerida ? `c${sugerida}` : '';

  function ler() {
    const d = lerCampos(form);
    return { ...d, consulta_id: d.consulta_id ? Number(d.consulta_id.slice(1)) : null };
  }
  function calcular() {
    const { peso_kg: p, altura_cm: a } = lerCampos(form);
    imc.textContent = p > 0 && a > 0 ? `IMC: ${numero(Math.round(p / (a / 100) ** 2 * 10) / 10)}` : 'O IMC aparece com peso e altura.';
  }
  /** Cria uma vez e depois só edita. Se a resposta da criação se perdeu, procura o rascunho antes de criar outro. */
  async function gravar(dados) {
    if (incerta) {
      const ficha = await api.get(`/admin/pacientes/${pacienteId}`);
      atual = ficha.evolucoes.find((e) => e.situacao === 'rascunho' && !evolucoes.some((x) => x.id === e.id)) ?? null;
      incerta = false;
    }
    try {
      atual = atual ? await api.put(`/admin/evolucoes/${atual.id}`, dados) : await api.post(`/admin/pacientes/${pacienteId}/evolucoes`, dados);
    } catch (erro) {
      incerta = !atual && (erro.status === 0 || erro.status >= 500);
      throw erro;
    }
  }
  const rascunho = criarRascunho({ ler, gravar, estado });
  async function tentar(botao, ocupado, acao) {
    limparErros(form);
    try { await ocupar(botao, ocupado, acao); return true; } catch (erro) { apontar(erro); return false; }
  }
  function apontar(erro) {
    if (!erro.codigo) console.error(erro);
    exames.numerar(); metas.numerar();
    mostrarErros(form, erro.campos, { resumo: true, mensagem: erro.codigo ? erro.message : 'Algo deu errado. Tente de novo.' });
    exames.restaurar(); metas.restaurar();
  }
  async function finalizar() {
    const d = ler();
    const faltas = Object.fromEntries(['relato', 'diagnostico', 'conduta'].filter((c) => !d[c]).map((c) => [c, 'Preencha antes de finalizar.']));
    if (Object.keys(faltas).length) { apontar({ codigo: 'faltam', campos: faltas }); return; }
    if (!await tentar(finalizarBotao, 'Salvando…', () => rascunho.salvar({ exato: true }))) return;
    await rascunho.parar();
    const feita = await dialogo({ titulo: 'Finalizar esta evolução?', botao: 'Finalizar evolução', enviando: 'Finalizando…',
      corpo: [el('p', {}, 'Depois de finalizar, o registro não pode ser editado. Correções entram como adendo, com data.')],
      acao: () => api.post(`/admin/evolucoes/${atual.id}/finalizar`) });
    if (feita) { aviso('Evolução finalizada'); sair(); } else rascunho.seguir();
  }
  async function fechar() {
    if (await podeSair()) sair();
  }
  function sair() { rascunho.encerrar(); aberto = null; voltar(); }
  aberto = rascunho;
  calcular();
  alvo.replaceChildren(form);
  $('h2', form).focus();
}
