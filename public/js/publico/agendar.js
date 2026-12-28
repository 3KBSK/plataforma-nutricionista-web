import { $, $$, el } from '../comum/dom.js';
import { api, sessao } from '../comum/api.js';
import { MODALIDADE, TIPO, diaDe, diaExtenso, hora, quando } from '../comum/formato.js';
import { deslizante } from '../comum/deslizante.js';
import { escolhaDeHorario, esquecerEscolha, guardarEscolha, lerEscolha } from '../comum/horarios.js';
import { botaoProgresso } from '../comum/progresso.js';
import { alerta, carregar, limparErros, localDaConsulta, mostrarErros } from '../comum/ui.js';

const remarcar = new URLSearchParams(location.search).get('remarcar');
const grade = $('.agendar-grade');
const resumo = $('#resumo');
const acoes = $('#resumo-acoes');
const erroResumo = $('#resumo-erro');
const passoTermo = $('#passo-termo');
const aceite = $('#aceite-termo');
const comTele = !document.documentElement.dataset.configVazias.split(' ').includes('teleconsulta_ativa');

const guardada = remarcar ? {} : lerEscolha();
const escolha = {
  tipo: TIPO[guardada.tipo] ? guardada.tipo : 'primeira',
  modalidade: comTele && guardada.modalidade === 'online' ? 'online' : 'presencial',
  inicio: guardada.inicio ?? null,
};
let filtroDaEscolha = { tipo: escolha.tipo, modalidade: escolha.modalidade }; // com que tipo e modalidade o horário foi escolhido
let usuario = null;
let area = null; // resumo do paciente
let consulta = null; // a que está sendo remarcada
let escolhaHorario;
let confirmar;

const espera = el('div');
grade.before(espera);
carregar(espera, async () => {
  usuario = await sessao;
  if (usuario?.papel === 'paciente') area = await api.get('/paciente/resumo');
}, montar);

function montar() {
  if (usuario?.papel === 'admin') {
    espera.append(alerta('info', 'Você entrou como nutricionista. ', el('a', { href: '/painel' }, 'Marque consultas pela agenda do painel')));
    return;
  }
  if (remarcar) {
    if (!usuario) { location.replace(`/entrar?volta=${encodeURIComponent('/minha-area')}`); return; }
    consulta = [area.proxima_consulta, ...(area.outras_proximas ?? [])].find((c) => String(c?.id) === remarcar);
    if (!consulta?.pode_alterar) {
      espera.append(alerta('aviso', el('p', {}, 'Esta consulta não pode mais ser remarcada pelo site.'), el('a', { href: '/contato' }, 'Fale com o consultório')));
      return;
    }
    Object.assign(escolha, { tipo: consulta.tipo, modalidade: consulta.modalidade });
    $('h1').textContent = 'Remarcar consulta';
    espera.append(alerta('info', `Horário atual: ${quando(consulta.inicio).toLowerCase()}. Ele continua seu até você confirmar o novo.`));
    $('#passo-tipo').hidden = true;
    $('#passo-modalidade').hidden = true;
  } else if (area?.proxima_consulta) {
    espera.append(alerta('info', el('p', {}, `Você já tem consulta marcada: ${quando(area.proxima_consulta.inicio).toLowerCase()}.`),
      el('a', { href: '/minha-area' }, 'Ver, remarcar ou cancelar na minha área')));
    return;
  }
  conferirRetorno();
  for (const nome of ['tipo', 'modalidade']) {
    for (const r of $$(`input[name="${nome}"]`)) {
      r.checked = r.value === escolha[nome];
      r.addEventListener('change', () => {
        escolha[nome] = r.value;
        conferirRetorno();
        escolhaHorario.recarregar();
        atualizar();
      });
    }
  }
  const trilho = $('#passo-modalidade .abas-trilho');
  deslizante(trilho, () => $('label:has(:checked)', trilho));
  aceite.addEventListener('change', () => limparErros(passoTermo));
  grade.hidden = false;
  escolhaHorario = escolhaDeHorario($('#escolha'), {
    filtro: () => ({ tipo: escolha.tipo, modalidade: escolha.modalidade }), inicial: escolha.inicio,
    aoEscolher(inicio, perdido) {
      escolha.inicio = inicio;
      erroResumo.replaceChildren();
      if (inicio) filtroDaEscolha = filtroAtual(); else explicarPerda(perdido);
      atualizar();
    },
  });
  atualizar();
  const tipoTrocado = $('#aviso-tipo').hasChildNodes();
  escolhaHorario.pronto.then(() => { if (usuario && !remarcar && escolha.inicio && !tipoTrocado) faltaConfirmar(); });
}

const filtroAtual = () => ({ tipo: escolha.tipo, modalidade: escolha.modalidade });

/** Voltou do cadastro com horário escolhido: vai direto ao que falta. No celular, os passos ficam recolhidos. */
function faltaConfirmar() {
  $('#t-resumo').textContent = 'Falta confirmar';
  $('#resumo-aviso').hidden = false;
  resumo.classList.add('falta');
  $('#resumo-mudar').addEventListener('click', () => { resumo.classList.remove('falta'); $('#conteudo').focus(); scrollTo(0, 0); });
  resumo.focus();
}

/** O horário saiu porque outra duração não cabe, porque a modalidade mudou ou porque alguém marcou antes. */
async function explicarPerda(perdido) {
  const agora = filtroAtual();
  const mudouTipo = filtroDaEscolha.tipo !== agora.tipo;
  let motivo = 'O horário que você tinha escolhido não está mais livre.';
  if (mudouTipo || filtroDaEscolha.modalidade !== agora.modalidade) {
    const antes = await api.get(`/horarios?${new URLSearchParams({ ...filtroDaEscolha, de: diaDe(perdido), dias: 1 })}`).catch(() => null);
    if (antes?.dias.some((d) => d.horarios.includes(perdido))) {
      motivo = mudouTipo ? `${TIPO[agora.tipo]} dura ${$('#passo-tipo').dataset[agora.tipo]} minutos e não cabe às ${hora(perdido)}.`
        : `Não há atendimento ${MODALIDADE[agora.modalidade].toLowerCase()} às ${hora(perdido)} desse dia.`;
    }
  }
  await sugerir('aviso', motivo, perdido);
}

/** Diz o que houve e oferece até três horários próximos. */
async function sugerir(tom, motivo, perdido) {
  const outras = await escolhaHorario.alternativas(perdido);
  if (escolha.inicio && escolha.inicio !== perdido) return; // já escolheu outro enquanto buscava
  erroResumo.replaceChildren(alerta(tom, el('p', {}, `${motivo} ${outras.length ? 'Escolha outro:' : 'Veja outro dia no calendário.'}`),
    outras.length && el('div', { classe: 'alternativas' }, outras.map((o) =>
      el('button', { type: 'button', classe: 'botao botao-2', click: () => { escolhaHorario.marcar(o.inicio); $('.botao', acoes)?.focus(); } }, o.texto)))));
}

function conferirRetorno() {
  const caixa = $('#aviso-tipo');
  caixa.replaceChildren();
  if (remarcar || escolha.tipo !== 'retorno' || !area || area.pode_retorno) return;
  escolha.tipo = 'primeira';
  $('input[value="primeira"]').checked = true;
  caixa.append(alerta('aviso', 'O retorno vale até 6 meses depois de uma consulta realizada. Deixamos “Primeira consulta” marcada.'));
}

function atualizar() {
  const { tipo, modalidade, inicio } = escolha;
  if (!remarcar) guardarEscolha(escolha);
  $('#resumo-dia').textContent = inicio ? `${diaExtenso(inicio)}, às ${hora(inicio)}` : 'Escolha um horário';
  $('#resumo-tipo').textContent = `${TIPO[tipo]}, ${MODALIDADE[modalidade].toLowerCase()}`;

  const termo = area?.termo_teleconsulta;
  passoTermo.hidden = !(usuario && !remarcar && modalidade === 'online' && inicio && termo && !termo.aceito);
  if (!passoTermo.hidden) $('#texto-termo').textContent = termo.texto;

  if (!inicio) { acoes.replaceChildren(); return; }
  if (!usuario) {
    acoes.replaceChildren(el('a', { classe: 'botao', href: '/criar-conta?volta=/agendar' }, 'Criar conta'),
      el('a', { classe: 'botao botao-2', href: '/entrar?volta=/agendar' }, 'Já tenho conta'));
    if (!$('.pede-conta')) acoes.before(el('p', { classe: 'secundario pede-conta' }, 'Para reservar, entre ou crie sua conta. O horário continua aqui.'));
    return;
  }
  if (!$('.progresso', acoes)) {
    const botao = el('button', { type: 'button', classe: 'botao botao-g botao-largo progresso' }, remarcar ? 'Confirmar novo horário' : 'Confirmar consulta');
    acoes.replaceChildren(botao);
    confirmar = botaoProgresso(botao, { feito: remarcar ? 'Horário alterado' : 'Consulta confirmada' });
    botao.addEventListener('click', enviar);
  }
}

async function enviar() {
  if (!passoTermo.hidden && !aceite.checked) {
    mostrarErros(passoTermo, { termo: 'Leia o termo e marque o aceite para confirmar.' });
    return;
  }
  const pedido = { ...escolha };
  erroResumo.replaceChildren();
  try {
    const feita = await confirmar(() => (remarcar ? api.post(`/paciente/consultas/${consulta.id}/remarcar`, { inicio: pedido.inicio })
      : api.post('/paciente/consultas', { ...pedido, ...(!passoTermo.hidden && { aceite_termo_teleconsulta: true }) })));
    if (feita) concluir(feita);
  } catch (erro) {
    await explicar(erro, pedido.inicio);
  }
}

async function explicar(erro, perdido) {
  if (!erro.codigo) console.error(erro);
  if (erro.codigo === 'horario_ocupado' || erro.campos?.inicio) {
    await sugerir('erro', 'Esse horário acabou de ser ocupado.', perdido);
    return;
  }
  if (erro.codigo === 'ja_tem_consulta') {
    erroResumo.replaceChildren(alerta('erro', el('p', {}, erro.message), el('a', { href: '/minha-area' }, 'Ir para minha área')));
    return;
  }
  if (erro.codigo === 'termo_necessario') { area = await api.get('/paciente/resumo'); atualizar(); }
  erroResumo.replaceChildren(alerta('erro', erro.message, Object.values(erro.campos ?? {}).map((t) => el('p', {}, t))));
}

function concluir(feita) {
  esquecerEscolha();
  espera.replaceChildren();
  $('.passos-agendar').inert = true;
  resumo.classList.remove('falta');
  $('#resumo-aviso').hidden = true;
  $('#t-resumo').textContent = 'Sua consulta';
  const online = feita.modalidade === 'online';
  const pendente = area.pre_consulta.situacao !== 'enviada';
  const resultado = el('div', { classe: 'resultado revelar', tabindex: '-1' },
    !online && localDaConsulta(),
    el('h3', {}, 'O que vem agora'),
    el('ol', {},
      pendente && el('li', {}, 'Responda à pré-consulta antes do dia.'),
      el('li', {}, online ? 'No dia, o link do vídeo aparece na sua área.' : 'Leve exames recentes e a lista de remédios e suplementos.'),
      el('li', {}, 'Se precisar, remarque ou cancele pela sua área.')),
    alerta('info', 'O site não envia e-mail nem mensagem. Para conferir dia e horário, abra Minha área.'),
    el('div', { classe: 'acoes' }, pendente && el('a', { classe: 'botao', href: '/minha-area/pre-consulta' }, 'Responder à pré-consulta'),
      el('a', { classe: `botao${pendente ? ' botao-2' : ''}`, href: '/minha-area' }, 'Ir para minha área')));
  resumo.append(resultado);
  resumo.classList.add('pronto');
  resultado.focus({ preventScroll: true });
  resumo.scrollIntoView({ block: 'nearest' });
}
