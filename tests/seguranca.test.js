// Regressões da revisão de segurança (docs/seguranca.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarAuth } from '../src/auth/index.js';
import { rotasAdmin } from '../src/rotas/admin.js';
import { rotasPaciente } from '../src/rotas/paciente.js';
import { lerAmbiente, pendenciasDoBanco } from '../src/server.js';
import { CONFIG, SENHA, subir } from './apoio.js';

const cadastro = (extra) => ({
  nome: 'Paciente Exemplo', email: 'novo@exemplo.invalid', telefone: '11900000009', nascimento: '1990-05-10',
  senha: SENHA, aceite_privacidade: true, aceita_comunicacoes: false, ...extra,
});

test('toda rota de paciente e de admin barra os outros papéis, inclusive admin sem segundo fator', async (t) => {
  const s = await subir(t);
  const [anonimo, p, a, parcial] = [s.cliente(), await s.paciente(), await s.admin(), s.cliente()];
  assert.equal((await parcial.post('/api/auth/entrar', { email: 'nutri@exemplo.invalid', senha: SENHA })).json.precisa_totp, true);

  // As rotas saem do próprio roteador: rota nova entra na conferência sozinha.
  const contexto = { db: s.db, agora: () => new Date(), auth: criarAuth(s.db, { producao: false }), origemDe: () => s.base };
  const areas = [['paciente', rotasPaciente(contexto), a], ['admin', rotasAdmin(contexto), p]];
  let conferidas = 0;
  for (const [area, roteador, outroPapel] of areas) {
    for (const { route } of roteador.stack) {
      for (const metodo of Object.keys(route.methods)) {
        const url = `/api/${area}${route.path.replace(':id', '1')}`;
        for (const [cliente, esperado] of [[anonimo, 401], [parcial, 401], [outroPapel, 403]]) {
          assert.equal((await cliente[metodo](url)).status, esperado, `${metodo} ${url}`);
          conferidas += 1;
        }
      }
    }
  }
  assert.ok(conferidas > 100, String(conferidas));
});

test('caractere de controle e marcação em nome ou e-mail são 400, não 500 nem conta criada', async (t) => {
  const s = await subir(t);
  const [c, a] = [s.cliente(), await s.admin()];
  const casos = [['nome', 'A\u0000BC'], ['nome', 'Ana\u001b[31m Exemplo'], ['nome_social', 'A\u0000B'],
    ['email', 'a\u0000b@exemplo.invalid'], ['email', '"><img/src=x>@exemplo.invalid']];
  for (const [campo, valor] of casos) {
    const r = await c.post('/api/auth/criar-conta', cadastro({ [campo]: valor }));
    assert.equal(r.status, 400, JSON.stringify(valor));
    assert.ok(r.json.erro.campos[campo]);
  }
  const { senha, aceite_privacidade, aceita_comunicacoes, ...doPainel } = cadastro({ email: 'a\u0000b@exemplo.invalid' });
  assert.equal((await a.post('/api/admin/pacientes', doPainel)).status, 400);
});

test('__proto__ no corpo é campo desconhecido como qualquer outro', async (t) => {
  const s = await subir(t);
  const p = await s.paciente();
  const r = await p.put('/api/paciente/conta', '{"__proto__":{"papel":"admin"}}');
  assert.equal(r.status, 400);
  assert.match(r.texto, /"__proto__":"Campo desconhecido\."/);
});

test('modo de configuração não cria nem ativa conta de paciente, com qualquer grafia da rota', async (t) => {
  const s = await subir(t, { soConfiguracao: true });
  const a = await s.admin();
  const c = s.cliente();
  for (const rota of ['criar-conta', 'Criar-conta', 'CRIAR-CONTA/']) {
    assert.equal((await c.post(`/api/auth/${rota}`, cadastro())).status, 503, rota);
  }
  const { senha, aceite_privacidade, aceita_comunicacoes, ...dados } = cadastro();
  const token = (await a.post('/api/admin/pacientes', dados)).json.link_ativacao.split('#')[1];
  // Sem isto, o aceite seria gravado para um texto de privacidade ainda vazio.
  assert.equal((await c.post('/api/auth/definir-senha', { token, senha: SENHA, aceite_privacidade: true })).status, 503);
  assert.equal((await c.get('/definir-senha')).status, 503);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM consentimentos').get().n, 0);
});

test('agenda, busca e pedidos deixam na trilha cada paciente mostrado, uma vez', async (t) => {
  const s = await subir(t);
  const [p, outro, a] = [await s.paciente(), await s.paciente(), await s.admin()];
  s.consultaPronta(p.id, '2027-01-05T12:00:00.000Z');
  s.consultaPronta(p.id, '2027-01-06T12:00:00.000Z');
  await outro.post('/api/paciente/pedidos', { tipo: 'correcao', mensagem: 'Exemplo' });
  const lidos = async (url) => {
    const { ultimo } = s.db.prepare('SELECT max(id) AS ultimo FROM trilha_acesso').get();
    assert.equal((await a.get(url)).status, 200);
    return s.db.prepare("SELECT paciente_id FROM trilha_acesso WHERE id > ? AND acao = 'ler' AND tipo = 'paciente' ORDER BY paciente_id")
      .all(ultimo).map((l) => l.paciente_id);
  };
  assert.deepEqual(await lidos('/api/admin/agenda'), [p.id]);
  assert.deepEqual(await lidos('/api/admin/pacientes'), [p.id, outro.id]);
  assert.deepEqual(await lidos('/api/admin/pedidos'), [outro.id]);
});

test('produção não abre sem os textos de privacidade e termos', async (t) => {
  const s = await subir(t);
  await s.admin();
  s.configurar({ ...CONFIG, texto_privacidade: '', texto_termos: '' });
  const faltas = pendenciasDoBanco(s.db, {}).join('\n');
  assert.match(faltas, /texto_privacidade/);
  assert.match(faltas, /texto_termos/);
  s.configurar({ texto_privacidade: 'Exemplo', texto_termos: 'Exemplo' });
  assert.deepEqual(pendenciasDoBanco(s.db, {}), []);
});

test('a nutricionista só recebe respostas enviadas: rascunho e reabertura não vazam antes do consentimento', async (t) => {
  const s = await subir(t);
  const [p, a] = [await s.paciente(), await s.admin()];
  const url = `/api/admin/pacientes/${p.id}`;
  const respostas = {
    motivo: 'versao-enviada', condicoes: ['nenhuma'], gestante_amamentando: 'nao', remedios: 'nenhum',
    alergias: 'camarao', intolerancias: 'nenhuma', ontem: { almoco: 'arroz' },
  };
  await p.put('/api/paciente/pre-consulta', { respostas: { motivo: 'nao-enviado' } });
  let r = await a.get(url);
  assert.ok(!r.texto.includes('nao-enviado'));
  assert.deepEqual([r.json.pre_consulta.situacao, r.json.pre_consulta.respostas], ['rascunho', {}]);

  await p.post('/api/paciente/pre-consulta/enviar', { respostas, consentimento_saude: true });
  assert.equal((await a.get(url)).json.pre_consulta.respostas.motivo, 'versao-enviada');
  assert.equal((await a.post(`${url}/pre-consulta/reabrir`)).status, 200);
  await p.put('/api/paciente/pre-consulta', { respostas: { ...respostas, motivo: 'nao-enviado' } });
  r = await a.get(url);
  assert.ok(!r.texto.includes('nao-enviado'));
  assert.equal(r.json.pre_consulta.respostas.alergias, 'camarao', 'o que já foi enviado continua à vista');
  assert.equal((await p.get('/api/paciente/pre-consulta')).json.respostas.motivo, 'nao-enviado');
});

test('captcha: sem ficha válida não há login nem cadastro, e falha do serviço fecha a porta', async (t) => {
  let responder = () => ({ success: true });
  const enviados = [];
  const buscar = async (url, { body }) => { enviados.push([url, body.get('secret'), body.get('response')]); return { json: async () => responder() }; };
  const s = await subir(t, { captcha: { chaveSite: 'chave-publica', segredo: 'segredo-do-servidor', buscar } });
  const c = s.cliente();
  const entrar = (extra) => c.post('/api/auth/entrar', { email: 'novo@exemplo.invalid', senha: SENHA, ...extra });

  for (const captcha of [undefined, '', 7, { a: 1 }, 'x'.repeat(2049)]) {
    assert.equal((await c.post('/api/auth/criar-conta', cadastro({ captcha }))).codigo, 'captcha_recusado');
    assert.equal((await entrar({ captcha })).codigo, 'captcha_recusado');
  }
  assert.equal(enviados.length, 0, 'ficha malformada nem sai do servidor');
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM tentativas').get().n, 0, 'robô não gasta as tentativas da conta');

  assert.equal((await c.post('/api/auth/criar-conta', cadastro({ captcha: 'boa' }))).status, 201);
  assert.equal((await entrar({ captcha: 'boa' })).status, 200);
  assert.deepEqual(enviados[0], ['https://challenges.cloudflare.com/turnstile/v0/siteverify', 'segredo-do-servidor', 'boa']);

  responder = () => ({ success: false, 'error-codes': ['timeout-or-duplicate'] });
  assert.equal((await entrar({ captcha: 'usada' })).status, 400);
  responder = () => ({ success: false, 'error-codes': ['invalid-input-secret'] });
  assert.equal((await entrar({ captcha: 'boa' })).status, 503);
  responder = () => { throw new Error('sem rede'); };
  assert.equal((await entrar({ captcha: 'boa' })).status, 503);

  const csp = async (url) => (await c.get(url)).cabecalhos.get('content-security-policy');
  assert.match(await csp('/entrar'), /script-src 'self' https:\/\/challenges\.cloudflare\.com;/);
  for (const url of ['/', '/minha-area', '/painel', '/api/auth/eu']) assert.ok(!(await csp(url)).includes('cloudflare'), url);
  assert.ok(!(await c.get('/')).texto.includes('segredo-do-servidor'));
});

test('ritmo: a API tem teto por IP, e o paciente tem teto de escrita e de agendamento', async (t) => {
  const s = await subir(t);
  const [p, outro] = [await s.paciente(), await s.paciente()];
  const passar = (minutos) => { s.relogio.agora = new Date(+s.relogio.agora + minutos * 60_000); };
  for (let i = 0; i < 20; i += 1) assert.equal((await p.post('/api/paciente/consultas')).status, 400);
  const r = await p.post('/api/paciente/consultas/1/cancelar');
  assert.equal(r.status, 429);
  assert.ok(Number(r.cabecalhos.get('retry-after')) > 0);
  assert.equal((await outro.post('/api/paciente/consultas')).status, 400, 'o limite é de cada pessoa');
  passar(2);
  for (let i = 0; i < 60; i += 1) assert.equal((await p.put('/api/paciente/conta', {})).status, 200);
  assert.equal((await p.put('/api/paciente/conta', {})).status, 429);
  assert.equal((await p.get('/api/paciente/conta')).status, 200, 'ler continua liberado');
  passar(2);
  const c = s.cliente();
  for (let i = 0; i < 300; i += 1) assert.equal((await c.get('/api/config')).status, 200);
  assert.equal((await c.get('/api/config')).status, 429);
  passar(2);
  assert.equal((await c.get('/api/config')).status, 200);
});

test('ambiente: captcha pela metade e https sem produção são recusados', () => {
  assert.match(lerAmbiente({ TURNSTILE_CHAVE_SITE: 'a' }).problemas.join(), /TURNSTILE_SEGREDO/);
  assert.deepEqual(lerAmbiente({ TURNSTILE_CHAVE_SITE: 'a', TURNSTILE_SEGREDO: 'b' }).captcha, { chaveSite: 'a', segredo: 'b' });
  assert.match(lerAmbiente({ URL_SITE: 'https://exemplo.invalid' }).problemas.join(), /NODE_ENV/);
  assert.deepEqual(lerAmbiente({}).problemas, []);
});
