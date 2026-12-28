// Sobe o site. Em produção (NODE_ENV=production) recusa abrir com configuração incompleta e diz o que falta.
import { existsSync } from 'node:fs';
import { criarApp } from './app.js';
import { abrirBanco } from './db/index.js';
import { OBRIGATORIAS, faltando, lerConfiguracao } from './servicos/configuracao.js';

export function lerAmbiente(env) {
  const producao = env.NODE_ENV === 'production';
  const problemas = [];
  const origem = env.URL_SITE?.trim().replace(/\/$/, '') || undefined;
  if (origem && (!URL.canParse(origem) || new URL(origem).origin !== origem)) {
    problemas.push('URL_SITE: use só o endereço, sem caminho. Exemplo: https://exemplo.com.br');
  } else if (producao && !origem?.startsWith('https://')) {
    problemas.push('URL_SITE: informe o endereço público com https://. Exemplo: https://exemplo.com.br');
  }
  if (producao && !env.CHAVE_SEGREDOS) {
    problemas.push('CHAVE_SEGREDOS: gere com node -e "console.log(crypto.randomBytes(32).toString(\'hex\'))" e guarde fora do servidor');
  }
  if (!producao && origem?.startsWith('https://')) {
    problemas.push('NODE_ENV: com URL_SITE em https, use NODE_ENV=production. Sem isso o site roda sem cookie seguro e com chave de teste');
  }
  const [chaveSite, segredo] = [env.TURNSTILE_CHAVE_SITE?.trim(), env.TURNSTILE_SEGREDO?.trim()];
  if (Boolean(chaveSite) !== Boolean(segredo)) {
    problemas.push('TURNSTILE_CHAVE_SITE e TURNSTILE_SEGREDO: preencha as duas ou nenhuma');
  }
  const porta = Number(env.PORT || 3000);
  if (!Number.isInteger(porta) || porta < 0 || porta > 65535) problemas.push('PORT: use um número de porta válido');

  let confiarProxy;
  if (env.CONFIAR_PROXY) {
    // "true" aceitaria qualquer X-Forwarded-For e deixaria burlar o limite de tentativas.
    if (/^[1-9]$/.test(env.CONFIAR_PROXY)) confiarProxy = Number(env.CONFIAR_PROXY);
    else if (/^(loopback|[\d.:a-f/]+)(\s*,\s*(loopback|[\d.:a-f/]+))*$/i.test(env.CONFIAR_PROXY)) confiarProxy = env.CONFIAR_PROXY;
    else problemas.push('CONFIAR_PROXY: use a quantidade de proxies (1) ou os endereços IP deles');
  }
  return {
    producao, origem, porta, confiarProxy, problemas, captcha: chaveSite && segredo ? { chaveSite, segredo } : undefined,
    soConfiguracao: env.MODO_CONFIGURACAO === 'true', host: env.HOST || (producao ? undefined : '127.0.0.1'),
  };
}

/** O que impede a publicação e só se resolve dentro do banco. */
export function pendenciasDoBanco(db, { soConfiguracao }) {
  const config = lerConfiguracao(db);
  const pendencias = [];
  if (config.modo_demo) pendencias.push('este é o banco de demonstração: aponte DB_PATH para o banco real');
  if (!db.prepare("SELECT 1 FROM usuarios WHERE papel = 'admin' AND situacao = 'ativa'").get()) {
    pendencias.push('conta da nutricionista: rode npm run criar-admin');
  }
  if (!soConfiguracao) {
    const vazias = faltando(config);
    pendencias.push(...vazias.map((chave) => `${chave}: ${OBRIGATORIAS[chave]}`));
    if (vazias.length) {
      pendencias.push('para preencher os dados do consultório, inicie com MODO_CONFIGURACAO=true, entre em /painel/configuracao, '
        + 'salve, retire essa variável e inicie de novo (o site público fica fechado nesse modo)');
    }
  }
  return pendencias;
}

function recusar(itens) {
  console.error(`O site não foi iniciado. Falta resolver:\n${itens.map((i) => `  - ${i}`).join('\n')}`);
  process.exitCode = 1;
}

function iniciar() {
  const ambiente = lerAmbiente(process.env);
  if (ambiente.problemas.length) return recusar(ambiente.problemas);

  let caminho;
  if (process.argv.includes('--demo')) {
    if (ambiente.producao) return recusar(['a demonstração não roda com NODE_ENV=production']);
    if (!existsSync('data/demo.db')) return recusar(['crie os dados de demonstração antes: npm run demo']);
    caminho = 'data/demo.db';
  }

  const db = abrirBanco(caminho);
  const parar = () => { if (db.isOpen) db.close(); };
  try {
    const pendencias = pendenciasDoBanco(db, ambiente);
    if (ambiente.producao && pendencias.length) {
      parar();
      return recusar(pendencias);
    }
    const app = criarApp({ db, ...ambiente });
    const servidor = app.listen(ambiente.porta, ambiente.host, (erro) => {
      if (erro) {
        parar();
        return recusar([erro.code === 'EADDRINUSE' ? `a porta ${ambiente.porta} já está em uso: troque PORT` : erro.message]);
      }
      console.log(`Site no ar em ${ambiente.origem ?? `http://localhost:${servidor.address().port}`}`);
      if (ambiente.producao && !ambiente.captcha) {
        console.warn('Aviso: sem verificação contra robô no login e no cadastro. Defina TURNSTILE_CHAVE_SITE e TURNSTILE_SEGREDO.');
      }
      if (ambiente.soConfiguracao) console.log('Modo de configuração: só o painel está aberto. Entre em /painel/configuracao.');
      else if (pendencias.length && !lerConfiguracao(db).modo_demo) {
        console.log(`Antes de publicar, falta:\n${pendencias.map((i) => `  - ${i}`).join('\n')}`);
      }
    });
    for (const sinal of ['SIGINT', 'SIGTERM']) {
      process.once(sinal, () => {
        servidor.close(() => { parar(); process.exit(0); });
        servidor.closeIdleConnections();
        setTimeout(() => process.exit(0), 5000).unref();
      });
    }
  } catch (erro) {
    parar();
    recusar([erro.message]);
  }
}

if (import.meta.main) iniciar();
