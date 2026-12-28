// Agenda sobre o banco: as regras puras ficam em horarios.js; o trigger do schema é a última barreira.
import { conflito, invalido } from './erros.js';
import {
  DIA, MINUTO, dentroDoPrazo, diaLocal, gradeDoDia, horariosDoDia, localParaMs, podeRetorno, somarDias,
} from './horarios.js';

export const COLUNAS_CONSULTA = 'c.id, c.paciente_id, c.tipo, c.modalidade, c.inicio, c.fim, c.situacao, c.link_video';

export const regrasDe = (config, tipo) => ({
  duracao: config[`duracao_${tipo}`], intervalo: config.intervalo_min,
  inicios: config[`inicios_${tipo}`]?.split(' ').filter(Boolean) ?? [],
  antecedencia_min_horas: config.antecedencia_min_horas, antecedencia_max_dias: config.antecedencia_max_dias,
});

const emMs = (linhas) => linhas.map((l) => ({ inicio: Date.parse(l.inicio), fim: Date.parse(l.fim) }));

function bloqueiosEntre(db, de, ate) {
  return emMs(db.prepare('SELECT inicio, fim FROM bloqueios WHERE fim > ? AND inicio < ?').all(de, ate));
}

function consultasEntre(db, de, ate, exceto = 0) {
  return emMs(db.prepare(`SELECT inicio, ocupado_ate AS fim FROM consultas
    WHERE situacao IN ('agendada', 'realizada') AND ocupado_ate > ? AND inicio < ? AND id <> ?`).all(de, ate, exceto));
}

const ocupadosEntre = (db, de, ate, exceto) => [...consultasEntre(db, de, ate, exceto), ...bloqueiosEntre(db, de, ate)];

const janelasDe = (db) => db.prepare('SELECT dia_semana, inicio, fim, modalidade FROM disponibilidade').all();
const iso = (ms) => new Date(ms).toISOString();

export function horariosLivres(db, config, { tipo, modalidade, de, dias, agora }) {
  const janelas = modalidade === 'online' && !config.teleconsulta_ativa ? [] : janelasDe(db);
  const hoje = diaLocal(agora);
  const limite = diaLocal(new Date(agora.getTime() + config.antecedencia_max_dias * DIA));
  const ocupados = ocupadosEntre(db, agora.toISOString(), iso(localParaMs(somarDias(limite, 2), '00:00')));
  const regras = regrasDe(config, tipo);
  const doDia = (dia) => (dia < hoje || dia > limite ? { livres: [], ocupados: [] }
    : gradeDoDia({ dia, modalidade, janelas, ocupados, agora, regras }));

  // Os tomados só fazem sentido na grade fixa, e saem sem dizer se é consulta ou bloqueio.
  const lista = Array.from({ length: dias }, (_, i) => somarDias(de, i)).map((dia) => {
    const { livres, ocupados: tomados } = doDia(dia);
    return { dia, horarios: livres, ocupados: regras.inicios.length ? tomados : [] };
  });
  let proximo = lista.find((d) => d.horarios.length)?.dia ?? null;
  for (let dia = de < hoje ? hoje : de; !proximo && dia <= limite; dia = somarDias(dia, 1)) {
    if (doDia(dia).livres.length) proximo = dia;
  }
  return { dias: lista, proximo_dia_livre: proximo };
}

const ocupado = () => conflito('horario_ocupado', 'Esse horário acabou de ser ocupado. Escolha outro.');

/** Confere um horário pedido pelo site. Chamar na mesma transação que grava. */
export function conferirHorarioDoSite(db, config, { tipo, modalidade, inicio, agora, exceto }) {
  const regras = regrasDe(config, tipo);
  const comeco = Date.parse(inicio);
  const termino = comeco + (regras.duracao + regras.intervalo) * MINUTO;
  const ocupados = ocupadosEntre(db, inicio, iso(termino), exceto);
  if (ocupados.length) throw ocupado();
  const livres = horariosDoDia({
    dia: diaLocal(new Date(comeco)), modalidade, janelas: janelasDe(db), ocupados, agora, regras,
  });
  if (!livres.includes(inicio)) throw invalido({ inicio: 'Esse horário não está disponível. Escolha outro da lista.' });
  return { fim: iso(comeco + regras.duracao * MINUTO), intervalo: regras.intervalo };
}

/** A nutricionista ignora grade e antecedência, nunca conflito, bloqueio ou data passada. */
export function conferirHorarioDoPainel(db, config, { tipo, inicio, agora, exceto }) {
  const regras = regrasDe(config, tipo);
  const comeco = Date.parse(inicio);
  if (comeco < agora.getTime()) throw invalido({ inicio: 'Escolha um horário futuro.' });
  const fim = iso(comeco + regras.duracao * MINUTO);
  if (bloqueiosEntre(db, inicio, fim).length) {
    throw conflito('horario_ocupado', 'Esse período está bloqueado. Remova o bloqueio ou escolha outro horário.');
  }
  if (consultasEntre(db, inicio, iso(comeco + (regras.duracao + regras.intervalo) * MINUTO), exceto).length) {
    throw conflito('horario_ocupado', 'Já existe consulta nesse horário.');
  }
  return { fim, intervalo: regras.intervalo };
}

export function pacientePodeRetorno(db, pacienteId, agora) {
  const realizadas = db.prepare(`SELECT inicio FROM consultas WHERE paciente_id = ? AND situacao = 'realizada'
    ORDER BY inicio DESC LIMIT 1`).all(pacienteId);
  return podeRetorno(realizadas.map((c) => c.inicio), agora);
}

export function inserirConsulta(db, { paciente_id, tipo, modalidade, inicio, fim, intervalo, agora, usuario }) {
  const agoraIso = agora.toISOString();
  return Number(db.prepare(`INSERT INTO consultas
    (paciente_id, tipo, modalidade, inicio, fim, intervalo_min, criado_em, atualizado_em, atualizado_por)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(paciente_id, tipo, modalidade, inicio, fim, intervalo, agoraIso, agoraIso, usuario.id).lastInsertRowid);
}

export function consultaParaJson(c, { config, agora, admin = false, termoAceito = false }) {
  const saida = {
    id: c.id, tipo: c.tipo, modalidade: c.modalidade, inicio: c.inicio, fim: c.fim, situacao: c.situacao,
    pode_alterar: c.situacao === 'agendada' && (admin || dentroDoPrazo(c.inicio, agora, config.cancelamento_horas)),
  };
  const noDia = c.situacao === 'agendada' && diaLocal(new Date(c.inicio)) === diaLocal(agora);
  if (c.link_video && (admin || (noDia && termoAceito))) saida.link_video = c.link_video;
  return saida;
}
