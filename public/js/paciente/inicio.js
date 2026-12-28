import { $, desenho, el } from '../comum/dom.js';
import { api } from '../comum/api.js';
import { MODALIDADE, SITUACAO, TIPO, dataLonga, diaExtenso, hora, quando } from '../comum/formato.js';
import { alerta, aviso, carregar, dialogo, localDaConsulta, situacao, vazio } from '../comum/ui.js';
import { refeicao } from '../comum/plano.js';

const area = $('#area');
const atualizar = () => carregar(area, async () => {
  const resumo = await api.get('/paciente/resumo');
  const plano = resumo.plano_atual && await api.get(`/paciente/planos/${resumo.plano_atual.id}`);
  return { ...resumo, plano };
}, desenhar);
atualizar();

/** A refeição de agora: a próxima do dia, ou a última se o dia acabou. */
function maisProxima(refeicoes) {
  const agora = hora(Date.now());
  const comHora = refeicoes.filter((r) => r.horario).sort((a, b) => a.horario.localeCompare(b.horario));
  return comHora.find((r) => r.horario >= agora) ?? comHora.at(-1) ?? refeicoes[0];
}

function cartaoConsulta(c, termo) {
  const faltaTermo = c.modalidade === 'online' && !termo.aceito;
  return el('div', { classe: 'folha proxima' },
    el('div', {}, el('p', { classe: 'proxima-dia' }, diaExtenso(c.inicio)), el('p', { classe: 'proxima-dia' }, `${hora(c.inicio)} às ${hora(c.fim)}`)),
    el('p', { classe: 'situacao' }, desenho(c.modalidade === 'online' ? 'i-video' : 'i-calendario'), `${TIPO[c.tipo]}, ${MODALIDADE[c.modalidade].toLowerCase()}`),
    c.modalidade === 'presencial' && localDaConsulta(),
    faltaTermo && alerta('aviso', el('p', {}, 'Para a consulta online, leia e aceite o termo da teleconsulta.'),
      el('button', { type: 'button', classe: 'botao', click: () => aceitarTermo(termo) }, 'Ler o termo')),
    c.link_video && /^https:/.test(c.link_video) ? el('a', { classe: 'botao', href: c.link_video, target: '_blank', rel: 'noopener' }, desenho('i-video'), 'Entrar na videochamada')
      : c.modalidade === 'online' && !faltaTermo && el('p', { classe: 'metadado' }, 'O link do vídeo aparece aqui no dia da consulta.'),
    c.pode_alterar ? el('div', { classe: 'acoes' }, el('a', { classe: 'botao botao-2', href: `/agendar?remarcar=${c.id}` }, 'Remarcar'),
      el('button', { type: 'button', classe: 'botao botao-3', click: () => cancelar(c) }, 'Cancelar consulta'))
      : el('p', { classe: 'secundario' }, 'O prazo para mudar pelo site terminou. ', el('a', { href: '/contato' }, 'Fale com o consultório'), '.'));
}

async function aceitarTermo(termo) {
  const caixa = el('input', { type: 'checkbox', id: 'aceite-termo', required: true, 'data-falta': 'Marque o aceite para continuar.' });
  if (await dialogo({ titulo: 'Termo da teleconsulta', botao: 'Aceitar termo', enviando: 'Registrando…',
    corpo: [el('div', { classe: 'termo', tabindex: '0' }, termo.texto),
      el('div', { classe: 'campo', 'data-campo': 'aceite' }, el('label', { classe: 'opcao', for: 'aceite-termo' }, caixa, el('span', {}, 'Li e aceito o termo da teleconsulta')))],
    acao: () => api.post('/paciente/termo-teleconsulta', { aceite: true }) })) { aviso('Termo aceito'); atualizar(); }
}

async function cancelar(c) {
  if (await dialogo({ titulo: 'Cancelar esta consulta?', botao: 'Cancelar consulta', perigo: true, voltar: 'Manter consulta', enviando: 'Cancelando…',
    corpo: [el('p', {}, quando(c.inicio)), el('p', { classe: 'secundario' }, 'O horário fica livre para outra pessoa na hora.')],
    acao: () => api.post(`/paciente/consultas/${c.id}/cancelar`) })) { aviso('Consulta cancelada'); atualizar(); }
}

/** Cancelada pelo consultório e ainda por vir: fica à vista até a data passar. */
const avisoDeCancelada = (c, semConsulta) => alerta('aviso', el('p', {}, `Sua consulta de ${quando(c.inicio).toLowerCase()} foi cancelada pelo consultório.`),
  semConsulta && el('a', { classe: 'botao', href: '/agendar' }, 'Marcar outra consulta'));

function desenhar(d) {
  const { plano } = d;
  const pre = d.pre_consulta.situacao;
  const outras = d.outras_proximas ?? [];
  const canceladaPorVir = (c) => c.situacao === 'cancelada_nutricionista' && Date.parse(c.fim) > Date.now();
  const canceladas = d.consultas_anteriores.filter(canceladaPorVir);
  const historico = d.consultas_anteriores.filter((c) => !canceladaPorVir(c));
  area.append(el('div', { classe: 'blocos' },
    el('div', {},
      el('section', { classe: 'bloco' }, el('h2', {}, 'Próxima consulta'),
        canceladas.map((c) => avisoDeCancelada(c, !d.proxima_consulta)),
        d.proxima_consulta ? [d.proxima_consulta, ...outras].map((c) => cartaoConsulta(c, d.termo_teleconsulta))
          : vazio('Você não tem consulta marcada.', !canceladas.length && el('a', { classe: 'botao', href: '/agendar' }, 'Agendar consulta')),
        el('p', { classe: 'metadado' }, 'O site não envia lembrete nem aviso por e-mail ou mensagem. Mudanças aparecem aqui.')),
      el('section', { classe: 'bloco' }, el('h2', {}, plano ? 'No seu plano agora' : 'Seu plano'),
        plano ? el('div', { classe: 'folha' }, el('p', { classe: 'metadado' }, plano.titulo), refeicao(maisProxima(plano.refeicoes), 'h3'),
          el('div', { classe: 'acoes' }, el('a', { classe: 'botao', href: `/minha-area/planos/${plano.id}` }, 'Ver plano completo')))
          : vazio('Seu plano aparece aqui depois da consulta.', null, 'm-prato'))),
    el('div', {},
      pre !== 'enviada' && el('section', { classe: 'bloco' }, el('h2', {}, 'Falta fazer'), el('div', { classe: 'folha pendencia' },
        situacao({ nenhuma: 'Falta pré-consulta', rascunho: 'Pré-consulta em rascunho', reaberta: 'Pré-consulta reaberta' }[pre], 'i-relogio', 'aviso'),
        el('p', {}, pre === 'reaberta' ? 'A nutricionista pediu para você revisar as respostas.' : 'Suas respostas ajudam a aproveitar melhor o tempo da consulta.'),
        el('a', { classe: 'botao botao-2', href: '/minha-area/pre-consulta' }, pre === 'nenhuma' ? 'Responder' : 'Continuar'))),
      historico.length > 0 && el('section', { classe: 'bloco' }, el('h2', {}, 'Histórico de consultas'), el('ul', { classe: 'lista' },
        historico.map((c) => el('li', {}, el('div', {}, el('b', {}, dataLonga(c.inicio)), el('span', { classe: 'metadado' }, `${TIPO[c.tipo]}, ${MODALIDADE[c.modalidade].toLowerCase()}`)),
          situacao(...SITUACAO[c.situacao]))))),
      pre === 'enviada' && el('p', {}, situacao('Pré-consulta enviada', 'i-ok', 'ok')))));
}
