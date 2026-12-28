// Páginas: lê views/, resolve inclusões e troca {{chave}} pela configuração pública, sempre com escape.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import express from 'express';

const PUBLICAS = {
  '/': 'inicio', '/sobre': 'sobre', '/atendimento': 'atendimento', '/planos': 'planos', '/duvidas': 'duvidas',
  '/contato': 'contato', '/agendar': 'agendar', '/privacidade': 'privacidade', '/termos': 'termos',
  '/verificar': 'verificar', '/entrar': 'entrar', '/criar-conta': 'criar-conta', '/definir-senha': 'definir-senha',
};
const PACIENTE = {
  '/minha-area': 'paciente/inicio', '/minha-area/pre-consulta': 'paciente/pre-consulta',
  '/minha-area/planos': 'paciente/planos', '/minha-area/planos/:id': 'paciente/plano',
  '/minha-area/conta': 'paciente/conta',
};
const ADMIN = {
  '/painel': 'painel/agenda', '/painel/pacientes': 'painel/pacientes', '/painel/pacientes/:id': 'painel/paciente',
  '/painel/planos/:id': 'painel/plano', '/painel/disponibilidade': 'painel/disponibilidade',
  '/painel/pedidos': 'painel/pedidos', '/painel/configuracao': 'painel/configuracao',
};

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escaparHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ESCAPES[c]);

export const caminhoInterno = (v) =>
  typeof v === 'string' && v.length <= 300 && /^\/(?![/\\])[^\\\u0000-\u0020]*$/.test(v);

export function criarPaginas({ viewsDir, producao, lerConfiguracao, soConfiguracao }) {
  const raiz = path.resolve(viewsDir);
  const prontas = new Map();

  function montar(nome, pilha = []) {
    const arquivo = path.resolve(raiz, nome);
    if (!arquivo.startsWith(raiz + path.sep)) throw new Error(`Inclusão fora de views: ${nome}`);
    if (pilha.includes(arquivo)) throw new Error(`Inclusão circular: ${nome}`);
    return readFileSync(arquivo, 'utf8').replace(/<!--\s*incluir:\s*([\w/.-]+)\s*-->/g,
      (_, parcial) => montar(parcial, [...pilha, arquivo]));
  }

  function modelo(nome) {
    if (!producao) return montar(nome);
    if (!prontas.has(nome)) prontas.set(nome, montar(nome));
    return prontas.get(nome);
  }

  function enviar(res, nome, status = 200) {
    const config = lerConfiguracao();
    const valor = (chave) => {
      const v = Object.hasOwn(config, chave) ? config[chave] : null;
      return v === null || v === undefined || v === false ? '' : String(v);
    };
    const vazias = Object.keys(config).filter((chave) => valor(chave) === '').join(' ');
    const html = modelo(`${nome}.html`)
      .replace(/<html\b/i, () => `<html data-config-vazias="${escaparHtml(vazias)}"`)
      .replace(/\{\{\s*(\w+)\s*\}\}/g, (_, chave) => {
        const v = valor(chave);
        return escaparHtml(v === '' && !producao && typeof config[chave] !== 'boolean' ? `[${chave}]` : v);
      });
    res.status(status).type('html').send(html);
  }

  const rotas = express.Router();

  if (soConfiguracao) {
    rotas.use((req, res, next) => {
      if (req.path === '/entrar' || req.path === '/painel' || req.path.startsWith('/painel/')) return next();
      res.status(503).set('Retry-After', '3600').type('text').send('Site em preparação. Volte em breve.');
    });
  }

  for (const [rota, nome] of Object.entries(PUBLICAS)) {
    rotas.get(rota, (req, res) => {
      if (rota === '/entrar' && req.query.volta !== undefined && !caminhoInterno(req.query.volta)) {
        return res.redirect(302, '/entrar');
      }
      enviar(res, nome);
    });
  }

  const logada = (papel) => (req, res, next) => {
    if (!req.usuario) return res.redirect(302, `/entrar?volta=${encodeURIComponent(req.path)}`);
    if (req.usuario.papel !== papel) return res.redirect(302, papel === 'admin' ? '/minha-area' : '/painel');
    next();
  };
  for (const [paginas, papel] of [[PACIENTE, 'paciente'], [ADMIN, 'admin']]) {
    for (const [rota, nome] of Object.entries(paginas)) {
      rotas.get(rota, logada(papel), (req, res) => enviar(res, nome));
    }
  }

  return { rotas, naoEncontrada: (req, res) => enviar(res, '404', 404) };
}
