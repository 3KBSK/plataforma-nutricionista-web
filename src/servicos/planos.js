import { randomInt } from 'node:crypto';
import { conflito, invalido, naoEncontrado } from './erros.js';
import { conferirPlano, exigirPlanoPublicavel } from './esquemas.js';
import { crn } from './configuracao.js';

const NUTRIENTES = ['energia_kcal', 'proteina_g', 'carboidrato_g', 'gordura_g', 'fibra_g'];
const TEXTOS = ['objetivo', 'orientacoes', 'consistencia'];
const COLUNAS = ['titulo', 'vigencia_inicio', 'vigencia_fim', ...TEXTOS, 'meta_agua_ml', ...NUTRIENTES,
  'ocultar_valores', 'evolucao_id'];

/** Com `pacienteId`, só planos publicados daquela pessoa; o resto é 404. */
export function lerPlano(db, id, pacienteId = null) {
  const plano = db.prepare(`SELECT p.*, u.nome AS paciente_nome FROM planos p JOIN usuarios u ON u.id = p.paciente_id
    WHERE p.id = ? AND (? IS NULL OR (p.paciente_id = ? AND p.situacao <> 'rascunho'))`).get(id, pacienteId, pacienteId);
  if (!plano) throw naoEncontrado();
  const itens = db.prepare(`SELECT i.refeicao_id, i.alimento, i.medida_caseira, i.quantidade, i.unidade, i.substituicoes
    FROM plano_itens i JOIN plano_refeicoes r ON r.id = i.refeicao_id WHERE r.plano_id = ? ORDER BY r.ordem, i.ordem`).all(id);
  const refeicoes = db.prepare('SELECT id, nome, horario, observacao FROM plano_refeicoes WHERE plano_id = ? ORDER BY ordem')
    .all(id).map(({ id: refeicaoId, ...refeicao }) => ({
      ...refeicao,
      itens: itens.filter((i) => i.refeicao_id === refeicaoId).map(({ refeicao_id, ...item }) => item),
    }));
  const saida = {
    id: plano.id, paciente: { id: plano.paciente_id, nome: plano.paciente_nome }, titulo: plano.titulo,
    versao: plano.versao, situacao: plano.situacao, publicado_em: plano.publicado_em,
    vigencia_inicio: plano.vigencia_inicio, vigencia_fim: plano.vigencia_fim,
    objetivo: plano.objetivo, orientacoes: plano.orientacoes, meta_agua_ml: plano.meta_agua_ml,
    ...Object.fromEntries(NUTRIENTES.map((n) => [n, plano[n]])),
    consistencia: plano.consistencia, ocultar_valores: plano.ocultar_valores === 1, evolucao_id: plano.evolucao_id,
    codigo: plano.codigo, recebido_em: plano.recebido_em, autor_nome: plano.autor_nome, autor_crn: plano.autor_crn,
    refeicoes,
  };
  if (pacienteId !== null) {
    delete saida.evolucao_id;
    if (saida.ocultar_valores) for (const n of NUTRIENTES) delete saida[n];
  }
  return saida;
}

export const listarPlanos = (db, pacienteId, { rascunhos = false } = {}) =>
  db.prepare(`SELECT id, titulo, versao, situacao, publicado_em, recebido_em FROM planos
    WHERE paciente_id = ? AND (? OR situacao <> 'rascunho') ORDER BY versao IS NULL DESC, versao DESC, id DESC`)
    .all(pacienteId, rascunhos ? 1 : 0).map((p) => ({ ...p, atual: p.situacao === 'publicado' }));

const exigirRascunho = (plano) => {
  if (plano.situacao !== 'rascunho') {
    throw conflito('plano_imutavel', 'Plano publicado não é editado. Duplique para criar uma nova versão.');
  }
};

function gravarRefeicoes(db, planoId, refeicoes) {
  db.prepare('DELETE FROM plano_refeicoes WHERE plano_id = ?').run(planoId);
  const refeicaoSql = db.prepare('INSERT INTO plano_refeicoes (plano_id, ordem, nome, horario, observacao) VALUES (?, ?, ?, ?, ?)');
  const itemSql = db.prepare(`INSERT INTO plano_itens
    (refeicao_id, ordem, alimento, medida_caseira, quantidade, unidade, substituicoes) VALUES (?, ?, ?, ?, ?, ?, ?)`);
  refeicoes.forEach((r, ordem) => {
    const { lastInsertRowid } = refeicaoSql.run(planoId, ordem, r.nome, r.horario, r.observacao ?? '');
    (r.itens ?? []).forEach((i, n) => itemSql.run(lastInsertRowid, n, i.alimento, i.medida_caseira ?? '',
      i.quantidade, i.unidade, i.substituicoes ?? ''));
  });
}

/** Grava só os campos enviados; `refeicoes`, quando vem, substitui a lista inteira. Em transação. */
export function salvarPlano(db, id, dados, agora) {
  const atual = lerPlano(db, id);
  exigirRascunho(atual);
  conferirPlano({ ...atual, ...dados, refeicoes: dados.refeicoes ?? [] });
  if (dados.evolucao_id && !db.prepare('SELECT 1 FROM evolucoes WHERE id = ? AND paciente_id = ?')
    .get(dados.evolucao_id, atual.paciente.id)) throw invalido({ evolucao_id: 'Escolha uma evolução deste paciente.' });
  const valores = { ...atual, ...dados };
  for (const c of TEXTOS) valores[c] ??= '';
  valores.ocultar_valores = valores.ocultar_valores ? 1 : 0;
  db.prepare(`UPDATE planos SET ${COLUNAS.map((c) => `${c} = ?`).join(', ')}, atualizado_em = ? WHERE id = ?`)
    .run(...COLUNAS.map((c) => valores[c]), agora.toISOString(), id);
  if ('refeicoes' in dados) gravarRefeicoes(db, id, dados.refeicoes ?? []);
}

/** Rascunho novo, vazio ou copiado de outro plano (sem vigência nem vínculo com a evolução de origem). */
export function criarPlano(db, pacienteId, duplicarDe, agora) {
  const origem = duplicarDe ? lerPlano(db, duplicarDe) : null;
  const quando = agora.toISOString();
  const id = Number(db.prepare('INSERT INTO planos (paciente_id, titulo, criado_em, atualizado_em) VALUES (?, ?, ?, ?)')
    .run(pacienteId, origem?.titulo ?? 'Plano alimentar', quando, quando).lastInsertRowid);
  if (origem) {
    const copia = Object.fromEntries([...COLUNAS, 'refeicoes'].map((c) => [c, origem[c]]));
    salvarPlano(db, id, { ...copia, vigencia_inicio: null, vigencia_fim: null, evolucao_id: null }, agora);
  }
  return id;
}

// Sem 0/O e 1/I/L: o código também é digitado a partir do papel. 16 caracteres de 31 = 79 bits.
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const novoCodigo = () => Array.from({ length: 16 }, () => ALFABETO[randomInt(ALFABETO.length)]).join('');

export function publicarPlano(db, id, config, agora) {
  const plano = lerPlano(db, id);
  exigirRascunho(plano);
  exigirPlanoPublicavel(plano);
  exigirAutoria(config);
  db.prepare("UPDATE planos SET situacao = 'substituido', atualizado_em = ? WHERE paciente_id = ? AND situacao = 'publicado'")
    .run(agora.toISOString(), plano.paciente.id);
  db.prepare(`UPDATE planos SET situacao = 'publicado', publicado_em = ?, atualizado_em = ?, codigo = ?, autor_nome = ?, autor_crn = ?,
    versao = (SELECT coalesce(max(versao), 0) + 1 FROM planos WHERE paciente_id = ?) WHERE id = ?`)
    .run(agora.toISOString(), agora.toISOString(), novoCodigo(), config.nome_profissional, crn(config), plano.paciente.id, id);
}

/** Documento profissional sem nome e CRN não pode ser assinado (requisitos, seção 7). */
export function exigirAutoria(config) {
  if (!config.nome_profissional || !crn(config)) {
    throw conflito('configuracao_incompleta', 'Preencha seu nome e CRN na configuração antes de concluir este documento.');
  }
}

/** Aceita o código com espaços, traços ou minúsculas, como a pessoa copiar do papel. */
export function verificarCodigo(db, bruto) {
  const limpo = bruto.toUpperCase().replace(/[^0-9A-Z]/g, '');
  const plano = limpo.length === 16 && db.prepare(`SELECT publicado_em, versao, autor_nome AS nome_profissional, autor_crn AS crn
    FROM planos WHERE codigo = ?`).get(limpo);
  return plano ? { valido: true, ...plano } : { valido: false };
}
