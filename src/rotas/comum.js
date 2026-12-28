import { inteiro, booleano, opcao, texto, telefone, sempreTrue } from '../servicos/validar.js';
import { naoEncontrado } from '../servicos/erros.js';

/** ID de rota: qualquer coisa que não seja inteiro positivo é 404, igual a registro inexistente. */
export function idDaRota(req) {
  const id = /^[1-9]\d{0,14}$/.test(req.params.id) ? Number(req.params.id) : 0;
  if (!id) throw naoEncontrado();
  return id;
}

export const ID = inteiro(1, Number.MAX_SAFE_INTEGER);
export const TIPO = opcao('primeira', 'retorno');
export const MODALIDADE = opcao('presencial', 'online');

const CADASTRO = ['nome_social', 'sexo', 'genero', 'estado_civil', 'profissao', 'cidade_uf', 'contato_emergencia'];
export const ESQUEMA_CONTA = {
  telefone: telefone.obrigatorio, aceita_comunicacoes: booleano.obrigatorio,
  ...Object.fromEntries(CADASTRO.map((c) => [c, texto(200)])),
};

export function lerCadastro(db, id) {
  const p = db.prepare(`SELECT u.id, u.nome, u.email, u.situacao, u.senha_hash IS NOT NULL AS ativado, p.telefone, p.nascimento,
      p.aceita_comunicacoes, ${CADASTRO.map((c) => `p.${c}`).join(', ')}, u.criado_em
    FROM usuarios u JOIN pacientes p ON p.id = u.id WHERE u.id = ?`).get(id);
  if (!p) throw naoEncontrado();
  return { ...p, ativado: p.ativado === 1, aceita_comunicacoes: p.aceita_comunicacoes === 1 };
}

export const listarPedidos = (db, pacienteId) =>
  db.prepare(`SELECT id, tipo, mensagem, situacao, motivo, criado_em, respondido_em FROM pedidos_lgpd
    WHERE paciente_id = ? ORDER BY id DESC`).all(pacienteId);

export function registrarConsentimento(db, { paciente_id, tipo, acao = 'aceito', versao, texto: copia = '', agora }) {
  db.prepare('INSERT INTO consentimentos (paciente_id, tipo, acao, versao, texto, registrado_em) VALUES (?, ?, ?, ?, ?, ?)')
    .run(paciente_id, tipo, acao, versao, copia, agora.toISOString());
}

/** Vale a linha mais recente do tipo, e só para a versão atual do termo. */
export function termoAceito(db, pacienteId, config) {
  const ultimo = db.prepare(`SELECT acao, versao FROM consentimentos WHERE paciente_id = ? AND tipo = 'teleconsulta'
    ORDER BY id DESC LIMIT 1`).get(pacienteId);
  return Boolean(config.versao_termo_teleconsulta) && ultimo?.acao === 'aceito'
    && ultimo.versao === config.versao_termo_teleconsulta;
}

export const aceite = sempreTrue;
