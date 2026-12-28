-- Fonte única dos nomes de tabelas e colunas. Aplicado por abrirBanco() em banco vazio.
-- Convenções:
--   * instantes: ISO UTC com milissegundos, igual a Date.toISOString(); dias: AAAA-MM-DD.
--   * booleanos: INTEGER 0/1. JSON: TEXT validado.
--   * paciente_id = pacientes.id = usuarios.id (é o mesmo número de req.usuario.id).
--   * texto "ausente" é '' ; NULL só onde a ausência tem significado próprio.
--   * triggers falham com RAISE(ABORT, '<codigo>'): o erro chega em err.message com o código exato
--     (horario_ocupado, plano_imutavel, plano_sem_itens, evolucao_imutavel, adendo_exige_finalizada,
--      pre_consulta_enviada, janela_sobreposta, registro_imutavel).

PRAGMA user_version = 1;

-- ---------------------------------------------------------------- contas e acesso

CREATE TABLE usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  papel TEXT NOT NULL CHECK (papel IN ('paciente', 'admin')),
  nome TEXT NOT NULL CHECK (length(trim(nome)) BETWEEN 2 AND 200),
  -- gravar sempre com trim().toLowerCase()
  email TEXT NOT NULL UNIQUE CHECK (email = lower(trim(email)) AND length(email) <= 254 AND email LIKE '%_@_%'),
  senha_hash TEXT,                      -- NULL = cadastro manual ainda não ativado
  situacao TEXT NOT NULL DEFAULT 'ativa' CHECK (situacao IN ('ativa', 'desativada')),
  totp_segredo TEXT,                    -- cifrado (src/auth/totp.js)
  totp_ultimo_passo INTEGER NOT NULL DEFAULT 0, -- impede reuso do mesmo código
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) CHECK (criado_em IS strftime('%Y-%m-%dT%H:%M:%fZ', criado_em)),
  CHECK (papel = 'paciente' OR totp_segredo IS NOT NULL)
) STRICT;

CREATE TABLE pacientes (
  id INTEGER PRIMARY KEY REFERENCES usuarios (id) ON DELETE RESTRICT,
  nome_social TEXT NOT NULL DEFAULT '',
  telefone TEXT NOT NULL CHECK (telefone NOT GLOB '*[^0-9]*' AND length(telefone) BETWEEN 10 AND 13), -- só dígitos, com DDD
  nascimento TEXT NOT NULL CHECK (nascimento IS date(nascimento)),
  aceita_comunicacoes INTEGER NOT NULL DEFAULT 0 CHECK (aceita_comunicacoes IN (0, 1)),
  sexo TEXT NOT NULL DEFAULT '',
  genero TEXT NOT NULL DEFAULT '',
  estado_civil TEXT NOT NULL DEFAULT '',
  profissao TEXT NOT NULL DEFAULT '',
  cidade_uf TEXT NOT NULL DEFAULT '',
  contato_emergencia TEXT NOT NULL DEFAULT '',
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) CHECK (atualizado_em IS strftime('%Y-%m-%dT%H:%M:%fZ', atualizado_em))
) STRICT;

-- As quatro tabelas abaixo são de uso exclusivo de src/auth/.
CREATE TABLE sessoes (
  token_hash TEXT PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('completa', 'totp_pendente')),
  criada_em TEXT NOT NULL,
  ultimo_uso_em TEXT NOT NULL,
  expira_em TEXT NOT NULL,              -- limite absoluto
  CHECK (expira_em > criada_em)
) STRICT;
CREATE INDEX sessoes_usuario ON sessoes (usuario_id);
CREATE INDEX sessoes_expira ON sessoes (expira_em);

CREATE TABLE tokens_acesso (
  token_hash TEXT PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('ativacao', 'nova_senha')),
  criado_em TEXT NOT NULL,
  expira_em TEXT NOT NULL,
  CHECK (expira_em > criado_em)
) STRICT;
CREATE INDEX tokens_acesso_usuario ON tokens_acesso (usuario_id);

CREATE TABLE codigos_recuperacao (
  codigo_hash TEXT PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE
) STRICT;
CREATE INDEX codigos_recuperacao_usuario ON codigos_recuperacao (usuario_id);

CREATE TABLE tentativas (
  chave TEXT PRIMARY KEY,
  falhas INTEGER NOT NULL CHECK (falhas > 0),
  expira_em TEXT NOT NULL
) STRICT;
CREATE INDEX tentativas_expira ON tentativas (expira_em);

-- Desativar a conta derruba o acesso na mesma transação.
CREATE TRIGGER usuarios_desativada AFTER UPDATE OF situacao ON usuarios
WHEN NEW.situacao = 'desativada'
BEGIN
  DELETE FROM sessoes WHERE usuario_id = NEW.id;
  DELETE FROM tokens_acesso WHERE usuario_id = NEW.id;
END;

-- ---------------------------------------------------------------- LGPD

-- Só acrescenta: revogar é uma linha nova com acao = 'revogado'. Vale a mais recente por tipo (ORDER BY id DESC).
CREATE TABLE consentimentos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  paciente_id INTEGER NOT NULL REFERENCES pacientes (id) ON DELETE RESTRICT,
  tipo TEXT NOT NULL CHECK (tipo IN ('privacidade', 'saude', 'teleconsulta', 'comunicacoes')),
  acao TEXT NOT NULL DEFAULT 'aceito' CHECK (acao IN ('aceito', 'revogado')),
  versao TEXT NOT NULL CHECK (length(versao) > 0),
  texto TEXT NOT NULL DEFAULT '',       -- cópia do texto aceito, quando houver (prova do termo de teleconsulta)
  registrado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) CHECK (registrado_em IS strftime('%Y-%m-%dT%H:%M:%fZ', registrado_em))
) STRICT;
CREATE INDEX consentimentos_paciente ON consentimentos (paciente_id, tipo, id);
CREATE TRIGGER consentimentos_sem_update BEFORE UPDATE ON consentimentos BEGIN SELECT RAISE(ABORT, 'registro_imutavel'); END;
CREATE TRIGGER consentimentos_sem_delete BEFORE DELETE ON consentimentos BEGIN SELECT RAISE(ABORT, 'registro_imutavel'); END;

CREATE TABLE pedidos_lgpd (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  paciente_id INTEGER NOT NULL REFERENCES pacientes (id) ON DELETE RESTRICT,
  tipo TEXT NOT NULL CHECK (tipo IN ('exclusao', 'copia_prontuario', 'correcao')),
  mensagem TEXT NOT NULL DEFAULT '',
  situacao TEXT NOT NULL DEFAULT 'aberto' CHECK (situacao IN ('aberto', 'atendido', 'recusado')),
  motivo TEXT NOT NULL DEFAULT '',
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) CHECK (criado_em IS strftime('%Y-%m-%dT%H:%M:%fZ', criado_em)),
  respondido_em TEXT CHECK (respondido_em IS strftime('%Y-%m-%dT%H:%M:%fZ', respondido_em)),
  respondido_por INTEGER REFERENCES usuarios (id) ON DELETE RESTRICT,
  CHECK ((situacao = 'aberto') = (respondido_em IS NULL)),
  CHECK ((respondido_em IS NULL) = (respondido_por IS NULL)),
  CHECK (situacao <> 'recusado' OR length(trim(motivo)) > 0)
) STRICT;
CREATE INDEX pedidos_lgpd_paciente ON pedidos_lgpd (paciente_id);
CREATE INDEX pedidos_lgpd_situacao ON pedidos_lgpd (situacao, criado_em);
CREATE INDEX pedidos_lgpd_respondido_por ON pedidos_lgpd (respondido_por);
-- Um pedido aberto por tipo: o segundo falha com UNIQUE (tratar como 409).
CREATE UNIQUE INDEX pedidos_lgpd_um_aberto ON pedidos_lgpd (paciente_id, tipo) WHERE situacao = 'aberto';

-- Quem, quando, ação, tipo, id. Nunca o conteúdo.
CREATE TABLE trilha_acesso (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT,
  acao TEXT NOT NULL CHECK (acao IN ('ler', 'criar', 'editar', 'excluir', 'enviar', 'reabrir', 'finalizar', 'publicar',
    'duplicar', 'receber', 'baixar', 'entrar', 'trocar_senha', 'gerar_link', 'desativar')),
  tipo TEXT NOT NULL CHECK (tipo IN ('pre_consulta', 'evolucao', 'adendo', 'plano', 'paciente', 'pedido', 'conta')),
  registro_id INTEGER NOT NULL,         -- id do registro do tipo acima; pré-consulta, paciente e conta usam o id do usuário
  paciente_id INTEGER REFERENCES pacientes (id) ON DELETE RESTRICT, -- NULL quando não envolve paciente
  registrado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) CHECK (registrado_em IS strftime('%Y-%m-%dT%H:%M:%fZ', registrado_em))
) STRICT;
CREATE INDEX trilha_acesso_usuario ON trilha_acesso (usuario_id, registrado_em);
CREATE INDEX trilha_acesso_paciente ON trilha_acesso (paciente_id, registrado_em);
CREATE TRIGGER trilha_acesso_sem_update BEFORE UPDATE ON trilha_acesso BEGIN SELECT RAISE(ABORT, 'registro_imutavel'); END;
CREATE TRIGGER trilha_acesso_sem_delete BEFORE DELETE ON trilha_acesso BEGIN SELECT RAISE(ABORT, 'registro_imutavel'); END;

-- ---------------------------------------------------------------- agenda

CREATE TABLE consultas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  paciente_id INTEGER NOT NULL REFERENCES pacientes (id) ON DELETE RESTRICT,
  tipo TEXT NOT NULL CHECK (tipo IN ('primeira', 'retorno')),
  modalidade TEXT NOT NULL CHECK (modalidade IN ('presencial', 'online')),
  inicio TEXT NOT NULL CHECK (inicio IS strftime('%Y-%m-%dT%H:%M:%fZ', inicio)),
  fim TEXT NOT NULL CHECK (fim IS strftime('%Y-%m-%dT%H:%M:%fZ', fim)),
  intervalo_min INTEGER NOT NULL CHECK (intervalo_min BETWEEN 0 AND 240),
  -- calculada: não gravar
  ocupado_ate TEXT GENERATED ALWAYS AS (strftime('%Y-%m-%dT%H:%M:%fZ', fim, '+' || intervalo_min || ' minutes')) STORED,
  situacao TEXT NOT NULL DEFAULT 'agendada'
    CHECK (situacao IN ('agendada', 'realizada', 'faltou', 'cancelada_paciente', 'cancelada_nutricionista')),
  link_video TEXT NOT NULL DEFAULT '' CHECK (link_video = '' OR link_video LIKE 'https://_%'),
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) CHECK (criado_em IS strftime('%Y-%m-%dT%H:%M:%fZ', criado_em)),
  -- informar em todo INSERT/UPDATE: alimentam consultas_historico
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) CHECK (atualizado_em IS strftime('%Y-%m-%dT%H:%M:%fZ', atualizado_em)),
  atualizado_por INTEGER NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT,
  CHECK (fim > inicio),
  UNIQUE (id, paciente_id)
) STRICT;
CREATE INDEX consultas_paciente ON consultas (paciente_id, inicio);
CREATE INDEX consultas_inicio ON consultas (inicio);
CREATE INDEX consultas_ocupadas ON consultas (ocupado_ate, inicio) WHERE situacao IN ('agendada', 'realizada');
CREATE INDEX consultas_atualizado_por ON consultas (atualizado_por);

CREATE TRIGGER consultas_conflito_insert AFTER INSERT ON consultas
WHEN NEW.situacao IN ('agendada', 'realizada') AND EXISTS (
  SELECT 1 FROM consultas c WHERE c.situacao IN ('agendada', 'realizada') AND c.id <> NEW.id
    AND c.ocupado_ate > NEW.inicio AND c.inicio < NEW.ocupado_ate)
BEGIN SELECT RAISE(ABORT, 'horario_ocupado'); END;

CREATE TRIGGER consultas_conflito_update AFTER UPDATE OF inicio, fim, intervalo_min, situacao ON consultas
WHEN NEW.situacao IN ('agendada', 'realizada') AND EXISTS (
  SELECT 1 FROM consultas c WHERE c.situacao IN ('agendada', 'realizada') AND c.id <> NEW.id
    AND c.ocupado_ate > NEW.inicio AND c.inicio < NEW.ocupado_ate)
BEGIN SELECT RAISE(ABORT, 'horario_ocupado'); END;

-- Remarcações e mudanças de situação. Preenchida SÓ pelo trigger abaixo; o código apenas lê.
CREATE TABLE consultas_historico (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  consulta_id INTEGER NOT NULL REFERENCES consultas (id) ON DELETE RESTRICT,
  inicio_anterior TEXT NOT NULL,
  fim_anterior TEXT NOT NULL,
  situacao_anterior TEXT NOT NULL,
  inicio_novo TEXT NOT NULL,
  fim_novo TEXT NOT NULL,
  situacao_nova TEXT NOT NULL,
  alterado_por INTEGER NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT,
  registrado_em TEXT NOT NULL
) STRICT;
CREATE INDEX consultas_historico_consulta ON consultas_historico (consulta_id, id);
CREATE INDEX consultas_historico_alterado_por ON consultas_historico (alterado_por);
CREATE TRIGGER consultas_registra_historico AFTER UPDATE OF inicio, fim, situacao ON consultas
WHEN NEW.inicio <> OLD.inicio OR NEW.fim <> OLD.fim OR NEW.situacao <> OLD.situacao
BEGIN
  INSERT INTO consultas_historico (consulta_id, inicio_anterior, fim_anterior, situacao_anterior,
    inicio_novo, fim_novo, situacao_nova, alterado_por, registrado_em)
  VALUES (NEW.id, OLD.inicio, OLD.fim, OLD.situacao, NEW.inicio, NEW.fim, NEW.situacao, NEW.atualizado_por, NEW.atualizado_em);
END;
CREATE TRIGGER consultas_historico_sem_update BEFORE UPDATE ON consultas_historico BEGIN SELECT RAISE(ABORT, 'registro_imutavel'); END;
CREATE TRIGGER consultas_historico_sem_delete BEFORE DELETE ON consultas_historico BEGIN SELECT RAISE(ABORT, 'registro_imutavel'); END;

-- Grade semanal, em horário local (America/Sao_Paulo).
CREATE TABLE disponibilidade (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dia_semana INTEGER NOT NULL CHECK (dia_semana BETWEEN 0 AND 6), -- 0 = domingo
  inicio TEXT NOT NULL CHECK (inicio IS strftime('%H:%M', inicio)),
  fim TEXT NOT NULL CHECK (fim IS strftime('%H:%M', fim)),
  modalidade TEXT NOT NULL CHECK (modalidade IN ('presencial', 'online', 'ambas')),
  CHECK (fim > inicio)
) STRICT;
CREATE INDEX disponibilidade_dia ON disponibilidade (dia_semana, inicio);
CREATE TRIGGER disponibilidade_sobreposta_insert AFTER INSERT ON disponibilidade
WHEN EXISTS (SELECT 1 FROM disponibilidade d WHERE d.dia_semana = NEW.dia_semana AND d.id <> NEW.id AND d.inicio < NEW.fim AND d.fim > NEW.inicio)
BEGIN SELECT RAISE(ABORT, 'janela_sobreposta'); END;
CREATE TRIGGER disponibilidade_sobreposta_update AFTER UPDATE ON disponibilidade
WHEN EXISTS (SELECT 1 FROM disponibilidade d WHERE d.dia_semana = NEW.dia_semana AND d.id <> NEW.id AND d.inicio < NEW.fim AND d.fim > NEW.inicio)
BEGIN SELECT RAISE(ABORT, 'janela_sobreposta'); END;

CREATE TABLE bloqueios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  inicio TEXT NOT NULL CHECK (inicio IS strftime('%Y-%m-%dT%H:%M:%fZ', inicio)),
  fim TEXT NOT NULL CHECK (fim IS strftime('%Y-%m-%dT%H:%M:%fZ', fim)),
  motivo TEXT NOT NULL DEFAULT '',
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) CHECK (criado_em IS strftime('%Y-%m-%dT%H:%M:%fZ', criado_em)),
  CHECK (fim > inicio)
) STRICT;
CREATE INDEX bloqueios_fim ON bloqueios (fim, inicio);

-- ---------------------------------------------------------------- pré-consulta

-- Uma por paciente; sem linha = situação "nenhuma". Fluxo: rascunho -> enviada -> reaberta -> enviada.
CREATE TABLE pre_consultas (
  paciente_id INTEGER PRIMARY KEY REFERENCES pacientes (id) ON DELETE RESTRICT,
  situacao TEXT NOT NULL DEFAULT 'rascunho' CHECK (situacao IN ('rascunho', 'enviada', 'reaberta')),
  respostas TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(respostas) AND json_type(respostas) = 'object'),
  enviada_em TEXT CHECK (enviada_em IS strftime('%Y-%m-%dT%H:%M:%fZ', enviada_em)), -- último envio
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) CHECK (atualizado_em IS strftime('%Y-%m-%dT%H:%M:%fZ', atualizado_em)),
  CHECK ((situacao = 'rascunho') = (enviada_em IS NULL))
) STRICT;

-- Cada envio vira uma versão. Preenchida SÓ pelos triggers abaixo.
CREATE TABLE pre_consultas_versoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  paciente_id INTEGER NOT NULL REFERENCES pacientes (id) ON DELETE RESTRICT,
  versao INTEGER NOT NULL CHECK (versao > 0),
  respostas TEXT NOT NULL,
  enviada_em TEXT NOT NULL,
  UNIQUE (paciente_id, versao)
) STRICT;
CREATE TRIGGER pre_consultas_versao_insert AFTER INSERT ON pre_consultas WHEN NEW.situacao = 'enviada'
BEGIN
  INSERT INTO pre_consultas_versoes (paciente_id, versao, respostas, enviada_em)
  SELECT NEW.paciente_id, coalesce(max(versao), 0) + 1, NEW.respostas, NEW.enviada_em
  FROM pre_consultas_versoes WHERE paciente_id = NEW.paciente_id;
END;
CREATE TRIGGER pre_consultas_versao_update AFTER UPDATE ON pre_consultas WHEN NEW.situacao = 'enviada' AND OLD.situacao <> 'enviada'
BEGIN
  INSERT INTO pre_consultas_versoes (paciente_id, versao, respostas, enviada_em)
  SELECT NEW.paciente_id, coalesce(max(versao), 0) + 1, NEW.respostas, NEW.enviada_em
  FROM pre_consultas_versoes WHERE paciente_id = NEW.paciente_id;
END;
-- Enviada é somente leitura: a única mudança aceita é reabrir, sem mexer nas respostas.
CREATE TRIGGER pre_consultas_enviada BEFORE UPDATE ON pre_consultas
WHEN OLD.situacao = 'enviada' AND (NEW.situacao <> 'reaberta' OR NEW.respostas <> OLD.respostas)
BEGIN SELECT RAISE(ABORT, 'pre_consulta_enviada'); END;
CREATE TRIGGER pre_consultas_sem_delete BEFORE DELETE ON pre_consultas WHEN OLD.situacao <> 'rascunho'
BEGIN SELECT RAISE(ABORT, 'registro_imutavel'); END;
CREATE TRIGGER pre_consultas_versoes_sem_update BEFORE UPDATE ON pre_consultas_versoes BEGIN SELECT RAISE(ABORT, 'registro_imutavel'); END;
CREATE TRIGGER pre_consultas_versoes_sem_delete BEFORE DELETE ON pre_consultas_versoes BEGIN SELECT RAISE(ABORT, 'registro_imutavel'); END;

-- ---------------------------------------------------------------- evolução (prontuário)

CREATE TABLE evolucoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  paciente_id INTEGER NOT NULL REFERENCES pacientes (id) ON DELETE RESTRICT,
  consulta_id INTEGER,
  situacao TEXT NOT NULL DEFAULT 'rascunho' CHECK (situacao IN ('rascunho', 'finalizada')),
  data_hora TEXT NOT NULL CHECK (data_hora IS strftime('%Y-%m-%dT%H:%M:%fZ', data_hora)),
  tipo TEXT NOT NULL CHECK (tipo IN ('primeira', 'retorno')),
  modalidade TEXT NOT NULL CHECK (modalidade IN ('presencial', 'online')),
  relato TEXT NOT NULL DEFAULT '',
  triagem TEXT NOT NULL DEFAULT '',
  peso_kg REAL CHECK (peso_kg BETWEEN 1 AND 700),
  altura_cm REAL CHECK (altura_cm BETWEEN 40 AND 280),
  imc REAL GENERATED ALWAYS AS (round(peso_kg * 10000.0 / (altura_cm * altura_cm), 1)) STORED, -- calculada: não gravar
  cintura_cm REAL CHECK (cintura_cm BETWEEN 10 AND 400),
  quadril_cm REAL CHECK (quadril_cm BETWEEN 10 AND 400),
  gordura_pct REAL CHECK (gordura_pct BETWEEN 0 AND 100),
  gordura_metodo TEXT NOT NULL DEFAULT '',
  origem_medidas TEXT CHECK (origem_medidas IN ('aferida', 'autorreferida')), -- NULL = sem medidas
  exame_fisico TEXT NOT NULL DEFAULT '',
  exames TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(exames) AND json_type(exames) = 'array'), -- [{nome,valor,unidade,data}]
  diagnostico TEXT NOT NULL DEFAULT '',
  conduta TEXT NOT NULL DEFAULT '',
  metas TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(metas) AND json_type(metas) = 'array'),    -- [{texto,situacao}]
  proximo_retorno TEXT NOT NULL DEFAULT '',
  encerramento TEXT CHECK (encerramento IN ('alta', 'abandono', 'obito')), -- NULL = em acompanhamento
  anotacao_privada TEXT NOT NULL DEFAULT '',
  -- autoria: autor_nome e autor_crn são copiados da configuração ao finalizar
  autor_id INTEGER NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT,
  autor_nome TEXT NOT NULL DEFAULT '',
  autor_crn TEXT NOT NULL DEFAULT '',
  finalizada_em TEXT CHECK (finalizada_em IS strftime('%Y-%m-%dT%H:%M:%fZ', finalizada_em)),
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) CHECK (criado_em IS strftime('%Y-%m-%dT%H:%M:%fZ', criado_em)),
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) CHECK (atualizado_em IS strftime('%Y-%m-%dT%H:%M:%fZ', atualizado_em)),
  FOREIGN KEY (consulta_id, paciente_id) REFERENCES consultas (id, paciente_id) ON DELETE RESTRICT, -- consulta do mesmo paciente
  UNIQUE (id, paciente_id),
  CHECK ((situacao = 'finalizada') = (finalizada_em IS NOT NULL)),
  CHECK (situacao = 'rascunho' OR (length(trim(relato)) > 0 AND length(trim(diagnostico)) > 0
    AND length(trim(conduta)) > 0 AND length(trim(autor_nome)) > 0))
) STRICT;
CREATE INDEX evolucoes_paciente ON evolucoes (paciente_id, data_hora);
CREATE INDEX evolucoes_consulta ON evolucoes (consulta_id, paciente_id);
CREATE INDEX evolucoes_autor ON evolucoes (autor_id);
CREATE TRIGGER evolucoes_finalizada_update BEFORE UPDATE ON evolucoes WHEN OLD.situacao = 'finalizada'
BEGIN SELECT RAISE(ABORT, 'evolucao_imutavel'); END;
CREATE TRIGGER evolucoes_finalizada_delete BEFORE DELETE ON evolucoes WHEN OLD.situacao = 'finalizada'
BEGIN SELECT RAISE(ABORT, 'evolucao_imutavel'); END;

CREATE TABLE evolucao_adendos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  evolucao_id INTEGER NOT NULL REFERENCES evolucoes (id) ON DELETE RESTRICT,
  texto TEXT NOT NULL CHECK (length(trim(texto)) > 0),
  autor_id INTEGER NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT,
  autor_nome TEXT NOT NULL,
  autor_crn TEXT NOT NULL,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) CHECK (criado_em IS strftime('%Y-%m-%dT%H:%M:%fZ', criado_em))
) STRICT;
CREATE INDEX evolucao_adendos_evolucao ON evolucao_adendos (evolucao_id, id);
CREATE INDEX evolucao_adendos_autor ON evolucao_adendos (autor_id);
CREATE TRIGGER evolucao_adendos_exige_finalizada BEFORE INSERT ON evolucao_adendos
WHEN (SELECT situacao FROM evolucoes WHERE id = NEW.evolucao_id) = 'rascunho'
BEGIN SELECT RAISE(ABORT, 'adendo_exige_finalizada'); END;
CREATE TRIGGER evolucao_adendos_sem_update BEFORE UPDATE ON evolucao_adendos BEGIN SELECT RAISE(ABORT, 'registro_imutavel'); END;
CREATE TRIGGER evolucao_adendos_sem_delete BEFORE DELETE ON evolucao_adendos BEGIN SELECT RAISE(ABORT, 'registro_imutavel'); END;

-- ---------------------------------------------------------------- planos

-- Nasce sempre como rascunho, sem versao/codigo. Publicar, em UMA transação e nesta ordem:
--   1) UPDATE planos SET situacao='substituido' WHERE paciente_id=? AND situacao='publicado'
--   2) UPDATE planos SET situacao='publicado', versao=<max+1>, publicado_em, codigo, autor_nome, autor_crn WHERE id=? AND situacao='rascunho'
CREATE TABLE planos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  paciente_id INTEGER NOT NULL REFERENCES pacientes (id) ON DELETE RESTRICT,
  evolucao_id INTEGER,
  titulo TEXT NOT NULL CHECK (length(trim(titulo)) > 0),
  situacao TEXT NOT NULL DEFAULT 'rascunho' CHECK (situacao IN ('rascunho', 'publicado', 'substituido')),
  versao INTEGER CHECK (versao > 0),    -- NULL no rascunho
  codigo TEXT UNIQUE CHECK (length(codigo) >= 12), -- verificador público, aleatório; NULL no rascunho
  publicado_em TEXT CHECK (publicado_em IS strftime('%Y-%m-%dT%H:%M:%fZ', publicado_em)),
  vigencia_inicio TEXT CHECK (vigencia_inicio IS date(vigencia_inicio)),
  vigencia_fim TEXT CHECK (vigencia_fim IS date(vigencia_fim)),
  objetivo TEXT NOT NULL DEFAULT '',
  orientacoes TEXT NOT NULL DEFAULT '',
  meta_agua_ml REAL CHECK (meta_agua_ml >= 0),
  energia_kcal REAL CHECK (energia_kcal >= 0),
  proteina_g REAL CHECK (proteina_g >= 0),
  carboidrato_g REAL CHECK (carboidrato_g >= 0),
  gordura_g REAL CHECK (gordura_g >= 0),
  fibra_g REAL CHECK (fibra_g >= 0),
  consistencia TEXT NOT NULL DEFAULT '',
  ocultar_valores INTEGER NOT NULL DEFAULT 0 CHECK (ocultar_valores IN (0, 1)),
  autor_nome TEXT NOT NULL DEFAULT '',  -- copiados da configuração ao publicar
  autor_crn TEXT NOT NULL DEFAULT '',
  recebido_em TEXT CHECK (recebido_em IS strftime('%Y-%m-%dT%H:%M:%fZ', recebido_em)),
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) CHECK (criado_em IS strftime('%Y-%m-%dT%H:%M:%fZ', criado_em)),
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) CHECK (atualizado_em IS strftime('%Y-%m-%dT%H:%M:%fZ', atualizado_em)),
  FOREIGN KEY (evolucao_id, paciente_id) REFERENCES evolucoes (id, paciente_id) ON DELETE RESTRICT, -- evolução do mesmo paciente
  UNIQUE (paciente_id, versao),
  CHECK (vigencia_fim IS NULL OR vigencia_inicio IS NULL OR vigencia_fim >= vigencia_inicio),
  CHECK ((situacao = 'rascunho') = (versao IS NULL)),
  CHECK ((situacao = 'rascunho') = (codigo IS NULL)),
  CHECK ((situacao = 'rascunho') = (publicado_em IS NULL)),
  CHECK (situacao <> 'rascunho' OR recebido_em IS NULL),
  CHECK (situacao = 'rascunho' OR length(trim(autor_nome)) > 0)
) STRICT;
CREATE UNIQUE INDEX planos_um_publicado ON planos (paciente_id) WHERE situacao = 'publicado';
CREATE INDEX planos_evolucao ON planos (evolucao_id, paciente_id);

CREATE TABLE plano_refeicoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plano_id INTEGER NOT NULL REFERENCES planos (id) ON DELETE CASCADE,
  ordem INTEGER NOT NULL CHECK (ordem >= 0),
  nome TEXT NOT NULL CHECK (length(trim(nome)) > 0),
  horario TEXT CHECK (horario IS strftime('%H:%M', horario)), -- NULL = sem horário fixo
  observacao TEXT NOT NULL DEFAULT '',
  UNIQUE (plano_id, ordem)
) STRICT;

CREATE TABLE plano_itens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  refeicao_id INTEGER NOT NULL REFERENCES plano_refeicoes (id) ON DELETE CASCADE,
  ordem INTEGER NOT NULL CHECK (ordem >= 0),
  alimento TEXT NOT NULL CHECK (length(trim(alimento)) > 0),
  medida_caseira TEXT NOT NULL DEFAULT '',
  quantidade REAL CHECK (quantidade > 0),
  unidade TEXT CHECK (unidade IN ('g', 'ml')),
  substituicoes TEXT NOT NULL DEFAULT '',
  CHECK ((quantidade IS NULL) = (unidade IS NULL)),
  UNIQUE (refeicao_id, ordem)
) STRICT;

CREATE TRIGGER planos_nasce_rascunho BEFORE INSERT ON planos WHEN NEW.situacao <> 'rascunho'
BEGIN SELECT RAISE(ABORT, 'plano_imutavel'); END;
CREATE TRIGGER planos_publicar_com_itens BEFORE UPDATE OF situacao ON planos
WHEN OLD.situacao = 'rascunho' AND NEW.situacao <> 'rascunho' AND NOT EXISTS (
  SELECT 1 FROM plano_refeicoes r JOIN plano_itens i ON i.refeicao_id = r.id WHERE r.plano_id = OLD.id)
BEGIN SELECT RAISE(ABORT, 'plano_sem_itens'); END;
-- Depois de publicado só mudam: situacao (publicado -> substituido), recebido_em (uma vez) e atualizado_em.
CREATE TRIGGER planos_conteudo_imutavel BEFORE UPDATE OF id, paciente_id, evolucao_id, titulo, versao, codigo, publicado_em,
  vigencia_inicio, vigencia_fim, objetivo, orientacoes, meta_agua_ml, energia_kcal, proteina_g, carboidrato_g, gordura_g,
  fibra_g, consistencia, ocultar_valores, autor_nome, autor_crn, criado_em ON planos WHEN OLD.situacao <> 'rascunho'
BEGIN SELECT RAISE(ABORT, 'plano_imutavel'); END;
CREATE TRIGGER planos_situacao BEFORE UPDATE OF situacao ON planos
WHEN OLD.situacao <> 'rascunho' AND NEW.situacao <> OLD.situacao AND NOT (OLD.situacao = 'publicado' AND NEW.situacao = 'substituido')
BEGIN SELECT RAISE(ABORT, 'plano_imutavel'); END;
CREATE TRIGGER planos_recebido_uma_vez BEFORE UPDATE OF recebido_em ON planos
WHEN OLD.recebido_em IS NOT NULL AND NEW.recebido_em IS NOT OLD.recebido_em
BEGIN SELECT RAISE(ABORT, 'plano_imutavel'); END;
CREATE TRIGGER planos_sem_delete BEFORE DELETE ON planos WHEN OLD.situacao <> 'rascunho'
BEGIN SELECT RAISE(ABORT, 'plano_imutavel'); END;

CREATE TRIGGER plano_refeicoes_insert BEFORE INSERT ON plano_refeicoes
WHEN (SELECT situacao FROM planos WHERE id = NEW.plano_id) <> 'rascunho'
BEGIN SELECT RAISE(ABORT, 'plano_imutavel'); END;
CREATE TRIGGER plano_refeicoes_update BEFORE UPDATE ON plano_refeicoes
WHEN EXISTS (SELECT 1 FROM planos WHERE id IN (OLD.plano_id, NEW.plano_id) AND situacao <> 'rascunho')
BEGIN SELECT RAISE(ABORT, 'plano_imutavel'); END;
CREATE TRIGGER plano_refeicoes_delete BEFORE DELETE ON plano_refeicoes
WHEN (SELECT situacao FROM planos WHERE id = OLD.plano_id) <> 'rascunho'
BEGIN SELECT RAISE(ABORT, 'plano_imutavel'); END;
CREATE TRIGGER plano_itens_insert BEFORE INSERT ON plano_itens
WHEN (SELECT p.situacao FROM plano_refeicoes r JOIN planos p ON p.id = r.plano_id WHERE r.id = NEW.refeicao_id) <> 'rascunho'
BEGIN SELECT RAISE(ABORT, 'plano_imutavel'); END;
CREATE TRIGGER plano_itens_update BEFORE UPDATE ON plano_itens
WHEN EXISTS (SELECT 1 FROM plano_refeicoes r JOIN planos p ON p.id = r.plano_id
  WHERE r.id IN (OLD.refeicao_id, NEW.refeicao_id) AND p.situacao <> 'rascunho')
BEGIN SELECT RAISE(ABORT, 'plano_imutavel'); END;
CREATE TRIGGER plano_itens_delete BEFORE DELETE ON plano_itens
WHEN (SELECT p.situacao FROM plano_refeicoes r JOIN planos p ON p.id = r.plano_id WHERE r.id = OLD.refeicao_id) <> 'rascunho'
BEGIN SELECT RAISE(ABORT, 'plano_imutavel'); END;

-- ---------------------------------------------------------------- configuração

-- Chave/valor em texto. Vazio = a dona ainda não informou. Booleano: 'true' ou ''. Números em texto.
CREATE TABLE configuracao (
  chave TEXT PRIMARY KEY CHECK (length(chave) > 0),
  valor TEXT NOT NULL DEFAULT '',
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

INSERT INTO configuracao (chave, valor) VALUES
  ('nome_profissional', ''), ('crn_regiao', ''), ('crn_numero', ''), ('email_contato', ''),
  ('contato_privacidade', ''), ('whatsapp', ''), ('telefone', ''),
  ('endereco', ''), ('bairro', ''), ('cidade', ''), ('uf', ''), ('cep', ''),
  ('link_mapa', ''), ('horario_atendimento', ''), ('instagram', ''), ('dominio', ''),
  ('foto_perfil', ''), ('biografia', ''), ('formacao', ''), ('especialidade_registrada', ''),
  ('teleconsulta_ativa', ''), ('cadastro_enutricionista', ''), ('termo_teleconsulta', ''), ('versao_termo_teleconsulta', ''),
  ('ferramenta_video', ''),
  ('duracao_primeira', '120'), ('duracao_retorno', '60'), ('intervalo_min', '60'),
  ('inicios_primeira', '07:00 10:00 13:00 16:00'), ('inicios_retorno', '07:00 09:00 11:00 13:00 15:00 17:00'),
  ('antecedencia_min_horas', '12'), ('antecedencia_max_dias', '60'), ('cancelamento_horas', '24'), ('taxa_cancelamento', ''), ('prazo_plano_dias', '5'),
  ('preco_basico', ''), ('preco_intermediario', ''), ('preco_avancado', ''), ('exibir_valores', ''), ('convenios', ''), ('cpf_cnpj', ''),
  ('texto_privacidade', ''), ('versao_privacidade', '1'), ('texto_termos', ''), ('modo_demo', '');
