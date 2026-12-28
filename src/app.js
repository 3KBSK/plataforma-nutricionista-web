import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { criarAuth } from './auth/index.js';
import { criarPaginas } from './paginas.js';
import { rotasAdmin } from './rotas/admin.js';
import { rotasPaciente } from './rotas/paciente.js';
import { rotasPublicas } from './rotas/publico.js';
import { configuracaoDasPaginas, lerConfiguracao } from './servicos/configuracao.js';
import { ErroApi, corpoDoErro, naoEncontrado } from './servicos/erros.js';

const pasta = (nome) => fileURLToPath(new URL(`../${nome}`, import.meta.url));

const CSP = ["default-src 'self'", "img-src 'self' data:", "object-src 'none'", "base-uri 'none'",
  "form-action 'self'", "frame-ancestors 'none'"].join('; ');

// Recusas dos triggers do schema (última barreira, por exemplo em corrida) viram o mesmo 409 das rotas.
const RECUSAS_DO_BANCO = {
  horario_ocupado: 'Esse horário acabou de ser ocupado. Escolha outro.',
  pre_consulta_enviada: 'A pré-consulta já foi enviada. Peça ao consultório para reabrir.',
  plano_imutavel: 'Plano publicado não é editado. Duplique para criar uma nova versão.',
  plano_sem_itens: 'Inclua ao menos um alimento antes de publicar.',
  evolucao_imutavel: 'Evolução finalizada não é editada. Registre um adendo.',
  adendo_exige_finalizada: 'Finalize a evolução antes de registrar um adendo.',
};

const logPadrao = (nivel, dados) => console[nivel === 'erro' ? 'error' : 'log'](
  JSON.stringify({ em: new Date().toISOString(), nivel, ...dados }));

/**
 * Além do contrato (db, agora, producao): `origem` fixa o endereço do site (https://exemplo.com.br);
 * `soConfiguracao` abre só o painel, para o primeiro preenchimento; `viewsDir`, `chaveSegredos` e `log` servem a testes.
 */
export function criarApp({
  db, agora = () => new Date(), producao = false, origem, confiarProxy, soConfiguracao = false,
  viewsDir = pasta('views'), chaveSegredos, log = logPadrao,
}) {
  const app = express();
  app.disable('x-powered-by');
  if (confiarProxy !== undefined) app.set('trust proxy', confiarProxy);

  const auth = criarAuth(db, { agora, producao, chaveSegredos });
  const origemDe = (req) => origem ?? `${req.protocol}://${req.get('host')}`;

  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': CSP,
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'same-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
    if (producao) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  });
  app.use(express.static(pasta('public'), { index: false, redirect: false }));

  // Sem query, corpo, IP ou usuário: a busca de pacientes e o código do plano passam pela query.
  app.use((req, res, next) => {
    req.idPedido = randomUUID();
    const inicio = performance.now();
    const caminho = req.path;
    res.on('finish', () => log('info', {
      id: req.idPedido, metodo: req.method, caminho, status: res.statusCode, ms: Math.round(performance.now() - inicio),
    }));
    next();
  });

  // ---------------------------------------------------------------- API
  const api = express.Router();
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.get('origin') !== origemDe(req)) {
      throw new ErroApi(403, 'origem_invalida', 'Pedido recusado por vir de outro endereço. Recarregue a página.');
    }
    if (!/^application\/json\s*(;|$)/i.test(req.get('content-type') ?? '')) {
      throw new ErroApi(415, 'formato_invalido', 'Envie os dados em JSON.');
    }
    next();
  });
  if (soConfiguracao) {
    api.use((req, res, next) => {
      // Lista do que abre, não do que fecha: o Express ignora maiúsculas na rota, e a regex não.
      if (/^\/(config$|admin\/|auth\/(eu|entrar|totp|sair|trocar-senha)$)/.test(req.path)) return next();
      throw new ErroApi(503, 'em_preparacao', 'Site em preparação. Volte em breve.');
    });
  }
  api.use('/auth', auth.rotas); // antes do leitor de JSON geral: o de auth tem limite menor
  api.use(auth.carregarSessao);
  api.use('/paciente', auth.exigirPaciente);
  api.use('/admin', auth.exigirAdmin);
  api.use(express.json({ limit: '256kb' }));
  const contexto = { db, agora, auth, origemDe };
  api.use(rotasPublicas(contexto));
  api.use('/paciente', rotasPaciente(contexto));
  api.use('/admin', rotasAdmin(contexto));
  api.use(() => { throw naoEncontrado(); });
  app.use('/api', api);

  // ---------------------------------------------------------------- páginas
  const paginas = criarPaginas({
    viewsDir, producao, soConfiguracao, lerConfiguracao: () => configuracaoDasPaginas(lerConfiguracao(db), agora()),
  });
  app.use(auth.carregarSessao);
  app.use((req, res, next) => {
    res.set('Cache-Control', req.usuario ? 'no-store' : 'no-cache');
    next();
  });
  app.use(paginas.rotas);
  app.use(paginas.naoEncontrada);

  // ---------------------------------------------------------------- erros
  app.use((erro, req, res, next) => {
    if (res.headersSent) return next(erro);
    let previsto = erro;
    if (!(erro instanceof ErroApi)) {
      if (Object.hasOwn(RECUSAS_DO_BANCO, erro.message)) {
        previsto = new ErroApi(409, erro.message, RECUSAS_DO_BANCO[erro.message]);
      } else if (erro.status >= 400 && erro.status < 500) {
        previsto = erro.status === 413
          ? new ErroApi(413, 'corpo_grande', 'Os dados enviados são grandes demais.')
          : new ErroApi(erro.status, 'dados_invalidos', 'Não foi possível ler os dados enviados.');
      } else {
        log('erro', { id: req.idPedido, metodo: req.method, caminho: req.path, tipo: erro.name, codigo: erro.code, pilha: erro.stack });
        previsto = new ErroApi(500, 'erro_interno', 'Algo deu errado do nosso lado. Tente de novo em instantes.');
      }
    }
    res.status(previsto.status);
    if (req.originalUrl.startsWith('/api/')) return res.json(corpoDoErro(previsto));
    res.type('text').send(previsto.message);
  });

  return app;
}
