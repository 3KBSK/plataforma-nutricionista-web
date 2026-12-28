// Pré-consulta e evolução: leitura e gravação com as regras de imutabilidade.
import { conflito, invalido, naoEncontrado } from './erros.js';
import { exigirEvolucaoCompleta, exigirPreConsultaCompleta } from './esquemas.js';
import { crn } from './configuracao.js';
import { exigirAutoria } from './planos.js';

export function lerPreConsulta(db, pacienteId) {
  const linha = db.prepare('SELECT situacao, respostas, enviada_em FROM pre_consultas WHERE paciente_id = ?').get(pacienteId);
  return linha ? { ...linha, respostas: JSON.parse(linha.respostas) } : { situacao: 'nenhuma', respostas: {}, enviada_em: null };
}

export const versoesPreConsulta = (db, pacienteId) =>
  db.prepare('SELECT versao, respostas, enviada_em FROM pre_consultas_versoes WHERE paciente_id = ? ORDER BY versao DESC')
    .all(pacienteId).map((v) => ({ ...v, respostas: JSON.parse(v.respostas) }));

/** Rascunho ou envio. Depois de enviada, o trigger do schema recusa (409 pre_consulta_enviada). */
export function gravarPreConsulta(db, pacienteId, respostas, agora, { enviar = false } = {}) {
  if (enviar) exigirPreConsultaCompleta(respostas);
  const preenchidas = JSON.stringify(respostas, (_, v) => v ?? undefined);
  const quando = agora.toISOString();
  db.prepare(`INSERT INTO pre_consultas (paciente_id, situacao, respostas, enviada_em, atualizado_em) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (paciente_id) DO UPDATE SET respostas = excluded.respostas, atualizado_em = excluded.atualizado_em,
      situacao = CASE WHEN excluded.situacao = 'enviada' THEN 'enviada' WHEN situacao = 'enviada' THEN 'rascunho' ELSE situacao END,
      enviada_em = coalesce(excluded.enviada_em, enviada_em)`)
    .run(pacienteId, enviar ? 'enviada' : 'rascunho', preenchidas, enviar ? quando : null, quando);
}

const TEXTOS = ['relato', 'triagem', 'gordura_metodo', 'exame_fisico', 'diagnostico', 'conduta', 'proximo_retorno', 'anotacao_privada'];
const COLUNAS = ['consulta_id', 'tipo', 'modalidade', ...TEXTOS, 'peso_kg', 'altura_cm', 'cintura_cm', 'quadril_cm',
  'gordura_pct', 'origem_medidas', 'exames', 'metas', 'encerramento'];

export function lerEvolucao(db, id) {
  const linha = db.prepare('SELECT * FROM evolucoes WHERE id = ?').get(id);
  if (!linha) throw naoEncontrado();
  const { autor_id, ...e } = linha;
  return {
    ...e,
    exames: JSON.parse(e.exames), metas: JSON.parse(e.metas),
    adendos: db.prepare('SELECT id, texto, autor_nome, autor_crn, criado_em FROM evolucao_adendos WHERE evolucao_id = ? ORDER BY id').all(id),
  };
}

export const listarEvolucoes = (db, pacienteId) =>
  db.prepare('SELECT id FROM evolucoes WHERE paciente_id = ? ORDER BY data_hora DESC, id DESC').all(pacienteId)
    .map(({ id }) => lerEvolucao(db, id));

/** Cria (sem id) ou edita um rascunho, gravando só os campos enviados. Em transação. */
export function salvarEvolucao(db, { id, pacienteId, dados, usuario, agora }) {
  const atual = id ? lerEvolucao(db, id) : { exames: [], metas: [] };
  if (atual.situacao === 'finalizada') {
    throw conflito('evolucao_imutavel', 'Evolução finalizada não é editada. Registre um adendo.');
  }
  const paciente = id ? atual.paciente_id : pacienteId;
  const v = { ...atual, ...dados };
  let consulta = null;
  if (v.consulta_id) {
    consulta = db.prepare('SELECT tipo, modalidade, inicio FROM consultas WHERE id = ? AND paciente_id = ?').get(v.consulta_id, paciente);
    if (!consulta) throw invalido({ consulta_id: 'Escolha uma consulta deste paciente.' });
  }
  v.tipo ??= consulta?.tipo;
  v.modalidade ??= consulta?.modalidade;
  if (!v.tipo || !v.modalidade) {
    throw invalido(Object.fromEntries(['tipo', 'modalidade'].filter((c) => !v[c]).map((c) => [c, 'Preencha este campo.'])));
  }
  for (const c of TEXTOS) v[c] ??= '';
  v.exames = JSON.stringify(v.exames ?? []);
  v.metas = JSON.stringify(v.metas ?? []);
  const valores = COLUNAS.map((c) => v[c] ?? null);
  const quando = agora.toISOString();
  if (id) {
    db.prepare(`UPDATE evolucoes SET ${COLUNAS.map((c) => `${c} = ?`).join(', ')}, data_hora = ?, atualizado_em = ? WHERE id = ?`)
      .run(...valores, consulta?.inicio ?? atual.data_hora, quando, id);
    return id;
  }
  return Number(db.prepare(`INSERT INTO evolucoes (paciente_id, autor_id, data_hora, criado_em, atualizado_em, ${COLUNAS.join(', ')})
    VALUES (?, ?, ?, ?, ?${', ?'.repeat(COLUNAS.length)})`)
    .run(paciente, usuario.id, consulta?.inicio ?? quando, quando, quando, ...valores).lastInsertRowid);
}

export function finalizarEvolucao(db, id, config, agora) {
  const atual = lerEvolucao(db, id);
  if (atual.situacao === 'finalizada') throw conflito('evolucao_imutavel', 'Esta evolução já foi finalizada.');
  exigirEvolucaoCompleta(atual);
  exigirAutoria(config);
  db.prepare(`UPDATE evolucoes SET situacao = 'finalizada', finalizada_em = ?, atualizado_em = ?, autor_nome = ?, autor_crn = ? WHERE id = ?`)
    .run(agora.toISOString(), agora.toISOString(), config.nome_profissional, crn(config), id);
}

export function criarAdendo(db, id, { texto, usuario, config, agora }) {
  lerEvolucao(db, id);
  exigirAutoria(config);
  return Number(db.prepare(`INSERT INTO evolucao_adendos (evolucao_id, texto, autor_id, autor_nome, autor_crn, criado_em)
    VALUES (?, ?, ?, ?, ?, ?)`).run(id, texto, usuario.id, config.nome_profissional, crn(config), agora.toISOString()).lastInsertRowid);
}
