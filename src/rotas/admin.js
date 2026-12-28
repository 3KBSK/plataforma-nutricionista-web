import express from 'express';
import { problemaNoNascimento } from '../auth/validacao.js';
import { transacao } from '../db/index.js';
import {
  COLUNAS_CONSULTA, conferirHorarioDoPainel, consultaParaJson, inserirConsulta,
} from '../servicos/agenda.js';
import { configuracaoDoPainel, lerConfiguracao, salvarConfiguracao } from '../servicos/configuracao.js';
import { conflito, invalido, naoEncontrado } from '../servicos/erros.js';
import { EVOLUCAO, PLANO } from '../servicos/esquemas.js';
import { diaLocal, localParaMs, somarDias } from '../servicos/horarios.js';
import { criarPlano, lerPlano, listarPlanos, publicarPlano, salvarPlano } from '../servicos/planos.js';
import {
  criarAdendo, finalizarEvolucao, lerEvolucao, lerPreConsulta, listarEvolucoes, salvarEvolucao, versoesPreConsulta,
} from '../servicos/prontuario.js';
import { registrar } from '../servicos/trilha.js';
import {
  booleano, dia, email, hora, inteiro, inteiroDaQuery, instante, lista, objeto, opcao, telefone, texto, urlHttps, validar,
} from '../servicos/validar.js';
import {
  ID, MODALIDADE, TIPO, aceite, idDaRota, lerCadastro, registrarConsentimento, termoAceito,
} from './comum.js';

const POR_PAGINA = 20;
const semAcento = (v) => String(v).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Todas as palavras, em qualquer ordem, em nome, nome social ou e-mail; ou o telefone, com ou sem máscara e +55. */
function pacienteCombina(nome, nomeSocial, email, telefoneSalvo, busca) {
  const digitos = /^[\d\s()+.-]+$/.test(busca) ? busca.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '') : '';
  if (digitos.length >= 3 && telefoneSalvo.includes(digitos)) return 1;
  const alvo = semAcento(`${nome}\n${nomeSocial}\n${email}`);
  return Number(semAcento(busca).split(/\s+/).every((palavra) => alvo.includes(palavra)));
}

export function rotasAdmin({ db, agora, auth, origemDe }) {
  const rotas = express.Router();
  // O SQLite só ignora maiúsculas em ASCII: "joao" precisa achar "João", e ordenar junto.
  db.function('sem_acento', { deterministic: true }, semAcento);
  db.function('paciente_combina', { deterministic: true }, pacienteCombina);

  const trilha = (req, acao, tipo, id, paciente_id = null) =>
    registrar(db, { usuario: req.usuario, agora: agora(), acao, tipo, id, paciente_id });
  /** Listas também revelam quem é paciente e parte do que informou: uma linha por pessoa mostrada. */
  const trilhaDaLista = (req, itens) => transacao(db, () => {
    for (const id of new Set(itens.map((i) => i.paciente?.id ?? i.id))) trilha(req, 'ler', 'paciente', id, id);
  });
  const link = (req, { caminho, expira_em }) => ({ link: origemDe(req) + caminho, expira_em });

  // ---------------------------------------------------------------- agenda

  const SELECT_AGENDA = `SELECT ${COLUNAS_CONSULTA}, u.nome AS paciente_nome,
      coalesce(pc.situacao = 'enviada', 0) AS pre_consulta_enviada
    FROM consultas c JOIN usuarios u ON u.id = c.paciente_id LEFT JOIN pre_consultas pc ON pc.paciente_id = c.paciente_id`;
  const itemDaAgenda = (c, config, quando) => ({
    ...consultaParaJson(c, { config, agora: quando, admin: true }),
    paciente: { id: c.paciente_id, nome: c.paciente_nome },
    pre_consulta_enviada: c.pre_consulta_enviada === 1,
  });
  const lerConsulta = (id) => {
    const c = db.prepare(`${SELECT_AGENDA} WHERE c.id = ?`).get(id);
    if (!c) throw naoEncontrado();
    return itemDaAgenda(c, lerConfiguracao(db), agora());
  };

  rotas.get('/agenda', (req, res) => {
    const quando = agora();
    const { de, dias } = validar(req.query, { de: dia, dias: inteiroDaQuery(1, 42, 7) });
    const primeiro = de ?? diaLocal(quando);
    const inicio = new Date(localParaMs(primeiro, '00:00')).toISOString();
    const fim = new Date(localParaMs(somarDias(primeiro, dias), '00:00')).toISOString();
    const config = lerConfiguracao(db);
    const itens = db.prepare(`${SELECT_AGENDA} WHERE c.inicio >= ? AND c.inicio < ? ORDER BY c.inicio, c.id`)
      .all(inicio, fim).map((c) => itemDaAgenda(c, config, quando));
    trilhaDaLista(req, itens);
    res.json({
      itens,
      bloqueios: db.prepare('SELECT id, inicio, fim, motivo FROM bloqueios WHERE fim > ? AND inicio < ? ORDER BY inicio').all(inicio, fim),
    });
  });

  rotas.post('/consultas', (req, res) => {
    const dados = validar(req.body, {
      paciente_id: ID.obrigatorio, tipo: TIPO.obrigatorio, modalidade: MODALIDADE.obrigatorio, inicio: instante.obrigatorio,
    });
    const id = transacao(db, () => {
      const quando = agora();
      const config = lerConfiguracao(db);
      exigirContaAtiva(lerCadastro(db, dados.paciente_id));
      if (dados.modalidade === 'online' && !config.teleconsulta_ativa) {
        throw invalido({ modalidade: 'Ative a teleconsulta na configuração antes de marcar online.' });
      }
      const vaga = conferirHorarioDoPainel(db, config, { ...dados, agora: quando });
      return inserirConsulta(db, { ...dados, ...vaga, agora: quando, usuario: req.usuario });
    });
    res.status(201).json(lerConsulta(id));
  });

  rotas.patch('/consultas/:id', (req, res) => {
    const id = idDaRota(req);
    transacao(db, () => {
      const atual = lerConsulta(id);
      const dados = validar(req.body, {
        situacao: opcao('agendada', 'realizada', 'faltou', 'cancelada_paciente', 'cancelada_nutricionista').obrigatorio,
        inicio: instante.obrigatorio, link_video: urlHttps(),
      }, { parcial: true });
      const quando = agora();
      const carimbo = [quando.toISOString(), req.usuario.id, id];

      if (dados.inicio && dados.inicio !== atual.inicio) {
        if (atual.situacao !== 'agendada') throw conflito('consulta_encerrada', 'Só consulta agendada pode ser remarcada.');
        const vaga = conferirHorarioDoPainel(db, lerConfiguracao(db), { tipo: atual.tipo, inicio: dados.inicio, agora: quando, exceto: id });
        db.prepare('UPDATE consultas SET inicio = ?, fim = ?, intervalo_min = ?, atualizado_em = ?, atualizado_por = ? WHERE id = ?')
          .run(dados.inicio, vaga.fim, vaga.intervalo, ...carimbo);
      }
      if (dados.situacao && dados.situacao !== atual.situacao) {
        const encerrada = ['realizada', 'faltou'];
        // Engano entre "realizada" e "faltou" pode ser corrigido; cancelada já liberou o horário.
        const permitida = atual.situacao === 'agendada'
          || (encerrada.includes(atual.situacao) && encerrada.includes(dados.situacao));
        if (!permitida) throw conflito('consulta_encerrada', 'Esta consulta já foi encerrada e não muda para essa situação.');
        if (encerrada.includes(dados.situacao) && (dados.inicio ?? atual.inicio) > quando.toISOString()) {
          throw invalido({ situacao: 'A consulta ainda não começou.' });
        }
        db.prepare('UPDATE consultas SET situacao = ?, atualizado_em = ?, atualizado_por = ? WHERE id = ?')
          .run(dados.situacao, ...carimbo);
      }
      if ('link_video' in dados) {
        if (dados.link_video && atual.modalidade !== 'online') throw invalido({ link_video: 'Só consulta online tem link de vídeo.' });
        db.prepare('UPDATE consultas SET link_video = ?, atualizado_em = ?, atualizado_por = ? WHERE id = ?')
          .run(dados.link_video ?? '', ...carimbo);
      }
    });
    res.json(lerConsulta(id));
  });

  const lerDisponibilidade = () => ({
    janelas: db.prepare('SELECT dia_semana, inicio, fim, modalidade FROM disponibilidade ORDER BY dia_semana, inicio').all(),
  });
  rotas.get('/disponibilidade', (req, res) => res.json(lerDisponibilidade()));

  rotas.put('/disponibilidade', (req, res) => {
    const { janelas } = validar(req.body, {
      janelas: lista(objeto({
        dia_semana: inteiro(0, 6).obrigatorio, inicio: hora.obrigatorio, fim: hora.obrigatorio,
        modalidade: opcao('presencial', 'online', 'ambas').obrigatorio,
      }).obrigatorio, 70).obrigatorio,
    });
    const campos = {};
    janelas.forEach((a, i) => {
      if (a.fim <= a.inicio) campos[`janelas.${i}.fim`] = 'O fim precisa ser depois do início.';
      else if (janelas.slice(0, i).some((b) => a.dia_semana === b.dia_semana && a.inicio < b.fim && b.inicio < a.fim)) {
        campos[`janelas.${i}.inicio`] = 'Esta janela se sobrepõe a outra do mesmo dia.';
      }
    });
    if (Object.keys(campos).length) throw invalido(campos);
    transacao(db, () => {
      db.exec('DELETE FROM disponibilidade');
      const inserir = db.prepare('INSERT INTO disponibilidade (dia_semana, inicio, fim, modalidade) VALUES (?, ?, ?, ?)');
      for (const j of janelas) inserir.run(j.dia_semana, j.inicio, j.fim, j.modalidade);
    });
    res.json(lerDisponibilidade());
  });

  rotas.get('/bloqueios', (req, res) => res.json({
    itens: db.prepare('SELECT id, inicio, fim, motivo FROM bloqueios WHERE fim > ? ORDER BY inicio').all(agora().toISOString()),
  }));

  rotas.post('/bloqueios', (req, res) => {
    const b = validar(req.body, {
      inicio: instante.obrigatorio, fim: instante.obrigatorio, motivo: texto(300), confirmar_conflitos: booleano,
    });
    const quando = agora();
    if (b.fim <= b.inicio) throw invalido({ fim: 'O fim precisa ser depois do início.' });
    if (b.fim <= quando.toISOString()) throw invalido({ fim: 'Escolha um período futuro.' });
    const id = transacao(db, () => {
      const config = lerConfiguracao(db);
      const conflitos = db.prepare(`${SELECT_AGENDA} WHERE c.situacao = 'agendada' AND c.fim > ? AND c.inicio < ? ORDER BY c.inicio`)
        .all(b.inicio, b.fim).map((c) => itemDaAgenda(c, config, quando));
      if (conflitos.length && !b.confirmar_conflitos) {
        throw conflito('ha_consultas', 'Há consultas marcadas neste período. Elas continuam marcadas se você confirmar o bloqueio.', { conflitos });
      }
      return db.prepare('INSERT INTO bloqueios (inicio, fim, motivo, criado_em) VALUES (?, ?, ?, ?)')
        .run(b.inicio, b.fim, b.motivo ?? '', quando.toISOString()).lastInsertRowid;
    });
    res.status(201).json(db.prepare('SELECT id, inicio, fim, motivo FROM bloqueios WHERE id = ?').get(id));
  });

  rotas.delete('/bloqueios/:id', (req, res) => {
    if (!db.prepare('DELETE FROM bloqueios WHERE id = ?').run(idDaRota(req)).changes) throw naoEncontrado();
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------- pacientes

  /** Sem envio não há consentimento de saúde: vale o último envio, nunca o que a pessoa ainda está escrevendo. */
  function preConsultaEnviada(id) {
    const atual = lerPreConsulta(db, id);
    const versoes = versoesPreConsulta(db, id);
    return { ...atual, respostas: versoes[0]?.respostas ?? {}, versoes };
  }

  function exigirContaAtiva(paciente) {
    if (paciente.situacao !== 'ativa') throw conflito('conta_desativada', 'A conta deste paciente está desativada.');
  }

  rotas.get('/pacientes', (req, res) => {
    const { busca, pagina } = validar(req.query, { busca: texto(100), pagina: inteiroDaQuery(1, 100_000, 1) });
    // shortcut: varre a tabela a cada busca, trocar por FTS5 acima de ~50 mil pacientes
    const filtro = `FROM usuarios u JOIN pacientes p ON p.id = u.id WHERE :busca IS NULL
      OR paciente_combina(u.nome, p.nome_social, u.email, p.telefone, :busca)`;
    const valores = { busca };
    const itens = db.prepare(`SELECT u.id, u.nome, p.nome_social, u.email, p.telefone, p.nascimento, u.situacao,
        u.senha_hash IS NOT NULL AS ativado ${filtro} ORDER BY sem_acento(u.nome), u.id LIMIT :limite OFFSET :pular`)
      .all({ ...valores, limite: POR_PAGINA, pular: (pagina - 1) * POR_PAGINA }).map((p) => ({ ...p, ativado: p.ativado === 1 }));
    trilhaDaLista(req, itens);
    res.json({
      itens,
      total: db.prepare(`SELECT count(*) AS n ${filtro}`).get(valores).n,
      pagina, por_pagina: POR_PAGINA,
    });
  });

  rotas.post('/pacientes', (req, res) => {
    const dados = validar(req.body, {
      nome: texto(200).obrigatorio, email: email.obrigatorio, telefone: telefone.obrigatorio, nascimento: texto(20),
    });
    const quando = agora();
    if (dados.nome.length < 2) throw invalido({ nome: 'Informe o nome completo.' });
    const nascimento = problemaNoNascimento(dados.nascimento, quando, 'O sistema atende somente maiores de 18 anos.');
    if (nascimento) throw invalido({ nascimento });
    const { id, acesso } = transacao(db, () => {
      if (db.prepare('SELECT 1 FROM usuarios WHERE email = ?').get(dados.email)) {
        throw conflito('email_em_uso', 'Já existe uma conta com este e-mail.');
      }
      const novo = Number(db.prepare("INSERT INTO usuarios (papel, nome, email, criado_em) VALUES ('paciente', ?, ?, ?)")
        .run(dados.nome, dados.email, quando.toISOString()).lastInsertRowid);
      db.prepare('INSERT INTO pacientes (id, telefone, nascimento, atualizado_em) VALUES (?, ?, ?, ?)')
        .run(novo, dados.telefone, dados.nascimento, quando.toISOString());
      trilha(req, 'criar', 'paciente', novo, novo);
      return { id: novo, acesso: auth.criarLinkAcesso(novo, 'ativacao') };
    });
    const { link: link_ativacao, expira_em } = link(req, acesso);
    res.status(201).json({ paciente: lerCadastro(db, id), link_ativacao, expira_em });
  });

  rotas.get('/pacientes/:id', (req, res) => {
    const id = idDaRota(req);
    const paciente = lerCadastro(db, id);
    const config = lerConfiguracao(db);
    const quando = agora();
    const evolucoes = listarEvolucoes(db, id);
    const preConsulta = preConsultaEnviada(id);
    transacao(db, () => {
      trilha(req, 'ler', 'paciente', id, id);
      if (preConsulta.situacao !== 'nenhuma') trilha(req, 'ler', 'pre_consulta', id, id);
      for (const e of evolucoes) trilha(req, 'ler', 'evolucao', e.id, id);
    });
    res.json({
      paciente,
      termo_teleconsulta_aceito: termoAceito(db, id, config),
      consultas: db.prepare(`${SELECT_AGENDA} WHERE c.paciente_id = ? ORDER BY c.inicio DESC`).all(id)
        .map((c) => itemDaAgenda(c, config, quando)),
      planos: listarPlanos(db, id, { rascunhos: true }),
      evolucoes,
      pre_consulta: preConsulta,
    });
  });

  rotas.post('/pacientes/:id/link-senha', (req, res) => {
    const id = idDaRota(req);
    const paciente = lerCadastro(db, id);
    validar(req.body, { identidade_conferida: aceite('Confirme que conferiu a identidade da pessoa.') });
    exigirContaAtiva(paciente);
    const acesso = transacao(db, () => {
      trilha(req, 'gerar_link', 'conta', id, id);
      return auth.criarLinkAcesso(id, paciente.ativado ? 'nova_senha' : 'ativacao');
    });
    res.json(link(req, acesso));
  });

  rotas.post('/pacientes/:id/pre-consulta/reabrir', (req, res) => {
    const id = idDaRota(req);
    validar(req.body, {});
    lerCadastro(db, id);
    transacao(db, () => {
      const { changes } = db.prepare("UPDATE pre_consultas SET situacao = 'reaberta', atualizado_em = ? WHERE paciente_id = ? AND situacao = 'enviada'")
        .run(agora().toISOString(), id);
      if (!changes) throw conflito('pre_consulta_nao_enviada', 'Só uma pré-consulta enviada pode ser reaberta.');
      trilha(req, 'reabrir', 'pre_consulta', id, id);
    });
    res.json(preConsultaEnviada(id));
  });

  // ---------------------------------------------------------------- evoluções

  rotas.post('/pacientes/:id/evolucoes', (req, res) => {
    const pacienteId = idDaRota(req);
    lerCadastro(db, pacienteId);
    const dados = validar(req.body, EVOLUCAO, { parcial: true });
    const id = transacao(db, () => {
      const nova = salvarEvolucao(db, { pacienteId, dados, usuario: req.usuario, agora: agora() });
      trilha(req, 'criar', 'evolucao', nova, pacienteId);
      return nova;
    });
    res.status(201).json(lerEvolucao(db, id));
  });

  rotas.put('/evolucoes/:id', (req, res) => {
    const id = idDaRota(req);
    const { paciente_id } = lerEvolucao(db, id);
    const dados = validar(req.body, EVOLUCAO, { parcial: true });
    transacao(db, () => {
      salvarEvolucao(db, { id, dados, usuario: req.usuario, agora: agora() });
      trilha(req, 'editar', 'evolucao', id, paciente_id);
    });
    res.json(lerEvolucao(db, id));
  });

  rotas.post('/evolucoes/:id/finalizar', (req, res) => {
    const id = idDaRota(req);
    validar(req.body, {});
    const { paciente_id } = lerEvolucao(db, id);
    transacao(db, () => {
      finalizarEvolucao(db, id, lerConfiguracao(db), agora());
      trilha(req, 'finalizar', 'evolucao', id, paciente_id);
    });
    res.json(lerEvolucao(db, id));
  });

  rotas.post('/evolucoes/:id/adendos', (req, res) => {
    const id = idDaRota(req);
    const { paciente_id } = lerEvolucao(db, id);
    const dados = validar(req.body, { texto: texto(10_000).obrigatorio });
    transacao(db, () => {
      const adendo = criarAdendo(db, id, { ...dados, usuario: req.usuario, config: lerConfiguracao(db), agora: agora() });
      trilha(req, 'criar', 'adendo', adendo, paciente_id);
    });
    res.status(201).json(lerEvolucao(db, id));
  });

  // ---------------------------------------------------------------- planos

  rotas.post('/pacientes/:id/planos', (req, res) => {
    const pacienteId = idDaRota(req);
    lerCadastro(db, pacienteId);
    const { duplicar_de } = validar(req.body, { duplicar_de: ID });
    const id = transacao(db, () => {
      const novo = criarPlano(db, pacienteId, duplicar_de, agora());
      if (duplicar_de) trilha(req, 'duplicar', 'plano', duplicar_de, lerPlano(db, duplicar_de).paciente.id);
      trilha(req, 'criar', 'plano', novo, pacienteId);
      return novo;
    });
    res.status(201).json(lerPlano(db, id));
  });

  rotas.get('/planos/:id', (req, res) => {
    const plano = lerPlano(db, idDaRota(req));
    trilha(req, 'ler', 'plano', plano.id, plano.paciente.id);
    res.json(plano);
  });

  rotas.put('/planos/:id', (req, res) => {
    const { id, paciente } = lerPlano(db, idDaRota(req));
    const dados = validar(req.body, PLANO, { parcial: true });
    transacao(db, () => {
      salvarPlano(db, id, dados, agora());
      trilha(req, 'editar', 'plano', id, paciente.id);
    });
    res.json(lerPlano(db, id));
  });

  rotas.post('/planos/:id/publicar', (req, res) => {
    const { id, paciente } = lerPlano(db, idDaRota(req));
    validar(req.body, {});
    transacao(db, () => {
      publicarPlano(db, id, lerConfiguracao(db), agora());
      trilha(req, 'publicar', 'plano', id, paciente.id);
    });
    res.json(lerPlano(db, id));
  });

  // ---------------------------------------------------------------- pedidos de dados

  const lerPedidos = (id = null) => db.prepare(`SELECT p.id, p.tipo, p.mensagem, p.situacao, p.motivo, p.criado_em, p.respondido_em,
      p.paciente_id, u.nome, u.situacao AS conta FROM pedidos_lgpd p JOIN usuarios u ON u.id = p.paciente_id
    WHERE ? IS NULL OR p.id = ? ORDER BY p.situacao <> 'aberto', p.criado_em DESC, p.id DESC`).all(id, id)
    .map(({ paciente_id, nome, conta, ...p }) => ({ ...p, paciente: { id: paciente_id, nome, situacao: conta } }));

  rotas.get('/pedidos', (req, res) => {
    const itens = lerPedidos();
    trilhaDaLista(req, itens);
    res.json({ itens });
  });

  /** Sem prontuário não há dever de guarda: remove a identificação. Devolve se removeu. */
  function removerDadosSemGuarda(id) {
    const guarda = db.prepare(`SELECT EXISTS (SELECT 1 FROM evolucoes WHERE paciente_id = :id)
      OR EXISTS (SELECT 1 FROM planos WHERE paciente_id = :id)
      OR EXISTS (SELECT 1 FROM pre_consultas_versoes WHERE paciente_id = :id)
      OR EXISTS (SELECT 1 FROM consultas WHERE paciente_id = :id AND situacao = 'realizada') AS ha`).get({ id }).ha;
    if (guarda) return false;
    db.prepare("UPDATE usuarios SET nome = 'Conta excluída', email = ?, senha_hash = NULL WHERE id = ?").run(`excluida-${id}@invalid`, id);
    db.prepare(`UPDATE pacientes SET nome_social = '', telefone = '0000000000', nascimento = '1900-01-01', sexo = '', genero = '',
      estado_civil = '', profissao = '', cidade_uf = '', contato_emergencia = '' WHERE id = ?`).run(id);
    db.prepare("UPDATE pedidos_lgpd SET mensagem = '' WHERE paciente_id = ?").run(id);
    return true;
  }

  function desativarConta(req, id, quando) {
    const cadastro = lerCadastro(db, id);
    db.prepare("UPDATE usuarios SET situacao = 'desativada' WHERE id = ?").run(id);
    db.prepare(`UPDATE consultas SET situacao = 'cancelada_nutricionista', atualizado_em = ?, atualizado_por = ?
      WHERE paciente_id = ? AND situacao = 'agendada' AND inicio > ?`).run(quando.toISOString(), req.usuario.id, id, quando.toISOString());
    db.prepare("DELETE FROM pre_consultas WHERE paciente_id = ? AND situacao = 'rascunho'").run(id);
    if (cadastro.aceita_comunicacoes) {
      db.prepare('UPDATE pacientes SET aceita_comunicacoes = 0 WHERE id = ?').run(id);
      registrarConsentimento(db, {
        paciente_id: id, tipo: 'comunicacoes', acao: 'revogado', versao: lerConfiguracao(db).versao_privacidade, agora: quando,
      });
    }
    trilha(req, 'desativar', 'conta', id, id);
  }

  rotas.post('/pedidos/:id/responder', (req, res) => {
    const id = idDaRota(req);
    const [pedido] = lerPedidos(id);
    if (!pedido) throw naoEncontrado();
    const dados = validar(req.body, {
      situacao: opcao('atendido', 'recusado').obrigatorio, motivo: texto(2000), desativar_conta: booleano,
    });
    if (dados.situacao === 'recusado' && !dados.motivo) throw invalido({ motivo: 'Explique o motivo da recusa.' });
    if (dados.desativar_conta && (dados.situacao !== 'atendido' || pedido.tipo !== 'exclusao')) {
      throw invalido({ desativar_conta: 'A conta só é desativada ao atender um pedido de exclusão.' });
    }
    const dados_removidos = transacao(db, () => {
      const quando = agora();
      const { changes } = db.prepare(`UPDATE pedidos_lgpd SET situacao = ?, motivo = ?, respondido_em = ?, respondido_por = ?
        WHERE id = ? AND situacao = 'aberto'`).run(dados.situacao, dados.motivo ?? '', quando.toISOString(), req.usuario.id, id);
      if (!changes) throw conflito('pedido_respondido', 'Este pedido já foi respondido.');
      trilha(req, 'editar', 'pedido', id, pedido.paciente.id);
      if (!dados.desativar_conta) return false;
      desativarConta(req, pedido.paciente.id, quando);
      return removerDadosSemGuarda(pedido.paciente.id);
    });
    res.json({ ...lerPedidos(id)[0], dados_removidos });
  });

  // ---------------------------------------------------------------- configuração

  rotas.get('/configuracao', (req, res) => res.json(configuracaoDoPainel(lerConfiguracao(db))));
  rotas.put('/configuracao', (req, res) =>
    res.json(configuracaoDoPainel(transacao(db, () => salvarConfiguracao(db, req.body, agora())))));

  return rotas;
}
