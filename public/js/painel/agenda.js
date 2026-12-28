import { $, $$, el } from '../comum/dom.js';
import { api } from '../comum/api.js';
import { MODALIDADE, SITUACAO, TIPO, diaDe, diaExtenso, diaMes, hora, segundaDe, semana, semanaCurta, somarDias } from '../comum/formato.js';
import { deslizante } from '../comum/deslizante.js';
import { carregar, menuDeOpcoes, situacao, vazio } from '../comum/ui.js';
import { acoesDaConsulta, marcarConsulta } from './marcar.js';

const area = $('#area');
const ir = $('#ir-para');
const url = new URLSearchParams(location.search);
const deslizarVer = deslizante($('.ver .abas-trilho'), () => $('.ver label:has(:checked)'));
let dia = /^\d{4}-\d{2}-\d{2}$/.test(url.get('dia')) ? url.get('dia') : diaDe();
let ver = url.get('ver') === 'semana' ? 'semana' : 'dia';

function mostrar() {
  const hoje = diaDe();
  const de = ver === 'semana' ? segundaDe(dia) : dia;
  history.replaceState(null, '', `?${new URLSearchParams({ dia, ver })}`);
  $('#titulo').textContent = ver === 'semana' ? `${diaMes(de)} a ${diaMes(somarDias(de, 6))}` : `${dia === hoje ? 'Hoje, ' : ''}${dia === hoje ? diaExtenso(dia).toLowerCase() : diaExtenso(dia)}`;
  ir.value = dia;
  $$('input[name="ver"]').forEach((r) => { r.checked = r.value === ver; });
  deslizarVer();
  const dias = ver === 'semana' ? 7 : 1;
  carregar(area, () => api.get(`/admin/agenda?${new URLSearchParams({ de, dias })}`), (d) => {
    if (ver === 'dia') area.append(listaDoDia(dia, d));
    else area.append(gradeDaSemana(de, d), el('div', { classe: 'semana-lista' }, Array.from({ length: 7 }, (_, i) => somarDias(de, i)).map((x) =>
      el('section', { classe: 'dia-agenda' }, el('h2', {}, `${semana(x)}, ${diaMes(x)}`), listaDoDia(x, d, true)))));
  });
}

const doDia = (itens, x) => itens.filter((c) => diaDe(c.inicio) === x);
const emAndamento = (c) => c.situacao === 'agendada' && Date.parse(c.inicio) <= Date.now() && Date.parse(c.fim) > Date.now();
const classe = (c) => `${emAndamento(c) ? ' agora' : ''}${c.situacao === 'agendada' ? '' : ' encerrada'}`;
const noDia = (b, x) => diaDe(b.inicio) <= x && diaDe(Date.parse(b.fim) - 1) >= x;

function listaDoDia(x, { itens, bloqueios }, resumida) {
  const consultas = doDia(itens, x);
  const bloqueadas = bloqueios.filter((b) => noDia(b, x));
  if (!consultas.length && !bloqueadas.length) {
    if (resumida) return el('p', { classe: 'secundario' }, 'Nenhuma consulta.');
    return vazio('Nenhuma consulta neste dia.', el('button', { type: 'button', classe: 'botao botao-2', click: () => marcar(x) }, 'Marcar consulta'));
  }
  return el('ul', { classe: 'linhas-agenda' },
    bloqueadas.map((b) => el('li', { classe: 'linha-agenda encerrada' }, el('span', { classe: 'numeros' }, trecho(b, x)), el('span', {}, `Bloqueado${b.motivo ? `: ${b.motivo}` : ''}`))),
    consultas.map((c) => el('li', { classe: `linha-agenda${classe(c)}` },
      el('span', { classe: 'numeros' }, `${hora(c.inicio)} às ${hora(c.fim)}`),
      el('a', { classe: 'quem', href: `/painel/pacientes/${c.paciente.id}` }, c.paciente.nome),
      el('span', {}, `${TIPO[c.tipo]}, ${MODALIDADE[c.modalidade].toLowerCase()}`),
      c.situacao !== 'agendada' ? situacao(...SITUACAO[c.situacao])
        : c.pre_consulta_enviada ? situacao('Pré-consulta enviada', 'i-ok', 'ok') : situacao('Falta pré-consulta', 'i-relogio', 'aviso'),
      el('span', { classe: 'linha-acoes' }, menuDeOpcoes(`Ações da consulta de ${c.paciente.nome}, ${hora(c.inicio)}`, acoesDaConsulta(c, mostrar))))));
}

const trecho = (b, x) => {
  const de = diaDe(b.inicio) < x ? '00:00' : hora(b.inicio);
  const ate = diaDe(b.fim) > x ? '24:00' : hora(b.fim);
  return de === '00:00' && ate === '24:00' ? 'Dia todo' : `${de} às ${ate}`;
};

function gradeDaSemana(de, { itens, bloqueios }) {
  const ALTURA = 64; // px por hora, igual às linhas do CSS
  const minutos = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
  const visiveis = itens.filter((c) => !c.situacao.startsWith('cancelada'));
  const comeco = Math.min(8, ...visiveis.map((c) => Number(hora(c.inicio).slice(0, 2))));
  const fim = Math.max(18, ...visiveis.map((c) => Math.ceil(minutos(hora(c.fim)) / 60)));
  const topo = (h) => (Math.min(Math.max(minutos(h), comeco * 60), fim * 60) - comeco * 60) * ALTURA / 60;
  const posto = (no, a, b) => { no.style.top = `${topo(a)}px`; no.style.height = `${Math.max(topo(b) - topo(a) - 2, 0)}px`; return no; };
  const fimDeSemana = [5, 6].some((i) => doDia(itens, somarDias(de, i)).length);
  const dias = Array.from({ length: fimDeSemana ? 7 : 5 }, (_, i) => somarDias(de, i));
  const alto = (no) => { no.style.height = `${(fim - comeco) * ALTURA}px`; return no; };

  const grade = el('div', { classe: 'semana-grade' }, el('div', { classe: 'semana-canto' }),
    dias.map((x) => el('div', { classe: `semana-cabeca${x === diaDe() ? ' hoje' : ''}` },
      el('a', { href: `?dia=${x}&ver=dia`, 'aria-label': diaExtenso(x), click: (e) => { e.preventDefault(); dia = x; ver = 'dia'; mostrar(); } }, x === diaDe() ? 'hoje' : semanaCurta(x), el('b', {}, String(Number(x.slice(8))))))),
    alto(el('div', { classe: 'semana-horas', 'aria-hidden': 'true' }, Array.from({ length: fim - comeco }, (_, i) => {
      const s = el('span', {}, `${String(comeco + i).padStart(2, '0')}:00`); s.style.top = `${i * ALTURA}px`; return s;
    }))),
    dias.map((x) => alto(el('div', { classe: 'semana-coluna' },
      bloqueios.filter((b) => noDia(b, x)).map((b) => posto(el('div', { classe: 'evento bloqueio' }, b.motivo || 'Bloqueado'),
        diaDe(b.inicio) < x ? '00:00' : hora(b.inicio), diaDe(b.fim) > x ? '24:00' : hora(b.fim))),
      doDia(visiveis, x).map((c) => posto(el('a', { classe: `evento${classe(c)}`, href: `/painel/pacientes/${c.paciente.id}`, title: `${hora(c.inicio)} ${c.paciente.nome}` },
        el('b', {}, c.paciente.nome), el('span', {}, `${hora(c.inicio)}, ${c.situacao === 'agendada' ? TIPO[c.tipo].toLowerCase() : SITUACAO[c.situacao][0].toLowerCase()}`)), hora(c.inicio), hora(c.fim)))))));
  grade.style.setProperty('--dias', dias.length);
  return grade;
}

async function marcar(x) {
  const feita = await marcarConsulta({ dia: x < diaDe() ? diaDe() : x });
  if (feita) { dia = diaDe(feita.inicio); mostrar(); }
}
$('#marcar').addEventListener('click', () => marcar(dia));
$('#antes').addEventListener('click', () => { dia = somarDias(dia, ver === 'semana' ? -7 : -1); mostrar(); });
$('#depois').addEventListener('click', () => { dia = somarDias(dia, ver === 'semana' ? 7 : 1); mostrar(); });
$('#hoje').addEventListener('click', () => { dia = diaDe(); mostrar(); });
ir.addEventListener('change', () => { if (ir.value) { dia = ir.value; mostrar(); } });
$$('input[name="ver"]').forEach((r) => r.addEventListener('change', () => { ver = r.value; mostrar(); }));
mostrar();
