import { $, $$, desenho, el } from '../comum/dom.js';
import { api } from '../comum/api.js';
import { diaDe, paraIso, quando } from '../comum/formato.js';
import { alerta, aoEnviar, avisarAoSair, aviso, botaoDeAcao, campo, carregar, dialogo, lerCampos, vazio } from '../comum/ui.js';

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
let sujo = false;
avisarAoSair(() => sujo);

const grade = $('#grade');
carregar(grade, () => api.get('/admin/disponibilidade'), ({ janelas }) => {
  const dias = [1, 2, 3, 4, 5, 6, 0].map((dia) => {
    const lista = el('div');
    const fechado = el('p', { classe: 'fechado' }, 'Não atende');
    const conferir = () => { fechado.hidden = lista.contains($('.janela', lista)); };
    const nova = (j) => {
      const linha = el('div', { classe: 'janela' }, campo({ nome: 'inicio', rotulo: 'Das', tipo: 'time', valor: j.inicio, required: true }), campo({ nome: 'fim', rotulo: 'Às', tipo: 'time', valor: j.fim, required: true }),
        campo({ nome: 'modalidade', rotulo: 'Modalidade', tipo: 'select', valor: j.modalidade, opcoes: { ambas: 'Presencial e online', presencial: 'Só presencial', online: 'Só online' } }));
      linha.dataset.dia = dia;
      linha.append(el('button', { type: 'button', classe: 'botao botao-3 botao-icone tirar', 'aria-label': `Remover horário de ${DIAS[dia].toLowerCase()}`, click: () => { linha.remove(); conferir(); sujo = true; adicionar.focus(); } }, desenho('i-excluir')));
      adicionar.before(linha);
      conferir();
      return linha;
    };
    const adicionar = el('button', { type: 'button', classe: 'botao botao-3', 'aria-label': `Adicionar horário em ${DIAS[dia].toLowerCase()}`, click: () => { sujo = true; $('input', nova({ inicio: '', fim: '', modalidade: 'ambas' })).focus(); } }, desenho('i-mais'), 'Adicionar horário');
    lista.append(fechado, adicionar);
    janelas.filter((j) => j.dia_semana === dia).forEach(nova);
    return el('div', { classe: 'dia-grade' }, el('b', {}, DIAS[dia]), lista);
  });
  const form = el('form', { input: () => { sujo = true; } }, dias, el('div', { classe: 'barra-salvar' }, el('button', { type: 'submit', classe: 'botao' }, 'Salvar horários')));
  const linhas = () => $$('.janela', form);
  aoEnviar(form, { enviando: 'Salvando…', acao: async () => {
    const enviadas = linhas().map((l) => ({ dia_semana: Number(l.dataset.dia), ...lerCampos(l) }));
    try {
      await api.put('/admin/disponibilidade', { janelas: enviadas });
      sujo = false;
      aviso('Horários salvos');
    } catch (erro) {
      // Dá nome único aos campos para o erro "janelas.2.fim" cair na linha certa.
      if (erro.campos) linhas().forEach((l, i) => $$('[data-campo]', l).forEach((c) => { const nome = c.dataset.campo; c.dataset.campo = `janelas.${i}.${nome}`; setTimeout(() => { c.dataset.campo = nome; }); }));
      throw erro;
    }
  } });
  grade.append(form);
});

const area = $('#bloqueios');
const listar = () => carregar(area, () => api.get('/admin/bloqueios'), ({ itens }) => {
  area.append(el('button', { type: 'button', classe: 'botao botao-2', click: bloquear }, desenho('i-bloquear'), 'Bloquear período'),
    itens.length ? el('ul', { classe: 'lista' }, itens.map((b) => el('li', {}, el('div', {}, el('b', {}, b.motivo || 'Bloqueio'), el('span', { classe: 'secundario' }, `De ${quando(b.inicio).toLowerCase()} até ${quando(b.fim).toLowerCase()}`)),
      botaoDeAcao('botao-3', 'Remover', 'Removendo…', async () => { await api.apagar(`/admin/bloqueios/${b.id}`); aviso('Bloqueio removido'); listar(); }))))
      : vazio('Nenhum bloqueio futuro.'));
});
listar();

async function bloquear() {
  const hoje = diaDe();
  let pedido;
  const conflitos = await dialogo({ titulo: 'Bloquear período', botao: 'Bloquear', enviando: 'Bloqueando…', corpo: [
    el('div', { classe: 'dupla' }, campo({ nome: 'dia_inicio', rotulo: 'Primeiro dia', tipo: 'date', valor: hoje, min: hoje, required: true }), campo({ nome: 'inicio', rotulo: 'Hora', tipo: 'time', valor: '00:00', required: true })),
    el('div', { classe: 'dupla' }, campo({ nome: 'dia_fim', rotulo: 'Último dia', tipo: 'date', valor: hoje, min: hoje, required: true }), campo({ nome: 'fim', rotulo: 'Hora', tipo: 'time', valor: '23:59', required: true })),
    campo({ nome: 'motivo', rotulo: 'Motivo', opcional: true, ajuda: 'Só você vê.', maxlength: 300 })],
  acao: async (form) => {
    const v = lerCampos(form);
    pedido = { inicio: paraIso(v.dia_inicio, v.inicio), fim: paraIso(v.dia_fim, v.fim), motivo: v.motivo };
    try { await api.post('/admin/bloqueios', pedido); return []; } catch (erro) { if (erro.codigo === 'ha_consultas') return erro.extras.conflitos; throw erro; }
  } });
  if (!conflitos) return;
  if (conflitos.length) {
    const feito = await dialogo({ titulo: 'Há consultas neste período', botao: 'Bloquear mesmo assim', enviando: 'Bloqueando…', corpo: [
      alerta('aviso', 'O bloqueio não cancela estas consultas. Elas continuam marcadas até você remarcar ou cancelar uma a uma.'),
      el('ul', { classe: 'lista' }, conflitos.map((c) => el('li', {}, el('div', {}, el('b', {}, c.paciente.nome), quando(c.inicio)))))],
    acao: () => api.post('/admin/bloqueios', { ...pedido, confirmar_conflitos: true }) });
    if (!feito) return;
  }
  aviso('Período bloqueado');
  listar();
}
