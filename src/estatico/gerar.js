// npm run demo:github: recria demo/, a versão estática das páginas públicas que o GitHub Pages mostra.
// O que aparece do consultório está em consultorio.json, nesta pasta: é tudo público. Nunca lê data/.
// Sem preços até 23/01/2027, quando o conselho passa a permitir (VALORES_LIBERADOS_EM).
import { randomBytes } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarApp } from '../app.js';
import { abrirBanco } from '../db/index.js';
import { popularDemo } from '../db/seed-demo.js';
import { regrasDe } from '../servicos/agenda.js';
import { lerConfiguracao } from '../servicos/configuracao.js';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
// Só o 404 precisa do endereço completo: o GitHub o mostra em qualquer caminho.
const NO_GITHUB = '/plataforma-nutricionista-web/demo/';
const PAGINAS = ['sobre', 'atendimento', 'planos', 'duvidas', 'contato', 'agendar', 'privacidade', 'termos', 'verificar',
  'entrar', 'criar-conta', 'definir-senha'];
const SO_COM_SERVIDOR = /^(js\/(painel|paciente)|css\/(painel|paciente|plano)\.css)/;

/** "/sobre" vira "sobre": o site fica numa subpasta. O que exige conta leva para a tela de entrar. */
function destino(caminho, base) {
  if (caminho === '/') return base || './';
  return base + caminho.slice(1).replace(/^(minha-area|painel)(\/[\w/-]*)?$/, 'entrar');
}

function ajustarPagina(html, nome, base = '') {
  return html
    .replace(/\b(href|src)="(\/[^"]*)"/g, (_, atributo, caminho) => `${atributo}="${destino(caminho, base)}"`)
    .replace(/(<nav\b[\s\S]*?<\/nav>)/, (nav) => nav.replace(`href="${base}${nome}"`, `href="${base}${nome}" aria-current="page"`))
    .replace(/(<script type="module")/, `<script type="module" src="${base}js/estatico/api.js"></script>\n  $1`)
    .replace(/CRN-0(&nbsp;| )(?=a confirmar)/g, 'CRN$1')
    .replace(/Demonstração: [^<]*/, 'Site em preparação: os horários são exemplos. Criar conta e reservar ainda não funcionam aqui.');
}

const ajustarCss = (css) => css.replaceAll('url("/', 'url("../');
const ajustarJs = (js) => js
  .replace(/(href: |location\.(?:assign|replace)\()(['`])(\/[^'`?$]*)/g, (_, antes, aspas, caminho) => antes + aspas + destino(caminho, ''))
  .replaceAll('href="/', 'href="')
  .replaceAll('`/assets/', '`assets/');

export async function gerar(saida) {
  const db = abrirBanco(':memory:');
  let servidor;
  try {
    await popularDemo(db, new Date(), JSON.parse(readFileSync(new URL('./consultorio.json', import.meta.url), 'utf8')));
    // Em produção, dado que falta some da página em vez de aparecer como [marcador].
    servidor = criarApp({ db, producao: true, origem: 'https://exemplo.invalid', chaveSegredos: randomBytes(32).toString('hex'), log() {} }).listen(0, '127.0.0.1');
    await new Promise((pronto, falha) => { servidor.once('listening', pronto); servidor.once('error', falha); });
    const ler = async (rota, status = 200) => {
      const r = await fetch(`http://127.0.0.1:${servidor.address().port}${rota}`);
      if (r.status !== status) throw new Error(`${rota} respondeu ${r.status}`);
      return r.text();
    };

    const demo = path.join(saida, 'demo');
    const gravar = (nome, texto) => {
      const arquivo = path.join(saida, nome);
      mkdirSync(path.dirname(arquivo), { recursive: true });
      writeFileSync(arquivo, texto);
    };
    rmSync(demo, { recursive: true, force: true });
    const publico = path.join(RAIZ, 'public');
    cpSync(publico, demo, {
      recursive: true, filter: (de) => !SO_COM_SERVIDOR.test(path.relative(publico, de).replaceAll('\\', '/')),
    });
    for (const nome of readdirSync(demo, { recursive: true })) {
      const ajustar = { '.css': ajustarCss, '.js': ajustarJs }[path.extname(nome)];
      if (ajustar) gravar(path.join('demo', nome), ajustar(readFileSync(path.join(demo, nome), 'utf8')));
    }

    gravar('demo/index.html', ajustarPagina(await ler('/'), 'index'));
    for (const nome of PAGINAS) gravar(`demo/${nome}.html`, ajustarPagina(await ler(`/${nome}`), nome));
    gravar('404.html', ajustarPagina(await ler('/nao-existe', 404), '404', NO_GITHUB));

    const config = lerConfiguracao(db);
    const regras = { primeira: regrasDe(config, 'primeira'), retorno: regrasDe(config, 'retorno') };
    const janelas = db.prepare('SELECT dia_semana, inicio, fim, modalidade FROM disponibilidade').all();
    gravar('demo/js/estatico/dados.js', `export const REGRAS = ${JSON.stringify(regras)};\nexport const JANELAS = ${JSON.stringify(janelas)};\n`);
    gravar('demo/js/estatico/api.js', readFileSync(new URL('./api.js', import.meta.url), 'utf8'));
    gravar('demo/js/estatico/horarios.js', readFileSync(new URL('../servicos/horarios.js', import.meta.url), 'utf8'));

    gravar('index.html', `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta http-equiv="refresh" content="0; url=demo/">
  <title>Plataforma de nutricionista</title>
</head>
<body><p><a href="demo/">Abrir o site de demonstração</a></p></body>
</html>
`);
    gravar('.nojekyll', ''); // sem isto o GitHub monta uma página a partir do README
  } finally {
    servidor?.close();
    servidor?.closeAllConnections();
    db.close();
  }
}

if (import.meta.main) {
  await gerar(RAIZ);
  console.log('Versão estática recriada em demo/.');
}
