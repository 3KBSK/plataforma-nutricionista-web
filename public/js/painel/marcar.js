// Marcar consulta: aberto pela agenda e pela ficha do paciente.
import { $, el } from '../comum/dom.js';
import { api } from '../comum/api.js';
import { MODALIDADE, TIPO, diaDe, hora, paraIso, quando } from '../comum/formato.js';
import { escolhaDeHorario } from '../comum/horarios.js';
import { aviso, campo, dialogo, falhou, lerCampos } from '../comum/ui.js';

/** Calendário de horários livres; escolher preenche dia e hora, que também podem ser digitados. */
function quandoCampos({ filtro, dia, horario = '' }) {
  const campos = el('div', { classe: 'dupla' },
    campo({ nome: 'dia', rotulo: 'Dia', tipo: 'date', valor: dia, required: true }), campo({ nome: 'inicio', rotulo: 'Hora', tipo: 'time', valor: horario, required: true, step: 300 }));
  const [campoDia, campoHora] = campos.querySelectorAll('input');
  const raiz = el('div', { classe: 'calendario-dialogo' });
  const calendario = escolhaDeHorario(raiz, {
    filtro, dia,
    aoEscolher(inicio) {
      if (!inicio) return;
      campoDia.value = diaDe(inicio);
      campoHora.value = hora(inicio);
      campoHora.dispatchEvent(new Event('change', { bubbles: true })); // limpa o erro, se havia
    },
  });
  campos.addEventListener('input', () => calendario.limpar());
  return { calendario, corpo: [raiz, el('h3', {}, 'Ou digite outro horário'), campos] };
}

export async function marcarConsulta({ paciente, dia = diaDe() } = {}) {
  let escolhido = paciente;
  const achados = el('div', { classe: 'achados', hidden: true });
  const busca = campo({ nome: 'paciente_id', rotulo: 'Paciente', tipo: 'text', ajuda: 'Digite parte do nome, e-mail ou telefone.', type: 'search' });
  let relogio;
  let pedido = 0;
  busca.addEventListener('input', (e) => {
    if (e.target.type === 'radio') return;
    escolhido = null;
    clearTimeout(relogio);
    relogio = setTimeout(async () => {
      const meu = ++pedido;
      const termo = e.target.value.trim();
      if (!termo) { achados.hidden = true; return; }
      const achou = await api.get(`/admin/pacientes?${new URLSearchParams({ busca: termo })}`).catch(() => ({ itens: [] }));
      if (meu !== pedido) return;
      const itens = achou.itens.filter((p) => p.situacao !== 'desativada');
      achados.hidden = false;
      achados.replaceChildren(...(itens.length ? itens.slice(0, 8).map((p) => el('label', { classe: 'opcao' },
        el('input', { type: 'radio', name: 'achado', change: () => { escolhido = p; } }), el('span', {}, p.nome, el('br'), el('span', { classe: 'metadado' }, p.email))))
        : [el('p', { classe: 'opcao' }, `Nenhum paciente com “${termo}”.`)]));
    }, 250);
  });

  const tipo = campo({ nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: TIPO });
  const modalidade = campo({ nome: 'modalidade', rotulo: 'Modalidade', tipo: 'select', opcoes: MODALIDADE });
  const { calendario, corpo } = quandoCampos({ dia, filtro: () => ({ tipo: $('select', tipo).value, modalidade: $('select', modalidade).value }) });
  for (const c of [tipo, modalidade]) c.addEventListener('change', () => calendario.recarregar());

  const feita = await dialogo({
    titulo: paciente ? `Marcar consulta para ${paciente.nome}` : 'Marcar consulta', botao: 'Marcar consulta', enviando: 'Marcando…',
    corpo: [!paciente && busca, !paciente && achados,
      el('div', { classe: 'dupla' }, tipo, modalidade),
      ...corpo, el('p', { classe: 'metadado' }, 'Digitando, você pode marcar fora da grade e sem antecedência. Só não pode sobrepor outra consulta ou bloqueio.')],
    acao: (form) => {
      if (!escolhido) throw Object.assign(new Error('Escolha o paciente.'), { codigo: 'falta', campos: { paciente_id: 'Escolha um paciente da lista.' } });
      const v = lerCampos(form);
      return api.post('/admin/consultas', { paciente_id: escolhido.id, tipo: v.tipo, modalidade: v.modalidade, inicio: paraIso(v.dia, v.inicio) });
    },
  });
  if (feita) aviso(`Consulta marcada: ${quando(feita.inicio).toLowerCase()}`);
  return feita;
}

/** Itens do menu de uma consulta; `depois` roda quando algo muda. */
export function acoesDaConsulta(c, depois) {
  const mudar = (corpo) => api.patch(`/admin/consultas/${c.id}`, corpo);
  const comecou = Date.parse(c.inicio) <= Date.now();
  const nome = c.paciente.nome;
  const situar = async (situacao, texto) => {
    try { await mudar({ situacao }); aviso(texto); depois(); } catch (erro) { falhou(erro); }
  };
  const remarcar = async () => {
    const { corpo } = quandoCampos({ dia: diaDe(c.inicio), horario: hora(c.inicio), filtro: () => ({ tipo: c.tipo, modalidade: c.modalidade }) });
    const feita = await dialogo({ titulo: `Remarcar ${nome}`, botao: 'Confirmar novo horário', enviando: 'Remarcando…',
      corpo: [el('p', {}, `Horário atual: ${quando(c.inicio).toLowerCase()}`), ...corpo],
      acao: (form) => { const v = lerCampos(form); return mudar({ inicio: paraIso(v.dia, v.inicio) }); } });
    if (feita) { aviso(`Remarcada para ${quando(feita.inicio).toLowerCase()}`); depois(); }
  };
  const cancelar = async () => {
    if (await dialogo({ titulo: 'Cancelar esta consulta?', botao: 'Cancelar consulta', perigo: true, voltar: 'Manter consulta', enviando: 'Cancelando…',
      corpo: [el('p', {}, `${nome}, ${quando(c.inicio).toLowerCase()}`), el('p', { classe: 'secundario' }, 'O horário volta a ficar livre. O site não avisa o paciente: combine com a pessoa.')],
      acao: () => mudar({ situacao: 'cancelada_nutricionista' }) })) { aviso('Consulta cancelada'); depois(); }
  };
  const video = async () => {
    if (await dialogo({ titulo: 'Link da videochamada', botao: 'Salvar link', enviando: 'Salvando…',
      corpo: [campo({ nome: 'link_video', rotulo: 'Link', tipo: 'url', valor: c.link_video, ajuda: 'Precisa começar com https://. O paciente vê no dia da consulta, depois de aceitar o termo.' })],
      acao: (form) => mudar({ link_video: lerCampos(form).link_video }) })) { aviso('Link salvo'); depois(); }
  };
  const aberta = c.situacao === 'agendada';
  return [
    ['Abrir ficha', 'i-ficha', `/painel/pacientes/${c.paciente.id}`],
    comecou && (aberta || c.situacao === 'faltou') && ['Marcar como realizada', 'i-ok', () => situar('realizada', 'Consulta realizada')],
    comecou && (aberta || c.situacao === 'realizada') && ['Marcar falta', 'i-aviso', () => situar('faltou', 'Falta registrada')],
    aberta && c.modalidade === 'online' && [c.link_video ? 'Trocar link do vídeo' : 'Adicionar link do vídeo', 'i-link', video],
    aberta && ['Remarcar', 'i-calendario-mais', remarcar],
    aberta && ['Cancelar consulta', 'i-calendario-x', cancelar, true],
  ];
}
