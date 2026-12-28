import express from 'express';
import { transacao } from '../db/index.js';
import {
  COLUNAS_CONSULTA, conferirHorarioDoSite, consultaParaJson, inserirConsulta, pacientePodeRetorno,
} from '../servicos/agenda.js';
import { lerConfiguracao } from '../servicos/configuracao.js';
import { ErroApi, conflito, invalido, naoEncontrado } from '../servicos/erros.js';
import { PRE_CONSULTA } from '../servicos/esquemas.js';
import { dentroDoPrazo } from '../servicos/horarios.js';
import { lerPlano, listarPlanos } from '../servicos/planos.js';
import { gravarPreConsulta, lerPreConsulta, versoesPreConsulta } from '../servicos/prontuario.js';
import { registrar } from '../servicos/trilha.js';
import { booleano, instante, objeto, opcao, texto, validar } from '../servicos/validar.js';
import {
  ESQUEMA_CONTA, MODALIDADE, TIPO, aceite, idDaRota, lerCadastro, listarPedidos, registrarConsentimento, termoAceito,
} from './comum.js';

export function rotasPaciente({ db, agora }) {
  const rotas = express.Router();
  const trilha = (req, acao, tipo, id) =>
    registrar(db, { usuario: req.usuario, agora: agora(), acao, tipo, id, paciente_id: req.usuario.id });

  const consultaDaPessoa = (id, pacienteId) => {
    const c = db.prepare(`SELECT ${COLUNAS_CONSULTA} FROM consultas c WHERE c.id = ? AND c.paciente_id = ?`).get(id, pacienteId);
    if (!c) throw naoEncontrado();
    return c;
  };
  const responderConsulta = (req, res, id, status = 200) => {
    const config = lerConfiguracao(db);
    res.status(status).json(consultaParaJson(consultaDaPessoa(id, req.usuario.id),
      { config, agora: agora(), termoAceito: termoAceito(db, req.usuario.id, config) }));
  };
  const aceitarTermo = (pacienteId, config, quando) => registrarConsentimento(db, {
    paciente_id: pacienteId, tipo: 'teleconsulta', versao: config.versao_termo_teleconsulta,
    texto: config.termo_teleconsulta, agora: quando,
  });

  rotas.get('/resumo', (req, res) => {
    const { id } = req.usuario;
    const quando = agora();
    const config = lerConfiguracao(db);
    const aceito = termoAceito(db, id, config);
    const consultas = db.prepare(`SELECT ${COLUNAS_CONSULTA} FROM consultas c WHERE c.paciente_id = ? ORDER BY c.inicio DESC`)
      .all(id);
    const futura = (c) => c.situacao === 'agendada' && c.fim > quando.toISOString();
    const json = (c) => consultaParaJson(c, { config, agora: quando, termoAceito: aceito });
    const futuras = consultas.filter(futura).reverse().map(json);
    trilha(req, 'ler', 'paciente', id);
    res.json({
      proxima_consulta: futuras[0] ?? null,
      outras_proximas: futuras.slice(1),
      consultas_anteriores: consultas.filter((c) => !futura(c)).map(json),
      plano_atual: listarPlanos(db, id).find((p) => p.atual) ?? null,
      pre_consulta: { situacao: lerPreConsulta(db, id).situacao },
      termo_teleconsulta: { aceito, versao: config.versao_termo_teleconsulta, texto: config.termo_teleconsulta },
      pode_retorno: pacientePodeRetorno(db, id, quando),
    });
  });

  rotas.post('/termo-teleconsulta', (req, res) => {
    validar(req.body, { aceite: aceite('Marque o aceite para continuar.') });
    const config = lerConfiguracao(db);
    if (!config.termo_teleconsulta || !config.versao_termo_teleconsulta) {
      throw conflito('termo_indisponivel', 'O termo de teleconsulta ainda não está disponível.');
    }
    transacao(db, () => {
      if (!termoAceito(db, req.usuario.id, config)) aceitarTermo(req.usuario.id, config, agora());
    });
    res.json({ aceito: true, versao: config.versao_termo_teleconsulta });
  });

  rotas.post('/consultas', (req, res) => {
    const dados = validar(req.body, {
      tipo: TIPO.obrigatorio, modalidade: MODALIDADE.obrigatorio, inicio: instante.obrigatorio,
      aceite_termo_teleconsulta: booleano,
    });
    const paciente_id = req.usuario.id;
    const id = transacao(db, () => {
      const quando = agora();
      const config = lerConfiguracao(db);
      if (db.prepare("SELECT 1 FROM consultas WHERE paciente_id = ? AND situacao = 'agendada' AND fim > ?")
        .get(paciente_id, quando.toISOString())) {
        throw conflito('ja_tem_consulta', 'Você já tem uma consulta marcada. Remarque ou cancele antes de agendar outra.');
      }
      if (dados.tipo === 'retorno' && !pacientePodeRetorno(db, paciente_id, quando)) {
        throw invalido({ tipo: 'O retorno vale até 6 meses após uma consulta realizada. Escolha "Primeira consulta".' });
      }
      if (dados.modalidade === 'online') {
        if (!config.teleconsulta_ativa) throw invalido({ modalidade: 'A teleconsulta não está disponível no momento.' });
        if (!termoAceito(db, paciente_id, config)) {
          if (!dados.aceite_termo_teleconsulta) {
            throw new ErroApi(400, 'termo_necessario', 'Leia e aceite o termo de teleconsulta para confirmar.');
          }
          aceitarTermo(paciente_id, config, quando);
        }
      }
      const vaga = conferirHorarioDoSite(db, config, { ...dados, agora: quando });
      return inserirConsulta(db, { ...dados, ...vaga, paciente_id, agora: quando, usuario: req.usuario });
    });
    responderConsulta(req, res, id, 201);
  });

  const exigirAlteravel = (consulta, config, quando) => {
    if (consulta.situacao !== 'agendada') throw conflito('consulta_encerrada', 'Esta consulta não pode mais ser alterada.');
    if (!dentroDoPrazo(consulta.inicio, quando, config.cancelamento_horas)) {
      throw conflito('fora_do_prazo', `O prazo pelo site é de ${config.cancelamento_horas} horas antes. Fale com o consultório.`);
    }
  };

  rotas.post('/consultas/:id/remarcar', (req, res) => {
    const id = idDaRota(req);
    transacao(db, () => {
      const quando = agora();
      const config = lerConfiguracao(db);
      const consulta = consultaDaPessoa(id, req.usuario.id);
      const { inicio } = validar(req.body, { inicio: instante.obrigatorio });
      exigirAlteravel(consulta, config, quando);
      const vaga = conferirHorarioDoSite(db, config,
        { tipo: consulta.tipo, modalidade: consulta.modalidade, inicio, agora: quando, exceto: id });
      db.prepare(`UPDATE consultas SET inicio = ?, fim = ?, intervalo_min = ?, atualizado_em = ?, atualizado_por = ?
        WHERE id = ? AND paciente_id = ?`)
        .run(inicio, vaga.fim, vaga.intervalo, quando.toISOString(), req.usuario.id, id, req.usuario.id);
    });
    responderConsulta(req, res, id);
  });

  rotas.post('/consultas/:id/cancelar', (req, res) => {
    const id = idDaRota(req);
    validar(req.body, {});
    transacao(db, () => {
      const quando = agora();
      exigirAlteravel(consultaDaPessoa(id, req.usuario.id), lerConfiguracao(db), quando);
      db.prepare(`UPDATE consultas SET situacao = 'cancelada_paciente', atualizado_em = ?, atualizado_por = ?
        WHERE id = ? AND paciente_id = ?`).run(quando.toISOString(), req.usuario.id, id, req.usuario.id);
    });
    responderConsulta(req, res, id);
  });

  const responderPreConsulta = (req, res) => res.json(lerPreConsulta(db, req.usuario.id));

  rotas.get('/pre-consulta', (req, res) => {
    trilha(req, 'ler', 'pre_consulta', req.usuario.id);
    responderPreConsulta(req, res);
  });

  rotas.put('/pre-consulta', (req, res) => {
    const { respostas } = validar(req.body, { respostas: objeto(PRE_CONSULTA).obrigatorio });
    transacao(db, () => {
      gravarPreConsulta(db, req.usuario.id, respostas, agora());
      trilha(req, 'editar', 'pre_consulta', req.usuario.id);
    });
    responderPreConsulta(req, res);
  });

  rotas.post('/pre-consulta/enviar', (req, res) => {
    const { respostas } = validar(req.body, {
      respostas: objeto(PRE_CONSULTA).obrigatorio,
      consentimento_saude: aceite('Autorize o uso dos dados de saúde para enviar.'),
    });
    transacao(db, () => {
      const quando = agora();
      const config = lerConfiguracao(db);
      gravarPreConsulta(db, req.usuario.id, respostas, quando, { enviar: true });
      registrarConsentimento(db, {
        paciente_id: req.usuario.id, tipo: 'saude', versao: config.versao_privacidade, agora: quando,
        texto: `Autorizo ${config.nome_profissional || 'a nutricionista'} a usar os dados de saúde que informei para meu atendimento nutricional.`,
      });
      trilha(req, 'enviar', 'pre_consulta', req.usuario.id);
    });
    responderPreConsulta(req, res);
  });

  rotas.get('/planos', (req, res) => {
    trilha(req, 'ler', 'paciente', req.usuario.id);
    res.json({ itens: listarPlanos(db, req.usuario.id) });
  });

  rotas.get('/planos/:id', (req, res) => {
    const plano = lerPlano(db, idDaRota(req), req.usuario.id);
    trilha(req, 'ler', 'plano', plano.id);
    res.json(plano);
  });

  rotas.post('/planos/:id/recebido', (req, res) => {
    validar(req.body, {});
    const { id } = lerPlano(db, idDaRota(req), req.usuario.id);
    transacao(db, () => {
      const { changes } = db.prepare('UPDATE planos SET recebido_em = ? WHERE id = ? AND paciente_id = ? AND recebido_em IS NULL')
        .run(agora().toISOString(), id, req.usuario.id);
      if (changes) trilha(req, 'receber', 'plano', id);
    });
    res.json(lerPlano(db, id, req.usuario.id));
  });

  const conta = (id) => {
    const { situacao, ativado, ...cadastro } = lerCadastro(db, id);
    return cadastro;
  };

  rotas.get('/conta', (req, res) => {
    trilha(req, 'ler', 'conta', req.usuario.id);
    res.json(conta(req.usuario.id));
  });

  rotas.put('/conta', (req, res) => {
    const dados = validar(req.body, ESQUEMA_CONTA, { parcial: true });
    const { id } = req.usuario;
    transacao(db, () => {
      const quando = agora();
      const antes = conta(id);
      const colunas = Object.keys(dados);
      if (!colunas.length) return;
      // Nomes de coluna vêm de ESQUEMA_CONTA, nunca do corpo: campo desconhecido já foi recusado.
      db.prepare(`UPDATE pacientes SET ${colunas.map((c) => `${c} = ?`).join(', ')}, atualizado_em = ? WHERE id = ?`)
        .run(...colunas.map((c) => (typeof dados[c] === 'boolean' ? Number(dados[c]) : dados[c] ?? '')), quando.toISOString(), id);
      if ('aceita_comunicacoes' in dados && dados.aceita_comunicacoes !== antes.aceita_comunicacoes) {
        registrarConsentimento(db, {
          paciente_id: id, tipo: 'comunicacoes', acao: dados.aceita_comunicacoes ? 'aceito' : 'revogado',
          versao: lerConfiguracao(db).versao_privacidade, agora: quando,
        });
      }
      trilha(req, 'editar', 'conta', id);
    });
    res.json(conta(id));
  });

  rotas.get('/meus-dados', (req, res) => {
    const { id } = req.usuario;
    trilha(req, 'baixar', 'paciente', id);
    res.attachment('meus-dados.json').json({
      gerado_em: agora().toISOString(),
      observacao: 'As evoluções do prontuário não entram neste arquivo. Para receber uma cópia, faça um pedido de "cópia do prontuário" na área da conta.',
      cadastro: conta(id),
      pre_consulta: { atual: lerPreConsulta(db, id), enviadas: versoesPreConsulta(db, id) },
      consultas: db.prepare('SELECT id, tipo, modalidade, inicio, fim, situacao FROM consultas WHERE paciente_id = ? ORDER BY inicio').all(id),
      planos: listarPlanos(db, id).map((p) => lerPlano(db, p.id, id)),
      consentimentos: db.prepare('SELECT tipo, acao, versao, texto, registrado_em FROM consentimentos WHERE paciente_id = ? ORDER BY id').all(id),
      pedidos: listarPedidos(db, id),
    });
  });

  rotas.get('/pedidos', (req, res) => res.json({ itens: listarPedidos(db, req.usuario.id) }));

  rotas.post('/pedidos', (req, res) => {
    const { tipo, mensagem } = validar(req.body, {
      tipo: opcao('exclusao', 'copia_prontuario', 'correcao').obrigatorio, mensagem: texto(2000),
    });
    const { id } = req.usuario;
    const pedido = transacao(db, () => {
      if (db.prepare("SELECT 1 FROM pedidos_lgpd WHERE paciente_id = ? AND tipo = ? AND situacao = 'aberto'").get(id, tipo)) {
        throw conflito('pedido_em_aberto', 'Você já tem um pedido deste tipo em análise.');
      }
      const { lastInsertRowid } = db.prepare('INSERT INTO pedidos_lgpd (paciente_id, tipo, mensagem, criado_em) VALUES (?, ?, ?, ?)')
        .run(id, tipo, mensagem ?? '', agora().toISOString());
      trilha(req, 'criar', 'pedido', Number(lastInsertRowid));
      return listarPedidos(db, id)[0];
    });
    res.status(201).json(pedido);
  });

  return rotas;
}
