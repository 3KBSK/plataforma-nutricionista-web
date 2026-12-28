// npm run demo: recria SOMENTE data/demo.db, com pessoas fictícias.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gerarHash } from '../auth/senha.js';
import { criarAdmin, imprimirCredenciais } from './criar-admin.js';
import { abrirBanco, transacao } from './index.js';

export const SENHA_DEMO = 'demonstracao-2027';
const HORA = 3_600_000;
const DIA = 24 * HORA;

const CONFIG = {
  modo_demo: 'true', nome_profissional: 'Nutricionista Exemplo', crn_regiao: '0', crn_numero: '00000',
  email_contato: 'contato@exemplo.invalid', contato_privacidade: 'Nutricionista Exemplo, privacidade@exemplo.invalid',
  endereco: 'Rua Fictícia, 100, sala 1', bairro: 'Bairro Exemplo', cidade: 'Cidade Exemplo', uf: 'XX',
  horario_atendimento: 'Segunda a quinta, das 7h às 21h', prazo_plano_dias: '5',
  duracao_primeira: '120', duracao_retorno: '60', intervalo_min: '60',
  inicios_primeira: '07:00 10:00 13:00 16:00', inicios_retorno: '07:00 09:00 11:00 13:00 15:00 17:00',
  exibir_valores: 'true', preco_basico: '100,00', preco_intermediario: '200,00', preco_avancado: '300,00',
  biografia: 'Texto de demonstração. A biografia real é escrita pela profissional.',
  formacao: 'Curso de exemplo, Instituição Exemplo, 2000',
};

const PACIENTES = [
  { nome: 'Paciente Exemplo Um', email: 'paciente1@exemplo.invalid', telefone: '11900000001', nascimento: '1990-05-10' },
  { nome: 'Paciente Exemplo Dois', email: 'paciente2@exemplo.invalid', telefone: '11900000002', nascimento: '1978-11-23' },
  { nome: 'Paciente Exemplo Três', email: 'paciente3@exemplo.invalid', telefone: '11900000003', nascimento: '2001-02-01' },
];

const RESPOSTAS = {
  motivo: 'Exemplo: organizar as refeições da semana.', condicoes: ['nenhuma'], gestante_amamentando: 'nao_se_aplica',
  remedios: 'nenhum', alergias: 'nenhuma', intolerancias: 'nenhuma', transtorno_alimentar: 'nao', peso_kg: 70, altura_cm: 168,
  acorda: '06:30', dorme: '23:00', sono: 'regular', trabalho: 'Exemplo: escritório, período integral', padrao_alimentar: 'onivora',
  refeicoes_dia: 4, ontem: { cafe: 'Pão francês com queijo e café', almoco: 'Arroz, feijão, frango e salada', jantar: 'Sopa de legumes' },
  gosta: 'Feijão, manga, cuscuz', nao_gosta: 'Jiló', quem_cozinha: 'Eu', refeicoes_fora: 3,
};

// [refeição, horário, [[alimento, medida caseira, quantidade, unidade, substituições]]]
const REFEICOES = [
  ['Café da manhã', '07:00', [
    ['Cuscuz de milho', '1 fatia média', 100, 'g', 'Tapioca pequena ou 1 pão francês'],
    ['Ovo mexido', '1 unidade', 50, 'g', '1 fatia de queijo minas'],
    ['Mamão', '1 fatia', 150, 'g', '1 banana ou 1 laranja']]],
  ['Almoço', '12:30', [
    ['Arroz', '4 colheres de sopa', 100, 'g', 'Mandioca cozida ou macarrão'],
    ['Feijão-carioca', '1 concha média', 100, 'g', 'Lentilha ou grão-de-bico'],
    ['Frango grelhado', '1 filé médio', 100, 'g', 'Peixe assado ou 2 ovos'],
    ['Couve refogada e tomate', 'À vontade', null, null, 'Qualquer verdura da feira']]],
  ['Lanche da tarde', '16:00', [
    ['Iogurte natural', '1 copo', 170, 'ml', 'Leite batido com fruta'],
    ['Aveia', '2 colheres de sopa', 30, 'g', 'Granola sem açúcar']]],
  ['Jantar', '19:30', [
    ['Sopa de abóbora com carne moída', '1 prato fundo', 350, 'g', 'Repetir o almoço em porção menor']]],
];

/** `dados` troca valores de CONFIG: serve para ver o site com o nome e os contatos reais sem publicar nada disso. */
export async function popularDemo(db, agora = new Date(), dados = {}) {
  const config = { ...CONFIG, ...dados };
  const admin = await criarAdmin(db, { nome: config.nome_profissional, email: 'nutri@exemplo.invalid', senha: SENHA_DEMO });
  const senhaHash = await gerarHash(SENHA_DEMO);
  const iso = (instante) => new Date(instante).toISOString();
  // Dia de atendimento (segunda a quinta) a N dias de hoje, na hora local informada (São Paulo é UTC-3 desde 2019).
  const horario = (dias, hora) => {
    const base = new Date(+agora - 3 * HORA + dias * DIA);
    while ([0, 5, 6].includes(base.getUTCDay())) base.setUTCDate(base.getUTCDate() + Math.sign(dias));
    return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), hora + 3));
  };

  transacao(db, () => {
    const adminId = db.prepare("SELECT id FROM usuarios WHERE papel = 'admin'").get().id;
    const configurar = db.prepare('INSERT INTO configuracao (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor');
    for (const [chave, valor] of Object.entries(config)) configurar.run(chave, valor);
    const janela = db.prepare("INSERT INTO disponibilidade (dia_semana, inicio, fim, modalidade) VALUES (?, ?, ?, 'presencial')");
    for (const dia of [1, 2, 3, 4]) janela.run(dia, '07:00', '21:00');

    const [um, dois, tres] = PACIENTES.map((p) => {
      const { id } = db.prepare("INSERT INTO usuarios (papel, nome, email, senha_hash) VALUES ('paciente', ?, ?, ?) RETURNING id").get(p.nome, p.email, senhaHash);
      db.prepare('INSERT INTO pacientes (id, telefone, nascimento) VALUES (?, ?, ?)').run(id, p.telefone, p.nascimento);
      db.prepare("INSERT INTO consentimentos (paciente_id, tipo, versao) VALUES (?, 'privacidade', '1')").run(id);
      return id;
    });

    const consulta = (paciente, tipo, dias, hora, situacao) => {
      const inicio = horario(dias, hora);
      return db.prepare(`INSERT INTO consultas (paciente_id, tipo, modalidade, inicio, fim, intervalo_min, situacao, atualizado_por)
        VALUES (?, ?, 'presencial', ?, ?, 60, ?, ?) RETURNING id, inicio, fim`)
        .get(paciente, tipo, iso(inicio), iso(+inicio + (tipo === 'primeira' ? 2 : 1) * HORA), situacao, adminId);
    };
    const realizada = consulta(um, 'primeira', -30, 10, 'realizada');
    consulta(um, 'retorno', 7, 9, 'agendada');
    consulta(dois, 'primeira', 3, 13, 'agendada');
    consulta(tres, 'primeira', -10, 16, 'faltou');

    const enviada = iso(new Date(realizada.inicio) - 2 * DIA);
    db.prepare("INSERT INTO consentimentos (paciente_id, tipo, versao, registrado_em) VALUES (?, 'saude', '1', ?)").run(um, enviada);
    db.prepare("INSERT INTO pre_consultas (paciente_id, situacao, respostas, enviada_em, atualizado_em) VALUES (?, 'enviada', ?, ?, ?)")
      .run(um, JSON.stringify(RESPOSTAS), enviada, enviada);
    db.prepare("INSERT INTO pre_consultas (paciente_id, respostas) VALUES (?, ?)").run(dois, JSON.stringify({ motivo: 'Exemplo de rascunho.' }));

    const crn = `CRN-${config.crn_regiao} ${config.crn_numero}`;
    const evolucao = db.prepare(`INSERT INTO evolucoes (paciente_id, consulta_id, situacao, data_hora, tipo, modalidade, relato, peso_kg, altura_cm,
        origem_medidas, diagnostico, conduta, metas, autor_id, autor_nome, autor_crn, finalizada_em)
      VALUES (?, ?, 'finalizada', ?, 'primeira', 'presencial', 'Relato fictício de demonstração.', 70, 168, 'aferida',
        'Diagnóstico fictício de demonstração.', 'Conduta fictícia de demonstração.', ?, ?, ?, ?, ?) RETURNING id`)
      .get(um, realizada.id, realizada.inicio, JSON.stringify([{ texto: 'Levar fruta para o lanche em três dias da semana', situacao: 'aberta' }]),
        adminId, config.nome_profissional, crn, realizada.fim).id;

    const criarPlano = (titulo, refeicoes) => {
      const plano = db.prepare(`INSERT INTO planos (paciente_id, evolucao_id, titulo, objetivo, orientacoes, meta_agua_ml, energia_kcal, ocultar_valores)
        VALUES (?, ?, ?, 'Distribuir melhor as refeições do dia.', 'Troque os itens pelas substituições quando precisar.', 2000, 1900, 1) RETURNING id`)
        .get(um, evolucao, titulo).id;
      refeicoes.forEach(([nome, hora, itens], ordem) => {
        const refeicao = db.prepare('INSERT INTO plano_refeicoes (plano_id, ordem, nome, horario) VALUES (?, ?, ?, ?) RETURNING id').get(plano, ordem, nome, hora).id;
        itens.forEach((item, i) => db.prepare(`INSERT INTO plano_itens (refeicao_id, ordem, alimento, medida_caseira, quantidade, unidade, substituicoes)
          VALUES (?, ?, ?, ?, ?, ?, ?)`).run(refeicao, i, ...item));
      });
      return plano;
    };
    const publicar = (plano, versao, quando) => {
      db.prepare("UPDATE planos SET situacao = 'substituido' WHERE paciente_id = ? AND situacao = 'publicado'").run(um);
      db.prepare("UPDATE planos SET situacao = 'publicado', versao = ?, codigo = ?, publicado_em = ?, vigencia_inicio = ?, autor_nome = ?, autor_crn = ? WHERE id = ?")
        .run(versao, randomBytes(8).toString('hex').toUpperCase(), quando, quando.slice(0, 10), config.nome_profissional, crn, plano);
    };
    publicar(criarPlano('Plano inicial', REFEICOES.slice(0, 3)), 1, iso(new Date(realizada.fim).getTime() + DIA));
    publicar(criarPlano('Plano com jantar ajustado', REFEICOES), 2, iso(new Date(realizada.fim).getTime() + 8 * DIA));
    criarPlano('Rascunho para o retorno', REFEICOES);
    db.prepare("INSERT INTO pedidos_lgpd (paciente_id, tipo, mensagem) VALUES (?, 'correcao', 'Exemplo: corrigir o telefone.')").run(tres);
  });
  return admin;
}

if (import.meta.main) {
  try {
    if (process.env.NODE_ENV === 'production') throw new Error('os dados de demonstração não rodam com NODE_ENV=production.');
    const caminho = fileURLToPath(new URL('../../data/demo.db', import.meta.url));
    for (const sufixo of ['', '-wal', '-shm']) rmSync(caminho + sufixo, { force: true });
    // Fora do git: dados reais do consultório só para conferir o site neste computador.
    const local = fileURLToPath(new URL('../../data/consultorio.json', import.meta.url));
    const dados = existsSync(local) ? JSON.parse(readFileSync(local, 'utf8')) : {};
    const db = abrirBanco(caminho);
    try {
      const admin = await popularDemo(db, new Date(), dados);
      console.log(`Banco de demonstração recriado: ${caminho}\n\nNUTRICIONISTA`);
      imprimirCredenciais(admin);
      console.log(`PACIENTES (senha de todos: ${SENHA_DEMO})\n  ${PACIENTES.map((p) => p.email).join('\n  ')}`);
    } finally {
      db.close();
    }
  } catch (erro) {
    const dica = ['EBUSY', 'EPERM'].includes(erro.code) ? ' Pare o servidor que está usando data/demo.db e tente de novo.' : '';
    console.error(`Demonstração não criada: ${erro.message}${dica}`);
    process.exitCode = 1;
  }
}
