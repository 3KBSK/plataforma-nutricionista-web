import { createHmac, timingSafeEqual } from 'node:crypto';
import express from 'express';
import { transacao } from '../db/index.js';
import { ErroApi } from '../servicos/erros.js';
import { criarCaptcha } from './captcha.js';
import { criarLimitador } from './limitador.js';
import { conferirSenha, gerarHash, problemaNaSenha } from './senha.js';
import { criarSessoes, lerCookie, novoToken, resumo } from './sessao.js';
import { conferirTotp, decifrar, lerChave } from './totp.js';
import { validarCadastro, validarCampos } from './validacao.js';

const VALIDADE_LINK = { ativacao: 72 * 3_600_000, nova_senha: 3_600_000 };
const DIA = 24 * 60;

/**
 * opcoes: { agora = () => new Date(), producao, chaveSegredos, captcha, log }.
 * Montar com app.use(auth.carregarSessao) e app.use('/api/auth', auth.rotas).
 * A verificação de Origin e Content-Type fica no app, para toda a API.
 */
export function criarAuth(db, { agora = () => new Date(), producao = process.env.NODE_ENV === 'production', chaveSegredos, captcha, log } = {}) {
  const chave = lerChave({ producao, valor: chaveSegredos });
  const sessoes = criarSessoes(db, { agora, producao });
  const limitador = criarLimitador(db, agora);
  const conferirCaptcha = criarCaptcha({ ...captcha, log });
  const chaveDispositivo = createHmac('sha256', chave.bytes).update('dispositivo').digest();

  const porEmail = db.prepare('SELECT id, nome, email, papel, situacao, senha_hash FROM usuarios WHERE email = ?');
  const porId = db.prepare('SELECT id, nome, email, papel, situacao, senha_hash, totp_segredo, totp_ultimo_passo FROM usuarios WHERE id = ?');
  const usarPasso = db.prepare('UPDATE usuarios SET totp_ultimo_passo = ? WHERE id = ? AND totp_ultimo_passo < ?');
  const usarCodigo = db.prepare('DELETE FROM codigos_recuperacao WHERE codigo_hash = ? AND usuario_id = ?');
  const gravarSenha = db.prepare("UPDATE usuarios SET senha_hash = ? WHERE id = ? AND situacao = 'ativa'");
  const apagarTokens = db.prepare('DELETE FROM tokens_acesso WHERE usuario_id = ?');
  const buscarToken = db.prepare('SELECT usuario_id, tipo FROM tokens_acesso WHERE token_hash = ? AND expira_em > ?');
  const criarToken = db.prepare('INSERT INTO tokens_acesso (token_hash, usuario_id, tipo, criado_em, expira_em) VALUES (?, ?, ?, ?, ?)');
  const trilha = db.prepare("INSERT INTO trilha_acesso (usuario_id, acao, tipo, registro_id, paciente_id, registrado_em) VALUES (?, ?, 'conta', ?, ?, ?)");

  const inserirConsentimento = db.prepare('INSERT INTO consentimentos (paciente_id, tipo, versao, registrado_em) VALUES (?, ?, ?, ?)');
  function consentir(pacienteId, tipo) {
    const versao = db.prepare("SELECT valor FROM configuracao WHERE chave = 'versao_privacidade'").get()?.valor || '1';
    inserirConsentimento.run(pacienteId, tipo, versao, agora().toISOString());
  }

  const publico = ({ id, nome, email, papel }) => ({ id, nome, email, papel });
  const registrar = (usuario, acao) => trilha.run(usuario.id, acao, usuario.id, usuario.papel === 'paciente' ? usuario.id : null, agora().toISOString());

  // Aparelho que já entrou nesta conta usa contador próprio. Sem isso, qualquer pessoa manteria a conta
  // alheia bloqueada só errando a senha dela sem parar. Trocar a senha invalida a marca.
  const COOKIE_DISPOSITIVO = producao ? '__Host-dispositivo' : 'dispositivo';
  const marcaDe = (usuario) => createHmac('sha256', chaveDispositivo).update(`${usuario.id}:${usuario.senha_hash}`).digest('base64url');
  function dispositivoConhecido(req, usuario) {
    const recebida = Buffer.from(lerCookie(req, COOKIE_DISPOSITIVO) ?? '');
    const esperada = Buffer.from(marcaDe(usuario ?? { id: 0, senha_hash: '' }));
    return recebida.length === esperada.length && timingSafeEqual(recebida, esperada) && Boolean(usuario?.senha_hash);
  }
  const marcarDispositivo = (res, usuarioId) => res.cookie(COOKIE_DISPOSITIVO, marcaDe(porId.get(usuarioId)),
    { httpOnly: true, sameSite: 'lax', secure: producao, path: '/', maxAge: 180 * 24 * 3_600_000 });

  const regraIp = (req, area, limite, minutos) => ({ chave: `${area}:ip:${prefixoIp(req.ip)}`, limite, minutos, compartilhada: true });

  function bloqueado(res, regras) {
    const espera = limitador.consumir(regras);
    if (!espera) return false;
    res.set('Retry-After', String(espera));
    falhar(res, 429, 'muitas_tentativas', `Muitas tentativas. Aguarde ${Math.ceil(espera / 60)} min e tente de novo.`);
    return true;
  }

  function concluirEntrada(req, res, usuario) {
    sessoes.abrir(req, res, usuario);
    registrar(usuario, 'entrar');
    marcarDispositivo(res, usuario.id);
  }

  const carregarSessao = (req, res, next) => {
    req.usuario = sessoes.ler(req);
    next();
  };
  const exigir = (papel) => (req, res, next) => {
    if (!req.usuario) return falhar(res, 401, 'sem_sessao', 'Entre na sua conta para continuar.');
    if (req.usuario.papel !== papel) return falhar(res, 403, 'sem_permissao', 'Sua conta não tem acesso a esta área.');
    next();
  };

  const rotas = express.Router();
  rotas.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  rotas.use(express.json({ limit: '16kb' }), carregarSessao);

  rotas.get('/eu', (req, res) => res.json({ usuario: req.usuario }));

  rotas.post('/criar-conta', async (req, res) => {
    const { captcha: ficha, ...corpo } = req.body ?? {};
    const { dados, campos } = validarCadastro(corpo, agora());
    if (campos) return falhar(res, 400, 'dados_invalidos', 'Confira os campos indicados.', campos);
    await conferirCaptcha(ficha);
    if (bloqueado(res, [regraIp(req, 'criar', 10, 60)])) return;
    const senhaHash = await gerarHash(dados.senha); // antes de saber se o e-mail existe: tempo igual nos dois casos
    const instante = agora().toISOString();
    const criado = transacao(db, () => {
      if (porEmail.get(dados.email)) return null;
      const { id } = db.prepare("INSERT INTO usuarios (papel, nome, email, senha_hash, criado_em) VALUES ('paciente', ?, ?, ?, ?) RETURNING id")
        .get(dados.nome, dados.email, senhaHash, instante);
      db.prepare('INSERT INTO pacientes (id, nome_social, telefone, nascimento, aceita_comunicacoes, atualizado_em) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, dados.nome_social, dados.telefone, dados.nascimento, Number(dados.aceita_comunicacoes), instante);
      consentir(id, 'privacidade');
      if (dados.aceita_comunicacoes) consentir(id, 'comunicacoes');
      const usuario = { id, nome: dados.nome, email: dados.email, papel: 'paciente' };
      concluirEntrada(req, res, usuario);
      return usuario;
    });
    if (!criado) {
      return falhar(res, 409, 'conta_nao_criada', 'Não foi possível criar a conta com estes dados. Se você já tem conta, entre ou fale com o consultório.');
    }
    res.status(201).json({ usuario: criado });
  });

  rotas.post('/entrar', async (req, res) => {
    const { captcha: ficha, ...corpo } = req.body ?? {};
    const campos = validarCampos(corpo, { email: 'texto', senha: 'texto' });
    if (campos) return falhar(res, 400, 'dados_invalidos', 'Informe e-mail e senha.', campos);
    await conferirCaptcha(ficha); // antes do limite: robô não gasta as tentativas da conta alheia
    const email = corpo.email.trim().toLowerCase();
    const { senha } = corpo;
    const usuario = porEmail.get(email);
    const conta = resumo(email); // e-mail inexistente conta igual, então o limite também não revela nada
    const regras = dispositivoConhecido(req, usuario)
      ? [{ chave: `entrar:aparelho:${conta}`, limite: 10, minutos: 15 }]
      : [
        regraIp(req, 'entrar', 30, 15),
        { chave: `entrar:conta-ip:${conta}:${prefixoIp(req.ip)}`, limite: 5, minutos: 15 },
        { chave: `entrar:conta:${conta}`, limite: 30, minutos: 15 },
      ];
    if (bloqueado(res, regras)) return;

    const confere = await conferirSenha(senha, usuario?.senha_hash);
    const entrou = confere && transacao(db, () => {
      const atual = porId.get(usuario.id); // pode ter mudado durante o cálculo
      if (atual.situacao !== 'ativa' || atual.senha_hash !== usuario.senha_hash) return false;
      if (atual.papel === 'admin') sessoes.abrir(req, res, atual, 'totp_pendente');
      else concluirEntrada(req, res, atual);
      return true;
    });
    if (!entrou) return falhar(res, 401, 'credenciais_invalidas', 'E-mail ou senha incorretos.');
    limitador.acertou(regras);
    res.json(usuario.papel === 'admin' ? { precisa_totp: true } : { usuario: publico(usuario) });
  });

  rotas.post('/totp', (req, res) => {
    const campos = validarCampos(req.body, { codigo: 'texto' });
    if (campos) return falhar(res, 400, 'dados_invalidos', 'Informe o código.', campos);
    const parcial = sessoes.ler(req, 'totp_pendente');
    if (!parcial) return falhar(res, 401, 'sem_sessao', 'O tempo para informar o código acabou. Entre de novo.');
    const usuario = porId.get(parcial.id);
    // Quem chega aqui já sabe a senha: limite curto e também diário contra adivinhação paciente do código.
    const regras = dispositivoConhecido(req, usuario)
      ? [{ chave: `totp:aparelho:${usuario.id}`, limite: 10, minutos: 15 }]
      : [{ chave: `totp:${usuario.id}`, limite: 5, minutos: 15 }, { chave: `totp-dia:${usuario.id}`, limite: 20, minutos: DIA }];
    if (bloqueado(res, regras)) return;

    const codigo = req.body.codigo.replace(/[\s-]/g, '').toUpperCase();
    const valido = transacao(db, () => {
      if (/^\d{6}$/.test(codigo)) {
        const passo = conferirTotp(decifrar(usuario.totp_segredo, chave), codigo, agora(), usuario.totp_ultimo_passo);
        if (passo === null || usarPasso.run(passo, usuario.id, passo).changes === 0) return false;
      } else if (usarCodigo.run(resumo(codigo), usuario.id).changes === 0) return false;
      concluirEntrada(req, res, usuario);
      return true;
    });
    if (!valido) return falhar(res, 401, 'codigo_invalido', 'Código incorreto ou já usado. Aguarde o próximo e tente de novo.');
    limitador.acertou(regras);
    res.json({ usuario: publico(usuario) });
  });

  rotas.post('/sair', (req, res) => {
    sessoes.encerrar(req, res);
    res.json({ usuario: null });
  });

  rotas.post('/trocar-senha', async (req, res) => {
    if (!req.usuario) return falhar(res, 401, 'sem_sessao', 'Entre na sua conta para continuar.');
    const campos = validarCampos(req.body, { senha_atual: 'texto', senha_nova: 'senha' });
    if (campos) return falhar(res, 400, 'dados_invalidos', 'Confira os campos indicados.', campos);
    const regras = [{ chave: `trocar:${req.usuario.id}`, limite: 5, minutos: 15 }];
    if (bloqueado(res, regras)) return;
    const { senha_hash: hashAtual } = porId.get(req.usuario.id);
    if (!await conferirSenha(req.body.senha_atual, hashAtual)) {
      return falhar(res, 400, 'dados_invalidos', 'Confira os campos indicados.', { senha_atual: 'Senha atual incorreta.' });
    }
    const novoHash = await gerarHash(req.body.senha_nova);
    const trocou = transacao(db, () => {
      if (porId.get(req.usuario.id).senha_hash !== hashAtual || gravarSenha.run(novoHash, req.usuario.id).changes === 0) return false;
      sessoes.encerrarTodas(req.usuario.id);
      apagarTokens.run(req.usuario.id);
      sessoes.abrir(req, res, req.usuario);
      registrar(req.usuario, 'trocar_senha');
      marcarDispositivo(res, req.usuario.id);
      return true;
    });
    if (!trocou) return falhar(res, 409, 'senha_ja_alterada', 'A senha mudou enquanto o pedido era feito. Entre de novo.');
    limitador.acertou(regras);
    res.json({ usuario: req.usuario });
  });

  rotas.post('/definir-senha', async (req, res) => {
    const campos = validarCampos(req.body, { token: 'texto', senha: 'senha', aceite_privacidade: 'booleano' });
    if (campos) return falhar(res, 400, 'dados_invalidos', 'Confira os campos indicados.', campos);
    const regras = [regraIp(req, 'definir', 20, 15)];
    if (bloqueado(res, regras)) return;
    const linkInvalido = () => falhar(res, 400, 'link_invalido', 'Este link não vale mais. Peça um novo ao consultório.');
    const hash = resumo(req.body.token);
    const valido = buscarToken.get(hash, agora().toISOString());
    if (!valido) return linkInvalido();
    if (valido.tipo === 'ativacao' && req.body.aceite_privacidade !== true) {
      limitador.acertou(regras); // o link é bom: não conta como tentativa
      const mensagem = 'É preciso aceitar a política de privacidade.';
      return falhar(res, 400, 'aceite_necessario', mensagem, { aceite_privacidade: mensagem });
    }
    const novoHash = await gerarHash(req.body.senha);
    const definiu = transacao(db, () => {
      const token = buscarToken.get(hash, agora().toISOString()); // de novo: só um de dois usos simultâneos passa
      if (!token || gravarSenha.run(novoHash, token.usuario_id).changes === 0) return false;
      if (token.tipo === 'ativacao') consentir(token.usuario_id, 'privacidade');
      apagarTokens.run(token.usuario_id);
      sessoes.encerrarTodas(token.usuario_id);
      registrar(porId.get(token.usuario_id), 'trocar_senha');
      marcarDispositivo(res, token.usuario_id);
      return true;
    });
    if (!definiu) return linkInvalido();
    limitador.acertou(regras);
    res.json({ definida: true }); // não abre sessão: a pessoa entra com a senha nova
  });

  // JSON malformado ou grande demais: sem isto o Express responderia HTML.
  rotas.use((erro, req, res, next) => {
    if (erro instanceof ErroApi || !(erro.status >= 400 && erro.status < 500)) return next(erro);
    falhar(res, erro.status, 'dados_invalidos', 'Não foi possível ler os dados enviados.');
  });

  /** Link de uso único para paciente. O novo invalida os anteriores. Pode ser chamado dentro de transacao(). */
  function criarLinkAcesso(usuarioId, tipo) {
    if (!Object.hasOwn(VALIDADE_LINK, tipo)) throw new TypeError(`Tipo de link desconhecido: ${tipo}`);
    return transacao(db, () => {
      const usuario = porId.get(usuarioId);
      if (usuario?.papel !== 'paciente' || usuario.situacao !== 'ativa') {
        throw Object.assign(new Error('Só pacientes com conta ativa recebem link de acesso.'), { codigo: 'conta_sem_acesso' });
      }
      const token = novoToken();
      const instante = agora();
      const expira_em = new Date(+instante + VALIDADE_LINK[tipo]).toISOString();
      apagarTokens.run(usuarioId);
      criarToken.run(resumo(token), usuarioId, tipo, instante.toISOString(), expira_em);
      return { caminho: `/definir-senha#${token}`, expira_em };
    });
  }

  return { rotas, carregarSessao, exigirPaciente: exigir('paciente'), exigirAdmin: exigir('admin'), criarLinkAcesso };
}

function falhar(res, status, codigo, mensagem, campos) {
  res.status(status).json({ erro: { codigo, mensagem, ...(campos && { campos }) } });
}

/** IPv6 é agrupado em /64: um único acesso doméstico controla o bloco inteiro. */
export function prefixoIp(ip = '') {
  const v4 = ip.match(/^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i);
  if (v4 || !ip.includes(':')) return v4?.[1] ?? ip;
  const [inicio, fim] = ip.split('%')[0].toLowerCase().split('::');
  const antes = inicio ? inicio.split(':') : [];
  const depois = fim ? fim.split(':') : [];
  const zeros = fim === undefined ? 0 : 8 - antes.length - depois.length;
  return [...antes, ...Array(zeros).fill('0'), ...depois].slice(0, 4).join(':');
}
