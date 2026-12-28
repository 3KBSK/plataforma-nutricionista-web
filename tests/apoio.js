// Sobe o app em memória, com relógio controlado, e oferece clientes HTTP com cookie próprio.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { criarApp } from '../src/app.js';
import { codigoTotp } from '../src/auth/totp.js';
import { criarAdmin } from '../src/db/criar-admin.js';
import { abrirBanco } from '../src/db/index.js';

export const SENHA = 'senha-ficticia-longa';
export const CONFIG = {
  nome_profissional: 'Nutricionista <Exemplo> & "Cia"', crn_regiao: '3', crn_numero: '00000',
  email_contato: 'contato@exemplo.invalid', contato_privacidade: 'Exemplo, privacidade@exemplo.invalid',
  texto_privacidade: 'Texto de exemplo.', texto_termos: 'Texto de exemplo.',
};

const VIEWS = {
  'inicio.html': '<!doctype html><html lang="pt-BR"><body><!-- incluir: parciais/topo.html --><p title="{{nome_profissional}}">{{whatsapp}}|{{preco_basico}}|{{pix_basico}}|{{parcela_basico}}|{{modo_demo}}</p></body></html>',
  'parciais/topo.html': '<header>{{nome_profissional}} <!-- incluir: parciais/crn.html --></header>',
  'parciais/crn.html': 'CRN-{{crn_regiao}}',
  'entrar.html': '<html><body>entrar</body></html>',
  'sobre.html': '<html><body><!-- incluir: ../../segredo.html --></body></html>',
  '404.html': '<html><body>não encontrada</body></html>',
  'paciente/inicio.html': '<html><body>area</body></html>',
  'painel/agenda.html': '<html><body>agenda</body></html>',
  'painel/configuracao.html': '<html><body>configuração</body></html>',
};

export async function subir(t, opcoes = {}) {
  const viewsDir = mkdtempSync(path.join(tmpdir(), 'nutri-views-'));
  for (const [nome, html] of Object.entries(VIEWS)) {
    mkdirSync(path.dirname(path.join(viewsDir, nome)), { recursive: true });
    writeFileSync(path.join(viewsDir, nome), html);
  }
  const relogio = { agora: new Date('2027-01-04T12:00:00.000Z') }; // segunda, 9h em São Paulo
  const db = abrirBanco(':memory:');
  // Agenda curta e sem grade fixa, para os testes que não tratam dela.
  db.exec(`UPDATE configuracao SET valor = CASE chave WHEN 'duracao_primeira' THEN '60' WHEN 'duracao_retorno' THEN '45' WHEN 'intervalo_min' THEN '15' ELSE '' END
    WHERE chave IN ('duracao_primeira', 'duracao_retorno', 'intervalo_min', 'inicios_primeira', 'inicios_retorno')`);
  const logs = [];
  const app = criarApp({
    db, agora: () => new Date(relogio.agora), viewsDir, log: (nivel, dados) => logs.push({ nivel, ...dados }), ...opcoes,
  });
  const servidor = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)); });
  const base = `http://127.0.0.1:${servidor.address().port}`;
  t.after(async () => {
    servidor.closeAllConnections();
    await new Promise((ok) => servidor.close(ok));
    db.close();
    rmSync(viewsDir, { recursive: true, force: true });
  });

  function cliente() {
    const cookies = new Map();
    async function pedir(metodo, caminho, corpo, cabecalhos = {}) {
      const escrita = metodo !== 'GET';
      const resposta = await fetch(base + caminho, {
        method: metodo, redirect: 'manual',
        headers: {
          ...(cookies.size && { cookie: [...cookies].map((c) => c.join('=')).join('; ') }),
          ...(escrita && { origin: opcoes.origem ?? base, 'content-type': 'application/json' }), ...cabecalhos,
        },
        body: escrita && corpo !== undefined ? (typeof corpo === 'string' ? corpo : JSON.stringify(corpo)) : undefined,
      });
      for (const c of resposta.headers.getSetCookie()) {
        const [par] = c.split(';');
        cookies.set(par.slice(0, par.indexOf('=')), par.slice(par.indexOf('=') + 1));
      }
      const texto = await resposta.text();
      const json = resposta.headers.get('content-type')?.includes('json') ? JSON.parse(texto) : null;
      return { status: resposta.status, cabecalhos: resposta.headers, texto, json, codigo: json?.erro?.codigo };
    }
    return {
      get: (c, h) => pedir('GET', c, undefined, h), post: (c, d = {}, h) => pedir('POST', c, d, h),
      put: (c, d, h) => pedir('PUT', c, d, h), patch: (c, d, h) => pedir('PATCH', c, d, h),
      delete: (c, h) => pedir('DELETE', c, undefined, h),
    };
  }

  const configurar = (dados) => {
    for (const [c, v] of Object.entries(dados)) {
      db.prepare('UPDATE configuracao SET valor = ? WHERE chave = ?').run(v === true ? 'true' : String(v || ''), c);
    }
  };

  let numero = 0;
  async function paciente() {
    const c = cliente();
    numero += 1;
    const r = await c.post('/api/auth/criar-conta', {
      nome: `Paciente Exemplo ${numero}`, email: `paciente${numero}@exemplo.invalid`, telefone: `1190000000${numero}`,
      nascimento: '1990-05-10', senha: SENHA, aceite_privacidade: true, aceita_comunicacoes: false,
    });
    if (r.status !== 201) throw new Error(`criar-conta: ${r.status} ${r.texto}`);
    return Object.assign(c, { id: r.json.usuario.id });
  }

  async function admin() {
    const { email, senha, segredo } = await criarAdmin(db, { nome: 'Nutricionista Exemplo', email: 'nutri@exemplo.invalid', senha: SENHA });
    const c = cliente();
    await c.post('/api/auth/entrar', { email, senha });
    const r = await c.post('/api/auth/totp', { codigo: codigoTotp(segredo, relogio.agora) });
    if (r.status !== 200) throw new Error(`totp: ${r.status} ${r.texto}`);
    return c;
  }

  const abrirGrade = () => db.exec(`INSERT INTO disponibilidade (dia_semana, inicio, fim, modalidade)
    VALUES (1, '09:00', '12:00', 'ambas'), (2, '09:00', '12:00', 'ambas'), (3, '09:00', '12:00', 'ambas')`);

  /** Consulta direto no banco, para montar passado. */
  const consultaPronta = (pacienteId, inicio, { situacao = 'agendada', tipo = 'primeira', modalidade = 'presencial', link = '' } = {}) =>
    Number(db.prepare(`INSERT INTO consultas (paciente_id, tipo, modalidade, inicio, fim, intervalo_min, situacao, link_video, atualizado_por)
      VALUES (?, ?, ?, ?, ?, 15, ?, ?, ?)`).run(pacienteId, tipo, modalidade, inicio,
      new Date(Date.parse(inicio) + 3_600_000).toISOString(), situacao, link, pacienteId).lastInsertRowid);

  return { base, db, relogio, logs, viewsDir, cliente, paciente, admin, configurar, abrirGrade, consultaPronta };
}
