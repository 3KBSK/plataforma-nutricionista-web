// Regras puras de agenda (docs/requisitos.md, seção 4). Nada aqui lê banco ou relógio.
export const FUSO = 'America/Sao_Paulo';
export const MINUTO = 60_000;
export const HORA = 60 * MINUTO;
export const DIA = 24 * HORA;
const PASSO = 15 * MINUTO;

const formato = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO, hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

function partes(instante) {
  return Object.fromEntries(formato.formatToParts(instante).map((p) => [p.type, p.value]));
}

export function diaLocal(instante) {
  const p = partes(instante);
  return `${p.year}-${p.month}-${p.day}`;
}

function deslocamento(ms) {
  const p = partes(ms);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}

/** "2027-01-10" + "09:00" no fuso do consultório → milissegundos UTC. */
export function localParaMs(dia, hora) {
  const comoUtc = Date.parse(`${dia}T${hora}:00Z`);
  const primeira = comoUtc - deslocamento(comoUtc);
  // Segunda passada: acerta horários perto de uma mudança de horário de verão.
  return comoUtc - deslocamento(primeira);
}

export function somarDias(dia, n) {
  return new Date(Date.parse(`${dia}T00:00:00Z`) + n * DIA).toISOString().slice(0, 10);
}

export const diaSemana = (dia) => new Date(`${dia}T00:00:00Z`).getUTCDay();

/** Início inclusivo e fim exclusivo, em ms: encostar não é sobrepor. */
export const sobrepoe = (a, b) => a.inicio < b.fim && b.inicio < a.fim;

/** Inícios possíveis de uma janela: os da grade fixa do tipo ou, sem grade, um a cada 15 min. */
function* iniciosDaJanela(dia, janela, { duracao, inicios = [] }) {
  const primeiro = localParaMs(dia, janela.inicio);
  // A consulta precisa caber; a preparação da sala pode passar do fim do atendimento.
  const ultimo = localParaMs(dia, janela.fim) - duracao * MINUTO;
  if (inicios.length) yield* inicios.map((h) => localParaMs(dia, h)).filter((i) => i >= primeiro && i <= ultimo);
  else for (let i = primeiro; i <= ultimo; i += PASSO) yield i;
}

/**
 * Horários de um dia, em ISO UTC: { livres, ocupados }.
 * `ocupados` (entrada): intervalos { inicio, fim } em ms (consultas já com o intervalo somado, e bloqueios).
 * `regras`: { duracao, intervalo } em minutos; `inicios` ("07:00") da grade fixa; `antecedencia_min_horas`, `antecedencia_max_dias`.
 */
export function gradeDoDia({ dia, modalidade, janelas, ocupados, agora, regras }) {
  const minimo = agora.getTime() + regras.antecedencia_min_horas * HORA;
  const maximo = agora.getTime() + regras.antecedencia_max_dias * DIA;
  const total = (regras.duracao + regras.intervalo) * MINUTO;
  const livres = new Set();
  const tomados = new Set();
  for (const janela of janelas) {
    if (janela.dia_semana !== diaSemana(dia)) continue;
    if (janela.modalidade !== 'ambas' && janela.modalidade !== modalidade) continue;
    for (const inicio of iniciosDaJanela(dia, janela, regras)) {
      if (inicio < minimo || inicio > maximo) continue;
      const pedido = { inicio, fim: inicio + total };
      (ocupados.some((o) => sobrepoe(pedido, o)) ? tomados : livres).add(inicio);
    }
  }
  const emIso = (lista) => [...lista].sort((a, b) => a - b).map((ms) => new Date(ms).toISOString());
  return { livres: emIso(livres), ocupados: emIso(tomados) };
}

export const horariosDoDia = (pedido) => gradeDoDia(pedido).livres;

/** Exatamente no limite ainda vale. */
export const dentroDoPrazo = (inicioIso, agora, horas) =>
  Date.parse(inicioIso) - agora.getTime() >= horas * HORA;

/** Mesmo instante, seis meses antes; 31/08 vira o último dia de fevereiro. */
export function seisMesesAntes(agora) {
  const d = new Date(agora);
  const dia = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - 6);
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(dia, ultimo));
  return d;
}

/** Retorno pelo site só com consulta realizada (nunca futura) nos últimos 6 meses. */
export const podeRetorno = (iniciosRealizados, agora) => {
  const limite = seisMesesAntes(agora).getTime();
  return iniciosRealizados.some((i) => Date.parse(i) >= limite && Date.parse(i) <= agora.getTime());
};
