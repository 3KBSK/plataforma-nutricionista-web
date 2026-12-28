// Escolha de dia e horário livre: usada na home, no agendamento e na remarcação.
import { $, $$, desenho, el } from './dom.js';
import { api } from './api.js';
import { deslizante } from './deslizante.js';
import { diaDe, diaExtenso, diaMes, hora, quando, semanaCurta, somarDias } from './formato.js';
import { alerta } from './ui.js';

let grupos = 0;

/** `filtro()` devolve { tipo, modalidade }; `aoEscolher(inicio | null, perdido)` recebe a escolha ou o horário que deixou de servir. */
export function escolhaDeHorario(raiz, { filtro, aoEscolher, inicial = null, dia: abrirEm = null }) {
  const grupo = `h${++grupos}`;
  const hoje = diaDe();
  const primeiro = inicial ? diaDe(inicial) : abrirEm;
  let de = primeiro > somarDias(hoje, 6) ? primeiro : hoje;
  let escolhido = inicial;
  let diaAtual = primeiro;
  let dados = null;
  let pedido = 0;

  const titulo = el('p', {});
  const seta = (rotulo, icone, n) => el('button', { type: 'button', classe: 'botao botao-3 botao-icone', 'aria-label': rotulo, click: () => mudarSemana(n) }, desenho(icone));
  const antes = seta('Sete dias anteriores', 'i-esquerda', -7);
  const depois = seta('Próximos sete dias', 'i-direita', 7);
  const dias = el('div', { classe: 'dias' });
  const deslizar = deslizante(dias, () => $('.dia:has(:checked)', dias), { lembrar: true });
  const grade = el('div', { classe: 'grade-horarios' });
  const status = el('p', { classe: 'so-leitor', role: 'status' });
  raiz.replaceChildren(el('div', { classe: 'semana-topo' }, titulo, el('div', {}, antes, depois)),
    el('fieldset', {}, el('legend', { classe: 'so-leitor' }, 'Dia'), dias), grade, status);

  const escolher = (inicio) => { const antes = escolhido; escolhido = inicio; aoEscolher(inicio, inicio ? undefined : antes); };

  function mudarSemana(n) {
    de = somarDias(de, n) < hoje ? hoje : somarDias(de, n);
    diaAtual = null;
    buscar();
  }

  function desenharDias() {
    titulo.textContent = `${diaMes(de)} a ${diaMes(somarDias(de, 6))}`;
    antes.disabled = de <= hoje;
    const foco = dias.contains(document.activeElement);
    $$('.dia', dias).forEach((d) => d.remove()); // o cartão fica, para deslizar
    dias.append(...Array.from({ length: 7 }, (_, i) => {
      const dia = somarDias(de, i);
      const livres = dados?.dias.find((d) => d.dia === dia)?.horarios.length;
      return el('label', { classe: 'dia' },
        el('input', { type: 'radio', name: `${grupo}-dia`, value: dia, checked: dia === diaAtual, disabled: !livres,
          change: () => { diaAtual = dia; desenharHorarios(); } }),
        el('span', {}, el('span', { 'aria-hidden': 'true' }, dia === hoje ? 'hoje' : semanaCurta(dia)),
          el('b', { 'aria-hidden': 'true' }, String(Number(dia.slice(8)))), el('span', { classe: 'so-leitor' }, `${diaExtenso(dia)}, `),
          el('small', {}, livres === undefined ? '' : livres === 0 ? 'sem vaga' : livres === 1 ? '1 livre' : `${livres} livres`)));
    }));
    deslizar();
    if (foco) $(':checked', dias)?.focus();
  }

  function desenharHorarios() {
    const lista = dados.dias.find((d) => d.dia === diaAtual)?.horarios ?? [];
    const periodos = [['Manhã', lista.filter((h) => hora(h) < '12:00')], ['Tarde', lista.filter((h) => hora(h) >= '12:00')]];
    let ordem = 0;
    grade.replaceChildren(...periodos.filter(([, h]) => h.length).map(([nome, horarios]) =>
      el('fieldset', { classe: 'periodo' }, el('legend', {}, nome), el('div', { classe: 'horarios' }, horarios.map((inicio) => {
        const item = el('label', { classe: 'horario revelar' },
          el('input', { type: 'radio', name: `${grupo}-hora`, value: inicio, checked: inicio === escolhido, 'data-cheio': inicio === escolhido, change: (e) => { delete e.target.dataset.cheio; escolher(inicio); } }),
          el('span', {}, el('i', { classe: 'agua', 'aria-hidden': 'true' }), el('span', {}, hora(inicio))));
        item.style.animationDelay = `${Math.min(ordem++, 6) * 30}ms`;
        return item;
      })))));
    status.textContent = `${lista.length} horários em ${diaExtenso(diaAtual)}`;
  }

  function semVagas() {
    const proximo = dados.proximo_dia_livre;
    grade.replaceChildren(el('div', { classe: 'estado' }, el('p', {}, 'Não há horários livres nesta semana.'),
      proximo ? el('button', { type: 'button', classe: 'botao botao-2', click: () => { de = proximo; diaAtual = proximo; buscar(); } }, 'Ver a próxima semana com vaga')
        : el('p', { classe: 'secundario' }, 'Também não há vaga aberta nos próximos dias. ', el('a', { href: '/contato' }, 'Fale com o consultório'), '.')));
    status.textContent = 'Não há horários livres nesta semana.';
  }

  function reservarLugar() {
    dados = null;
    desenharDias();
    status.textContent = 'Buscando horários';
    grade.replaceChildren(el('div', { classe: 'periodo' }, el('p', { 'aria-hidden': 'true' }, 'Buscando horários…'),
      el('div', { classe: 'horarios' }, Array.from({ length: 12 }, () => el('div', { classe: 'horario-espera' })))));
  }

  async function buscar() {
    const meu = ++pedido;
    grade.setAttribute('aria-busy', 'true');
    const espera = setTimeout(reservarLugar, 200);
    try {
      const resposta = await api.get(`/horarios?${new URLSearchParams({ ...filtro(), de, dias: 7 })}`);
      if (meu !== pedido) return;
      dados = resposta;
      const livres = dados.dias.filter((d) => d.horarios.length);
      const naSemana = escolhido && diaDe(escolhido) >= de && diaDe(escolhido) <= somarDias(de, 6);
      if (naSemana && !livres.some((d) => d.horarios.includes(escolhido))) escolher(null);
      if (!livres.some((d) => d.dia === diaAtual)) diaAtual = livres[0]?.dia ?? null;
      desenharDias();
      if (diaAtual) desenharHorarios(); else semVagas();
    } catch (erro) {
      if (meu !== pedido) return;
      if (!erro.codigo) console.error(erro);
      dados = null;
      desenharDias();
      grade.replaceChildren(el('div', { classe: 'estado' }, alerta('erro', erro.message),
        el('button', { type: 'button', classe: 'botao botao-2', click: buscar }, 'Tentar de novo')));
    } finally {
      clearTimeout(espera);
      if (meu === pedido) grade.removeAttribute('aria-busy');
    }
  }

  return {
    /** Resolve quando a primeira semana chegou e a escolha inicial foi conferida. */
    pronto: buscar(),
    /** Mudou tipo ou modalidade: a escolha só fica se ainda couber. */
    recarregar() {
      if (escolhido && (diaDe(escolhido) < de || diaDe(escolhido) > somarDias(de, 6))) { diaAtual = diaDe(escolhido); de = diaAtual; }
      return buscar();
    },
    /** Até três livres mais perto do horário perdido, com a semana atualizada. */
    async alternativas(perdido) {
      await buscar();
      const longe = (h) => Math.abs(Date.parse(h) - Date.parse(perdido));
      return (dados?.dias ?? []).flatMap((d) => d.horarios).filter((h) => h !== perdido).sort((a, b) => longe(a) - longe(b)).slice(0, 3).sort()
        .map((inicio) => ({ inicio, texto: quando(inicio) }));
    },
    /** Desmarca sem avisar ninguém (hora digitada à mão no painel). */
    limpar() { escolhido = null; $$('.horario :checked', grade).forEach((r) => { r.checked = false; }); },
    marcar(inicio) { diaAtual = diaDe(inicio); escolher(inicio); desenharDias(); desenharHorarios(); },
  };
}

// A escolha atravessa a tela de entrar. Só tipo, modalidade e horário: nada de saúde.
const CHAVE = 'agendamento';
export const guardarEscolha = (escolha) => sessionStorage.setItem(CHAVE, JSON.stringify(escolha));
export const esquecerEscolha = () => sessionStorage.removeItem(CHAVE);
export function lerEscolha() {
  try {
    const { tipo, modalidade, inicio } = JSON.parse(sessionStorage.getItem(CHAVE));
    return { tipo, modalidade, inicio: Date.parse(inicio) > Date.now() ? inicio : null };
  } catch { return {}; }
}
