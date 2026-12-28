import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { lerAmbiente, pendenciasDoBanco } from '../src/server.js';
import { caminhoInterno } from '../src/paginas.js';
import { CONFIG, subir } from './apoio.js';

test('páginas: inclusão, escape, marcador, blocos vazios e saída da pasta', async (t) => {
  const s = await subir(t);
  const c = s.cliente();
  let r = await c.get('/');
  assert.equal(r.status, 200);
  assert.match(r.texto, /<header>\[nome_profissional\] CRN-\[crn_regiao\]<\/header>/);
  assert.match(r.texto, /<html data-config-vazias="[^"]*\bnome_profissional\b[^"]*\bmodo_demo\b[^"]*"/);
  assert.ok(!r.texto.includes('[modo_demo]'));

  s.configurar({ ...CONFIG, whatsapp: "'$&{{crn_regiao}}<script>", valor_primeira: 'R$ 1' });
  r = await c.get('/');
  assert.match(r.texto, /<header>Nutricionista &lt;Exemplo&gt; &amp; &quot;Cia&quot; CRN-3<\/header>/);
  assert.ok(r.texto.includes('&#39;$&amp;{{crn_regiao}}&lt;script&gt;'), 'valor não é reinterpretado como template');
  assert.ok(!r.texto.includes('R$ 1'), 'valor não aparece com exibir_valores desligado');
  assert.doesNotMatch(r.texto, /data-config-vazias="[^"]*nome_profissional/);

  r = await c.get('/sobre');
  assert.equal(r.status, 500);
  assert.ok(!r.texto.includes('segredo'));
  assert.equal((await c.get('/nada')).status, 404);
  assert.match((await c.get('/nada')).texto, /não encontrada/);
});

test('produção: chave vazia não mostra marcador; HSTS e cookie seguro', async (t) => {
  const s = await subir(t, { producao: true, origem: 'https://exemplo.invalid', chaveSegredos: 'ab'.repeat(32) });
  const c = s.cliente();
  const r = await c.get('/');
  assert.ok(!r.texto.includes('['));
  assert.match(r.cabecalhos.get('strict-transport-security'), /max-age=\d+/);
  writeFileSync(path.join(s.viewsDir, 'inicio.html'), 'mudou');
  assert.equal((await c.get('/')).texto, r.texto, 'modelo fica em memória');
});

test('cabeçalhos de segurança e cache', async (t) => {
  const s = await subir(t);
  const p = await s.paciente();
  const publica = await s.cliente().get('/');
  const csp = publica.cabecalhos.get('content-security-policy');
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.ok(!csp.includes('unsafe-inline'));
  assert.equal(publica.cabecalhos.get('x-content-type-options'), 'nosniff');
  assert.equal(publica.cabecalhos.get('x-powered-by'), null);
  assert.equal(publica.cabecalhos.get('strict-transport-security'), null);
  for (const url of ['/', '/minha-area', '/api/paciente/resumo']) {
    assert.equal((await p.get(url)).cabecalhos.get('cache-control'), 'no-store', url);
  }
});

test('área logada: redireciona com volta interna e separa papéis', async (t) => {
  const s = await subir(t);
  const c = s.cliente();
  let r = await c.get('/minha-area/planos/7?x=1');
  assert.equal(r.status, 302);
  assert.equal(r.cabecalhos.get('location'), '/entrar?volta=%2Fminha-area%2Fplanos%2F7');
  assert.equal((await c.get('/entrar?volta=%2Fminha-area')).status, 200);
  for (const volta of ['https://mau.invalid', '//mau.invalid', '/\\mau.invalid', '/%09/mau', 'javascript:alert(1)']) {
    r = await c.get(`/entrar?volta=${encodeURIComponent(volta)}`);
    if (volta !== '/%09/mau') assert.equal(r.cabecalhos.get('location'), '/entrar', volta);
  }
  assert.equal(caminhoInterno('/\t/mau.invalid'), false);
  const p = await s.paciente();
  assert.equal((await p.get('/minha-area')).status, 200);
  assert.equal((await p.get('/painel')).cabecalhos.get('location'), '/minha-area');
  const a = await s.admin();
  assert.equal((await a.get('/painel')).status, 200);
  assert.equal((await a.get('/minha-area')).cabecalhos.get('location'), '/painel');
});

test('API: sem sessão 401, papel errado 403, rota inexistente 404', async (t) => {
  const s = await subir(t);
  const [c, p, a] = [s.cliente(), await s.paciente(), await s.admin()];
  assert.equal((await c.get('/api/paciente/resumo')).status, 401);
  assert.equal((await c.get('/api/admin/pacientes')).status, 401);
  for (const url of ['agenda', 'pacientes', `pacientes/${p.id}`, 'configuracao', 'pedidos', 'bloqueios', 'nada']) {
    assert.equal((await p.get(`/api/admin/${url}`)).status, 403, url);
  }
  assert.equal((await p.put('/api/admin/configuracao', { cidade: 'X' })).status, 403);
  assert.equal((await a.get('/api/paciente/resumo')).status, 403);
  assert.equal((await c.get('/api/nada')).codigo, 'nao_encontrado');
});

test('escrita exige Origin do site e JSON; corpo malformado, grande e campo desconhecido', async (t) => {
  const s = await subir(t);
  const p = await s.paciente();
  const url = '/api/paciente/pedidos';
  const dados = { tipo: 'correcao' };
  assert.equal((await p.post(url, dados, { origin: 'https://mau.invalid' })).codigo, 'origem_invalida');
  assert.equal((await p.post(url, dados, { origin: 'null' })).status, 403);
  assert.equal((await p.post('/api/auth/sair', {}, { origin: 'https://mau.invalid' })).status, 403);
  assert.equal((await p.post(url, dados, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await p.post(url, '{"tipo":')).status, 400);
  assert.equal((await p.post(url, '[]')).status, 400);
  assert.equal((await p.post(url, { tipo: 'correcao', mensagem: 'x'.repeat(300_000) })).status, 413);
  const r = await p.post(url, { ...dados, paciente_id: 1 });
  assert.equal(r.status, 400);
  assert.deepEqual(r.json.erro.campos, { paciente_id: 'Campo desconhecido.' });
  assert.equal((await p.post(url, dados)).status, 201);
});

test('erro inesperado não vaza detalhe, e o log não leva dado pessoal', async (t) => {
  const s = await subir(t);
  const a = await s.admin();
  await a.get('/api/admin/pacientes?busca=Fulana');
  s.db.exec('DROP TABLE bloqueios');
  const r = await a.get('/api/admin/bloqueios');
  assert.equal(r.status, 500);
  assert.equal(r.codigo, 'erro_interno');
  assert.ok(!/bloqueios|sqlite/i.test(r.texto));
  assert.ok(s.logs.some((l) => l.nivel === 'erro' && l.pilha.includes('no such table')));
  assert.ok(!/Fulana|exemplo\.invalid|senha/.test(JSON.stringify(s.logs.filter((l) => l.nivel === 'info'))));
});

test('modo de configuração: só login e painel', async (t) => {
  const s = await subir(t, { soConfiguracao: true });
  const a = await s.admin();
  assert.equal((await a.get('/')).status, 503);
  assert.equal((await a.get('/entrar')).status, 200);
  assert.equal((await a.get('/painel/configuracao')).status, 200);
  assert.equal((await a.put('/api/admin/configuracao', { cidade: 'Cidade Exemplo' })).status, 200);
  assert.equal((await a.get('/api/horarios?tipo=primeira&modalidade=presencial')).status, 503);
  assert.equal((await s.cliente().post('/api/auth/criar-conta')).status, 503);
});

test('servidor de produção diz o que falta', async (t) => {
  assert.equal(lerAmbiente({}).problemas.length, 0);
  assert.equal(lerAmbiente({}).host, '127.0.0.1');
  const faltas = lerAmbiente({ NODE_ENV: 'production', CONFIAR_PROXY: 'true' }).problemas.join('\n');
  for (const nome of ['URL_SITE', 'CHAVE_SEGREDOS', 'CONFIAR_PROXY']) assert.match(faltas, new RegExp(nome));
  const certo = lerAmbiente({ NODE_ENV: 'production', URL_SITE: 'https://exemplo.invalid/', CHAVE_SEGREDOS: 'ab'.repeat(32), CONFIAR_PROXY: '1' });
  assert.deepEqual([certo.problemas, certo.origem, certo.confiarProxy], [[], 'https://exemplo.invalid', 1]);

  const s = await subir(t);
  assert.equal(pendenciasDoBanco(s.db, {}).length, 9); // conta, sete dados e a instrução
  await s.admin();
  assert.deepEqual(pendenciasDoBanco(s.db, { soConfiguracao: true }), []);
  s.configurar(CONFIG);
  assert.deepEqual(pendenciasDoBanco(s.db, {}), []);
  s.configurar({ modo_demo: true });
  assert.equal(pendenciasDoBanco(s.db, {}).length, 1);
});
