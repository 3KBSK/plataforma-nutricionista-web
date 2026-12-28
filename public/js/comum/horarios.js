// Escolha de dia e horário: usada no agendamento, na remarcação e no painel.
import { $, $$, desenho, el } from './dom.js';
import { api } from './api.js';
import { deslizante } from './deslizante.js';
import { diaDe, diaExtenso, diaMes, hora, mesCurto, quando, semanaCurta, somarDias } from './formato.js';
import { alerta } from './ui.js';

const PERIODO = 21; // dias buscados de cada vez
let grupos = 0;

/** `filtro()` devolve { tipo, modalidade }; `aoEscolher(inicio | null, perdido)` recebe a escolha ou o horário que deixou de servir. */
export function escolhaDeHorario(raiz, { filtro, aoEscolher, inicial = null, dia: abrirEm = null }) {
  const grupo = `h${++grupos}`;
  const hoje = diaDe();
  const primeiro = inicial ? diaDe(inicial) : abrirEm;
  let de = primeiro > somarDias(hoje, PERIODO - 1) ? primeiro : hoje;
  let escolhido = inicial;
  let diaAtual = primeiro;
  let dados = null;
  let pedido = 0;

  const fim = () => somarDias(de, PERIODO - 1);
  const titulo = el('p', {});
  const seta = (rotulo, icone, n) => el('button', { type: 'button', classe: 'botao botao-3 botao-icone', 'aria-label': rotulo, click: () => mudarPeriodo(n) }, desenho(icone));
  const antes = seta('Dias anteriores', 'i-esquerda', -PERIODO);
  const depois = seta('Próximos dias', 'i-direita', PERIODO);
  const dias = el('div', { classe: 'dias' });
  const cartaoDoDia = () => $('.dia:has(:checked)', dias);
  const deslizar = deslizante(dias, cartaoDoDia, { lembrar: true });
  const grade = el('div', { classe: 'grade-horarios' });
  const status = el('p', { classe: 'so-leitor', role: 'status' });
  raiz.replaceChildren(el('div', { classe: 'semana-topo' }, titulo, el('div', {}, antes, depois)),
    el('fieldset', {}, el('legend', { classe: 'so-leitor' }, 'Dia'), dias), grade, status);

  const escolher = (inicio) => { const perdido = escolhido; escolhido = inicio; aoEscolher(inicio, inicio ? undefined : perdido); };

  /** Deixa o dia escolhido à vista na faixa, que rola para o lado. */
  function mostrarDia(comportamento) {
    const cartao = cartaoDoDia();
    if (cartao) dias.scrollTo({ left: cartao.offsetLeft - (dias.clientWidth - cartao.offsetWidth) / 2, behavior: comportamento });
  }

  function mudarPeriodo(n) {
    de = somarDias(de, n) < hoje ? hoje : somarDias(de, n);
    diaAtual = null;
    buscar();
  }

  function desenharDias() {
    titulo.textContent = `${diaMes(de)} a ${diaMes(fim())}`;
    antes.disabled = de <= hoje;
    const foco = dias.contains(document.activeElement);
    $$('.dia, .dia-espera', dias).forEach((d) => d.remove()); // o cartão fica, para deslizar
    // Só os dias em que há atendimento; o que já encheu continua à vista, sem clique.
    dias.append(...(dados ? dados.dias.filter((d) => d.horarios.length || d.ocupados?.length).map(({ dia, horarios }) =>
      el('label', { classe: 'dia' },
        el('input', { type: 'radio', name: `${grupo}-dia`, value: dia, checked: dia === diaAtual, disabled: !horarios.length,
          change: () => { diaAtual = dia; desenharHorarios(); mostrarDia(matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'); } }),
        el('span', {}, el('span', { 'aria-hidden': 'true' }, dia === hoje ? 'hoje' : semanaCurta(dia)),
          el('b', { 'aria-hidden': 'true' }, String(Number(dia.slice(8)))), el('span', { 'aria-hidden': 'true' }, mesCurto(dia)),
          el('span', { classe: 'so-leitor' }, `${diaExtenso(dia)}${horarios.length ? '' : ', sem vaga'}`))))
      : Array.from({ length: 12 }, () => el('div', { classe: 'dia-espera' }))));
    deslizar();
    mostrarDia('instant');
    if (foco) $(':checked', dias)?.focus({ preventScroll: true });
  }

  function desenharHorarios() {
    const { horarios: livres = [], ocupados = [] } = dados.dias.find((d) => d.dia === diaAtual) ?? {};
    grade.replaceChildren(el('fieldset', {}, el('legend', { classe: 'so-leitor' }, 'Horário'),
      el('div', { classe: 'horarios' }, [...livres, ...ocupados].sort().map((inicio) => {
        const ocupado = !livres.includes(inicio);
        return el('label', { classe: 'horario' },
          el('input', { type: 'radio', name: `${grupo}-hora`, value: inicio, checked: inicio === escolhido, disabled: ocupado, change: () => escolher(inicio) }),
          el('span', {}, hora(inicio), ocupado && el('small', {}, 'Ocupado')));
      }))));
    status.textContent = `${livres.length === 1 ? '1 horário livre' : `${livres.length} horários livres`} em ${diaExtenso(diaAtual)}`;
  }

  function semVagas() {
    const proximo = dados.proximo_dia_livre;
    grade.replaceChildren(el('div', { classe: 'estado' }, el('p', {}, 'Não há horários livres neste período.'),
      proximo ? el('button', { type: 'button', classe: 'botao botao-2', click: () => { de = proximo; diaAtual = proximo; buscar(); } }, 'Ver o próximo dia com vaga')
        : el('p', { classe: 'secundario' }, 'Também não há vaga aberta nos próximos dias. ', el('a', { href: '/contato' }, 'Fale com o consultório'), '.')));
    status.textContent = 'Não há horários livres neste período.';
  }

  function reservarLugar() {
    dados = null;
    desenharDias();
    status.textContent = 'Buscando horários';
    grade.replaceChildren(el('div', { classe: 'horarios' }, Array.from({ length: 6 }, () => el('div', { classe: 'horario-espera' }))));
  }

  async function buscar() {
    const meu = ++pedido;
    grade.setAttribute('aria-busy', 'true');
    const espera = setTimeout(reservarLugar, 200);
    try {
      const resposta = await api.get(`/horarios?${new URLSearchParams({ ...filtro(), de, dias: PERIODO })}`);
      if (meu !== pedido) return;
      dados = resposta;
      const livres = dados.dias.filter((d) => d.horarios.length);
      const noPeriodo = escolhido && diaDe(escolhido) >= de && diaDe(escolhido) <= fim();
      if (noPeriodo && !livres.some((d) => d.horarios.includes(escolhido))) escolher(null);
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
    /** Resolve quando os primeiros dias chegaram e a escolha inicial foi conferida. */
    pronto: buscar(),
    /** Mudou tipo ou modalidade: a escolha só fica se ainda couber. */
    recarregar() {
      if (escolhido && (diaDe(escolhido) < de || diaDe(escolhido) > fim())) { diaAtual = diaDe(escolhido); de = diaAtual; }
      return buscar();
    },
    /** Até três livres mais perto do horário perdido, com a agenda atualizada. */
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
