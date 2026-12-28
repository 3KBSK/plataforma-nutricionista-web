import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { fazerBackup } from '../src/db/backup.js';
import { abrirBanco, transacao } from '../src/db/index.js';
import { popularDemo } from '../src/db/seed-demo.js';
import { horariosLivres } from '../src/servicos/agenda.js';
import { lerConfiguracao } from '../src/servicos/configuracao.js';

const pasta = mkdtempSync(join(tmpdir(), 'nutri-db-'));
after(() => rmSync(pasta, { recursive: true, force: true }));

let db;
let admin;
let ana;
let bia;
const T = '2027-01-04T12:00:00.000Z';

function novoPaciente(email) {
  const { id } = db.prepare("INSERT INTO usuarios (papel, nome, email) VALUES ('paciente', 'Paciente Teste', ?) RETURNING id").get(email);
  db.prepare("INSERT INTO pacientes (id, telefone, nascimento) VALUES (?, '11900000000', '1990-01-01')").run(id);
  return id;
}
function marcar(paciente, inicio, fim, { intervalo = 15, situacao = 'agendada' } = {}) {
  return db.prepare(`INSERT INTO consultas (paciente_id, tipo, modalidade, inicio, fim, intervalo_min, situacao, atualizado_por)
    VALUES (?, 'primeira', 'presencial', ?, ?, ?, ?, ?) RETURNING id`)
    .get(paciente, `2027-01-10T${inicio}:00.000Z`, `2027-01-10T${fim}:00.000Z`, intervalo, situacao, admin).id;
}
function plano(paciente, comItem = true) {
  const { id } = db.prepare("INSERT INTO planos (paciente_id, titulo) VALUES (?, 'Plano') RETURNING id").get(paciente);
  const refeicao = db.prepare("INSERT INTO plano_refeicoes (plano_id, ordem, nome) VALUES (?, 0, 'Almoço') RETURNING id").get(id).id;
  if (comItem) db.prepare("INSERT INTO plano_itens (refeicao_id, ordem, alimento) VALUES (?, 0, 'Arroz')").run(refeicao);
  return { id, refeicao };
}
const publicar = (id, versao) => db.prepare(`UPDATE planos SET situacao = 'publicado', versao = ?, codigo = ?, publicado_em = ?, autor_nome = 'Nutri', autor_crn = 'CRN' WHERE id = ?`)
  .run(versao, `CODIGOTESTE${id}${versao}`, T, id);

beforeEach(() => {
  db = abrirBanco(':memory:');
  admin = db.prepare("INSERT INTO usuarios (papel, nome, email, totp_segredo) VALUES ('admin', 'Nutri', 'nutri@x.invalid', 'dev:x') RETURNING id").get().id;
  ana = novoPaciente('ana@x.invalid');
  bia = novoPaciente('bia@x.invalid');
});

test('consultas ativas não se sobrepõem, contando o intervalo', () => {
  const primeira = marcar(ana, '12:00', '13:00');
  assert.throws(() => marcar(bia, '13:14', '14:00'), /^Error: horario_ocupado$/);
  assert.throws(() => marcar(bia, '11:00', '11:46'), /horario_ocupado/); // o intervalo da nova invade a existente
  assert.throws(() => marcar(bia, '12:10', '12:20'), /horario_ocupado/);
  assert.throws(() => marcar(bia, '10:00', '16:00'), /horario_ocupado/);
  const segunda = marcar(bia, '13:15', '14:00'); // encostar pode
  marcar(bia, '11:00', '11:45');

  assert.throws(() => db.prepare('UPDATE consultas SET inicio = ? WHERE id = ?').run('2027-01-10T13:00:00.000Z', segunda), /horario_ocupado/);
  db.prepare("UPDATE consultas SET situacao = 'cancelada_paciente' WHERE id = ?").run(primeira);
  const nova = marcar(bia, '12:00', '13:00'); // cancelar liberou
  assert.throws(() => db.prepare("UPDATE consultas SET situacao = 'agendada' WHERE id = ?").run(primeira), /horario_ocupado/);
  db.prepare("UPDATE consultas SET inicio = '2027-01-10T12:05:00.000Z' WHERE id = ?").run(nova); // não conflita consigo mesma
});

test('remarcação e mudança de situação entram no histórico', () => {
  const id = marcar(ana, '12:00', '13:00');
  db.prepare('UPDATE consultas SET inicio = ?, fim = ?, atualizado_em = ?, atualizado_por = ? WHERE id = ?')
    .run('2027-01-11T12:00:00.000Z', '2027-01-11T13:00:00.000Z', T, ana, id);
  db.prepare("UPDATE consultas SET link_video = 'https://video.invalid/x' WHERE id = ?").run(id);
  db.prepare("UPDATE consultas SET situacao = 'realizada', atualizado_por = ? WHERE id = ?").run(admin, id);
  const linhas = db.prepare('SELECT * FROM consultas_historico ORDER BY id').all();
  assert.equal(linhas.length, 2);
  assert.equal(linhas[0].inicio_anterior, '2027-01-10T12:00:00.000Z');
  assert.equal(linhas[0].alterado_por, ana);
  assert.equal(linhas[0].registrado_em, T);
  assert.equal(linhas[1].situacao_nova, 'realizada');
  assert.throws(() => db.exec('DELETE FROM consultas_historico'), /registro_imutavel/);
});

test('plano publicado é imutável, mas aceita substituição e recebimento', () => {
  const { id, refeicao } = plano(ana);
  assert.throws(() => publicar(plano(ana, false).id, 1), /plano_sem_itens/);
  publicar(id, 1);
  for (const sql of [
    `UPDATE planos SET titulo = 'Outro' WHERE id = ${id}`,
    `UPDATE planos SET situacao = 'rascunho', versao = NULL, codigo = NULL, publicado_em = NULL WHERE id = ${id}`,
    `DELETE FROM planos WHERE id = ${id}`,
    `INSERT OR REPLACE INTO planos (id, paciente_id, titulo) VALUES (${id}, ${ana}, 'Trocado')`,
    `INSERT INTO plano_refeicoes (plano_id, ordem, nome) VALUES (${id}, 1, 'Jantar')`,
    `UPDATE plano_refeicoes SET nome = 'X' WHERE id = ${refeicao}`,
    `DELETE FROM plano_refeicoes WHERE id = ${refeicao}`,
    `INSERT INTO plano_itens (refeicao_id, ordem, alimento) VALUES (${refeicao}, 1, 'X')`,
    `UPDATE plano_itens SET alimento = 'X' WHERE refeicao_id = ${refeicao}`,
    `DELETE FROM plano_itens WHERE refeicao_id = ${refeicao}`,
  ]) assert.throws(() => db.exec(sql), /plano_imutavel/, sql);

  db.prepare('UPDATE planos SET recebido_em = ? WHERE id = ?').run(T, id);
  assert.throws(() => db.prepare('UPDATE planos SET recebido_em = ? WHERE id = ?').run('2027-02-01T00:00:00.000Z', id), /plano_imutavel/);

  const segundo = plano(ana).id;
  assert.throws(() => publicar(segundo, 2), /UNIQUE/); // só um publicado por paciente
  transacao(db, () => {
    db.prepare("UPDATE planos SET situacao = 'substituido' WHERE id = ?").run(id);
    publicar(segundo, 2);
  });
  assert.throws(() => db.prepare("UPDATE planos SET situacao = 'publicado' WHERE id = ?").run(id), /plano_imutavel/);
  db.prepare('DELETE FROM planos WHERE id = ?').run(plano(ana).id); // rascunho pode sair, com refeições e itens
  assert.throws(() => db.exec(`INSERT INTO planos (paciente_id, titulo, situacao) VALUES (${ana}, 'X', 'publicado')`), /plano_imutavel/);
});

test('evolução finalizada só recebe adendo', () => {
  const consultaDaBia = marcar(bia, '12:00', '13:00');
  const criar = db.prepare(`INSERT INTO evolucoes (paciente_id, consulta_id, data_hora, tipo, modalidade, peso_kg, altura_cm, autor_id)
    VALUES (?, ?, ?, 'primeira', 'presencial', 70, 168, ?) RETURNING id, imc`);
  assert.throws(() => criar.get(ana, consultaDaBia, T, admin), /FOREIGN KEY/);
  const { id, imc } = criar.get(ana, null, T, admin);
  assert.equal(imc, 24.8);
  const adendo = () => db.prepare("INSERT INTO evolucao_adendos (evolucao_id, texto, autor_id, autor_nome, autor_crn) VALUES (?, 'Correção', ?, 'Nutri', 'CRN')").run(id, admin);
  assert.throws(adendo, /adendo_exige_finalizada/);
  const finalizar = "UPDATE evolucoes SET situacao = 'finalizada', finalizada_em = ?, autor_nome = 'Nutri'";
  assert.throws(() => db.prepare(`${finalizar} WHERE id = ?`).run(T, id), /CHECK/); // sem os obrigatórios
  db.prepare(`${finalizar}, relato = 'a', diagnostico = 'b', conduta = 'c' WHERE id = ?`).run(T, id);
  adendo();
  assert.throws(() => db.exec("UPDATE evolucoes SET conduta = 'x'"), /evolucao_imutavel/);
  assert.throws(() => db.exec('DELETE FROM evolucoes'), /evolucao_imutavel/);
  assert.throws(() => db.exec("UPDATE evolucao_adendos SET texto = 'x'"), /registro_imutavel/);
});

test('pré-consulta: enviada trava, reabrir preserva a versão', () => {
  const salvar = (situacao, respostas, enviada) => db.prepare(`INSERT INTO pre_consultas (paciente_id, situacao, respostas, enviada_em) VALUES (?, ?, ?, ?)
    ON CONFLICT (paciente_id) DO UPDATE SET situacao = excluded.situacao, respostas = excluded.respostas, enviada_em = excluded.enviada_em`)
    .run(ana, situacao, JSON.stringify(respostas), enviada);
  salvar('rascunho', { motivo: 'a' }, null);
  salvar('enviada', { motivo: 'b' }, T);
  assert.throws(() => salvar('enviada', { motivo: 'c' }, T), /pre_consulta_enviada/);
  assert.throws(() => salvar('reaberta', { motivo: 'c' }, T), /pre_consulta_enviada/);
  db.prepare("UPDATE pre_consultas SET situacao = 'reaberta' WHERE paciente_id = ?").run(ana);
  salvar('reaberta', { motivo: 'c' }, T);
  salvar('enviada', { motivo: 'd' }, '2027-01-05T12:00:00.000Z');
  assert.deepEqual(db.prepare('SELECT versao, respostas FROM pre_consultas_versoes ORDER BY versao').all().map((l) => ({ ...l })),
    [{ versao: 1, respostas: '{"motivo":"b"}' }, { versao: 2, respostas: '{"motivo":"d"}' }]);
  assert.throws(() => db.exec('DELETE FROM pre_consultas'), /registro_imutavel/);
});

test('restrições recusam dado inválido', () => {
  const recusa = (sql, motivo) => assert.throws(() => db.exec(sql), motivo, sql);
  recusa("INSERT INTO usuarios (papel, nome, email) VALUES ('paciente', 'Ana', 'ana@x.invalid')", /UNIQUE/);
  recusa("INSERT INTO usuarios (papel, nome, email) VALUES ('paciente', 'Ana', 'ANA@x.invalid')", /CHECK/);
  recusa("INSERT INTO usuarios (papel, nome, email) VALUES ('admin', 'Sem TOTP', 'y@x.invalid')", /CHECK/);
  recusa(`UPDATE pacientes SET nascimento = '1990-02-30' WHERE id = ${ana}`, /CHECK/);
  recusa(`UPDATE pacientes SET telefone = '(11) 9' WHERE id = ${ana}`, /CHECK/);
  recusa(`DELETE FROM usuarios WHERE id = ${ana}`, /FOREIGN KEY/);
  recusa("INSERT INTO bloqueios (inicio, fim) VALUES ('2027-01-10', '2027-01-11')", /CHECK/);
  db.exec("INSERT INTO disponibilidade (dia_semana, inicio, fim, modalidade) VALUES (1, '09:00', '12:00', 'ambas')");
  recusa("INSERT INTO disponibilidade (dia_semana, inicio, fim, modalidade) VALUES (1, '11:00', '13:00', 'online')", /janela_sobreposta/);
  recusa("INSERT INTO disponibilidade (dia_semana, inicio, fim, modalidade) VALUES (2, '9:00', '12:00', 'online')", /CHECK/);
  recusa(`INSERT INTO pedidos_lgpd (paciente_id, tipo, situacao, respondido_em, respondido_por) VALUES (${ana}, 'exclusao', 'recusado', '${T}', ${admin})`, /CHECK/);
  db.exec(`INSERT INTO pedidos_lgpd (paciente_id, tipo) VALUES (${ana}, 'exclusao')`);
  recusa(`INSERT INTO pedidos_lgpd (paciente_id, tipo) VALUES (${ana}, 'exclusao')`, /UNIQUE/);
  db.exec(`INSERT INTO trilha_acesso (usuario_id, acao, tipo, registro_id, paciente_id) VALUES (${admin}, 'ler', 'plano', 1, ${ana})`);
  recusa('DELETE FROM trilha_acesso', /registro_imutavel/);
  db.exec(`INSERT INTO consentimentos (paciente_id, tipo, versao) VALUES (${ana}, 'saude', '1')`);
  recusa("UPDATE consentimentos SET versao = '2'", /registro_imutavel/);
});

test('toda chave estrangeira tem índice que começa por ela', () => {
  const tabelas = db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all();
  for (const { name } of tabelas) {
    const chavePrimaria = db.prepare('SELECT name FROM pragma_table_info(?) WHERE pk = 1').get(name)?.name;
    const indices = db.prepare('SELECT name FROM pragma_index_list(?) WHERE partial = 0').all(name)
      .map((i) => db.prepare('SELECT name FROM pragma_index_info(?) ORDER BY seqno').get(i.name).name);
    for (const fk of db.prepare('SELECT "from" AS coluna FROM pragma_foreign_key_list(?) WHERE seq = 0').all(name)) {
      assert.ok(fk.coluna === chavePrimaria || indices.includes(fk.coluna), `${name}.${fk.coluna} sem índice`);
    }
  }
});

test('transacao desfaz tudo no erro e recusa função assíncrona', () => {
  const total = () => db.prepare('SELECT count(*) AS n FROM bloqueios').get().n;
  const inserir = () => db.exec(`INSERT INTO bloqueios (inicio, fim) VALUES ('${T}', '2027-01-05T12:00:00.000Z')`);
  assert.throws(() => transacao(db, () => { inserir(); transacao(db, inserir); throw new Error('falha'); }), /falha/);
  assert.throws(() => transacao(db, async () => inserir()), /síncrona/);
  assert.equal(total(), 0);
  transacao(db, inserir);
  assert.equal(total(), 1);
});

test('duas conexões no mesmo arquivo: só uma ocupa o horário; reabrir mantém os dados', () => {
  const arquivo = join(pasta, 'concorrencia', 'site.db');
  db = abrirBanco(arquivo);
  admin = db.prepare("INSERT INTO usuarios (papel, nome, email, totp_segredo) VALUES ('admin', 'Nutri', 'n@x.invalid', 'dev:x') RETURNING id").get().id;
  ana = novoPaciente('ana@x.invalid');
  const primeira = db;
  const segunda = abrirBanco(arquivo);
  marcar(ana, '12:00', '13:00');
  db = segunda;
  assert.throws(() => marcar(ana, '12:30', '13:30'), /horario_ocupado/);
  primeira.exec('PRAGMA user_version = 99');
  assert.throws(() => abrirBanco(arquivo), /versão 99/);
  primeira.close();
  segunda.close();
});

test('demonstração popula e o backup restaura igual', async () => {
  const origem = join(pasta, 'demo', 'demo.db');
  db = abrirBanco(origem);
  await popularDemo(db);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  assert.equal(db.prepare("SELECT count(*) AS n FROM planos WHERE situacao = 'publicado'").get().n, 1);
  assert.equal(db.prepare("SELECT count(*) AS n FROM usuarios WHERE email NOT LIKE '%.invalid'").get().n, 0);
  const { dias } = horariosLivres(db, lerConfiguracao(db), { tipo: 'primeira', modalidade: 'presencial', de: '2027-01-04', dias: 7, agora: new Date('2027-01-01T12:00:00Z') });
  assert.deepEqual(dias.filter((d) => d.horarios.length).map((d) => d.horarios.length + d.ocupados.length), [4, 4, 4, 4]); // segunda a quinta, quatro inícios

  const destino = await fazerBackup({ origem, pasta: join(pasta, 'copias') }); // com o banco aberto e em uso
  assert.deepEqual(readdirSync(join(pasta, 'copias')), [destino.split(/[\\/]/).pop()]);
  const restaurado = abrirBanco(destino);
  for (const { name } of db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
    const ler = (banco) => banco.prepare(`SELECT * FROM "${name}"`).all();
    assert.deepEqual(ler(restaurado), ler(db), name);
  }
  assert.throws(() => restaurado.exec("UPDATE planos SET titulo = 'x' WHERE situacao = 'publicado'"), /plano_imutavel/);
  restaurado.close();
  db.close();
});

test('backup recusa origem ausente ou corrompida e não deixa sobra', async () => {
  const copias = join(pasta, 'ruins');
  await assert.rejects(fazerBackup({ origem: join(pasta, 'nao-existe.db'), pasta: copias }), /não encontrado/);
  assert.ok(!existsSync(join(pasta, 'nao-existe.db')));
  writeFileSync(join(pasta, 'lixo.db'), 'isto não é um banco'.repeat(200));
  await assert.rejects(fazerBackup({ origem: join(pasta, 'lixo.db'), pasta: copias }));
  assert.deepEqual(readdirSync(copias), []);
});
