// Datas sempre no fuso do consultório, não no do aparelho.
const FUSO = 'America/Sao_Paulo';
const formatador = (opcoes) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, ...opcoes });
const F = {
  hora: formatador({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
  semana: formatador({ weekday: 'long' }), curta: formatador({ weekday: 'short' }),
  mes: formatador({ month: 'short' }),
  longa: formatador({ day: 'numeric', month: 'long', year: 'numeric' }),
  diaMes: formatador({ day: 'numeric', month: 'long' }),
  data: formatador({ day: '2-digit', month: '2-digit', year: 'numeric' }),
};
const iso = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' });
const maiuscula = (v) => v[0].toUpperCase() + v.slice(1);
/** Aceita instante ISO ou dia AAAA-MM-DD (lido ao meio-dia, para não trocar de dia). */
const data = (v) => (typeof v === 'string' && v.length === 10 ? new Date(`${v}T12:00:00-03:00`) : new Date(v));

export const hora = (v) => F.hora.format(data(v));
export const diaDe = (v = Date.now()) => iso.format(data(v));
export const semana = (v) => maiuscula(F.semana.format(data(v)).replace('-feira', ''));
export const semanaCurta = (v) => F.curta.format(data(v)).replace('.', '');
export const mesCurto = (v) => F.mes.format(data(v)).replace('.', '');
export const dataLonga = (v) => F.longa.format(data(v));
export const diaMes = (v) => F.diaMes.format(data(v));
export const dataCurta = (v) => F.data.format(data(v));
export const diaExtenso = (v) => `${semana(v)}, ${dataLonga(v)}`;
export const quando = (v) => `${diaExtenso(v)}, às ${hora(v)}`;
export const somarDias = (dia, n) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const segundaDe = (dia) => somarDias(dia, -((new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7));

const partes = new Intl.DateTimeFormat('en-US', {
  timeZone: FUSO, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
});
/** Dia e hora do consultório para instante ISO UTC. */
export function paraIso(dia, horario) {
  const alvo = Date.parse(`${dia}T${horario}:00Z`);
  const p = Object.fromEntries(partes.formatToParts(alvo).map((x) => [x.type, Number(x.value)]));
  return new Date(alvo + (alvo - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute))).toISOString();
}

export function idade(nascimento) {
  const hoje = diaDe();
  return hoje.slice(0, 4) - nascimento.slice(0, 4) - (hoje.slice(5) < nascimento.slice(5) ? 1 : 0);
}

const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
export const numero = (v) => decimal.format(v);
/** "70,5" vira 70.5; vazio vira null; texto inválido segue como veio, para a API apontar o campo. */
export function lerNumero(v) {
  const limpo = v.trim();
  if (!limpo) return null;
  const n = Number(limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo);
  return Number.isFinite(n) ? n : limpo;
}
export const telefone = (v) => String(v ?? '').replace(/^55(?=\d{10,11}$)/, '').replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');

export const TIPO = { primeira: 'Primeira consulta', retorno: 'Retorno' };
/** Como o site chama cada tipo para o paciente. */
export const TIPO_SITE = { primeira: 'Primeira consulta', retorno: 'Segunda consulta' };
/** O atendimento é presencial: só a consulta online antiga traz a modalidade no nome. */
export const nomeDaConsulta = (c, nomes = TIPO) => `${nomes[c.tipo]}${c.modalidade === 'online' ? ', online' : ''}`;
/** situação: [texto, ícone, tom] */
export const SITUACAO = {
  agendada: ['Agendada', 'i-calendario', ''], realizada: ['Realizada', 'i-ok', 'ok'], faltou: ['Faltou', 'i-aviso', 'aviso'],
  cancelada_paciente: ['Cancelada pelo paciente', 'i-calendario-x', ''],
  cancelada_nutricionista: ['Cancelada pelo consultório', 'i-calendario-x', ''],
};
