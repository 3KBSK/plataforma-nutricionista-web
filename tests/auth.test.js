import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import express from 'express';
import { criarAuth, prefixoIp } from '../src/auth/index.js';
import { conferirSenha, gerarHash } from '../src/auth/senha.js';
import { cifrar, codigoTotp, decifrar, lerChave, conferirTotp } from '../src/auth/totp.js';
import { idadeEm } from '../src/auth/validacao.js';
import { criarAdmin } from '../src/db/criar-admin.js';
import { abrirBanco, transacao } from '../src/db/index.js';

const SENHA = 'uma frase bem comprida';
const NOVA = 'outra frase bem comprida';
const MIN = 60_000;
let db;
let auth;
let instante;
let servidor;
let base;

before(async () => {
  const app = express();
  app.set('trust proxy', true); // para simular IPs diferentes
  app.use((req, res, next) => auth.carregarSessao(req, res, next));
  app.use('/api/auth', (req, res, next) => auth.rotas(req, res, next));
  app.get('/paciente', (req, res, next) => auth.exigirPaciente(req, res, next), (req, res) => res.json(req.usuario));
  app.get('/admin', (req, res, next) => auth.exigirAdmin(req, res, next), (req, res) => res.json(req.usuario));
  await new Promise((pronto) => { servidor = app.listen(0, '127.0.0.1', pronto); });
  base = `http://127.0.0.1:${servidor.address().port}`;
});
after(() => servidor.close());
beforeEach(() => {
  db = abrirBanco(':memory:');
  instante = new Date('2027-01-10T12:00:00.000Z');
  auth = criarAuth(db, { agora: () => instante, producao: false });
});
const avancar = (ms) => { instante = new Date(+instante + ms); };

function navegador(ip = '203.0.113.1') {
  const cookies = new Map();
  const pedir = async (metodo, caminho, corpo) => {
    const resposta = await fetch(base + caminho, {
      method: metodo,
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, cookie: [...cookies].map(([n, v]) => `${n}=${v}`).join('; ') },
      body: corpo && JSON.stringify(corpo),
    });
    for (const linha of resposta.headers.getSetCookie()) {
      const [, nome, valor] = linha.match(/^([^=]+)=([^;]*)/);
      if (valor) cookies.set(nome, valor); else cookies.delete(nome);
    }
    return { status: resposta.status, corpo: await resposta.json(), cabecalhos: resposta.headers };
  };
  return { cookies, get: (c) => pedir('GET', c), post: (c, corpo = {}) => pedir('POST', `/api/auth/${c}`, corpo) };
}
const cadastro = (extra) => ({ nome: 'Ana Teste', email: 'Ana@x.invalid', telefone: '(11) 90000-0000', nascimento: '1990-01-01', senha: SENHA, aceite_privacidade: true, aceita_comunicacoes: false, ...extra });
const entrar = (n, senha = SENHA, email = 'ana@x.invalid') => n.post('entrar', { email, senha });

test('TOTP segue os vetores da RFC 6238', () => {
  const segredo = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  for (const [segundos, codigo] of [[59, '287082'], [1111111109, '081804'], [1234567890, '005924'], [20000000000, '353130']]) {
    assert.equal(codigoTotp(segredo, new Date(segundos * 1000)), codigo);
  }
  const agora = new Date(59_000);
  assert.equal(conferirTotp(segredo, '287082', agora, 0), 1);
  assert.equal(conferirTotp(segredo, '287082', agora, 1), null);
  assert.equal(conferirTotp(segredo, '287082', new Date(59_000 + 2 * MIN), 0), null);
});

test('CHAVE_SEGREDOS: obrigatória em produção, chave de desenvolvimento não vale lá', () => {
  assert.throws(() => criarAuth(db, { producao: true, chaveSegredos: '' }), /CHAVE_SEGREDOS não definida/);
  assert.throws(() => lerChave({ producao: false, valor: 'curta' }), /inválida/);
  const dev = lerChave({ producao: false, valor: '' });
  const real = lerChave({ producao: true, valor: 'ab'.repeat(32) });
  const outra = lerChave({ producao: true, valor: 'cd'.repeat(32) });
  const guardado = cifrar('SEGREDO', real);
  assert.ok(!guardado.includes('SEGREDO'));
  assert.equal(decifrar(guardado, real), 'SEGREDO');
  assert.throws(() => decifrar(guardado, outra), /não corresponde/);
  assert.throws(() => decifrar(guardado, dev), /não definida/);
  assert.throws(() => decifrar(cifrar('X', dev), real), /desenvolvimento/);
  assert.equal(decifrar(cifrar('X', dev), lerChave({ producao: false, valor: 'ab'.repeat(32) })), 'X');
});

test('senha: sal por conta, conferência e conta sem senha', async () => {
  const [a, b] = await Promise.all([gerarHash(SENHA), gerarHash(SENHA)]);
  assert.notEqual(a, b);
  assert.equal(await conferirSenha(SENHA, a), true);
  assert.equal(await conferirSenha(NOVA, a), false);
  assert.equal(await conferirSenha(SENHA, null), false);
});

test('idade no fuso de São Paulo e prefixo de IP', () => {
  assert.equal(idadeEm('2009-01-10', new Date('2027-01-10T02:59:00Z')), 17); // ainda é dia 9 em São Paulo
  assert.equal(idadeEm('2009-01-10', new Date('2027-01-10T03:00:00Z')), 18);
  assert.equal(idadeEm('2000-02-30', instante), null);
  assert.equal(prefixoIp('::ffff:10.0.0.1'), '10.0.0.1');
  assert.equal(prefixoIp('2001:db8:1:2::9'), prefixoIp('2001:db8:1:2:a:b:c:d'));
  assert.notEqual(prefixoIp('2001:db8:1:2::9'), prefixoIp('2001:db8:1:3::9'));
});

test('criar conta abre sessão, grava consentimento e não guarda nada em claro', async () => {
  const n = navegador();
  const r = await n.post('criar-conta', cadastro({ aceita_comunicacoes: true }));
  assert.equal(r.status, 201);
  assert.deepEqual(Object.keys(r.corpo.usuario), ['id', 'nome', 'email', 'papel']);
  assert.equal(r.corpo.usuario.email, 'ana@x.invalid');
  assert.match(r.cabecalhos.getSetCookie().join('\n'), /sessao=.*HttpOnly; SameSite=Lax/);
  assert.equal((await n.get('/api/auth/eu')).corpo.usuario.papel, 'paciente');
  assert.equal((await n.get('/paciente')).status, 200);
  assert.equal((await n.get('/admin')).status, 403);
  assert.equal((await navegador().get('/paciente')).status, 401);
  assert.deepEqual(db.prepare('SELECT tipo FROM consentimentos ORDER BY id').all().map((l) => l.tipo), ['privacidade', 'comunicacoes']);
  const sessao = db.prepare('SELECT token_hash FROM sessoes').get().token_hash;
  assert.ok(sessao !== n.cookies.get('sessao') && sessao.length === 64);
  assert.match(db.prepare('SELECT senha_hash FROM usuarios').get().senha_hash, /^scrypt\$32768\$8\$3\$/);
});

test('cadastro inválido, menor de idade, campo extra e e-mail repetido', async () => {
  const n = navegador();
  const erros = async (extra) => (await n.post('criar-conta', cadastro(extra))).corpo.erro.campos;
  assert.deepEqual(Object.keys(await erros({ papel: 'admin' })), ['papel']);
  assert.match((await erros({ nascimento: '2015-01-01' })).nascimento, /responsável/);
  assert.deepEqual(Object.keys(await erros({ email: 'x', telefone: '1', senha: 'curta', aceite_privacidade: 'sim' })).sort(), ['aceite_privacidade', 'email', 'senha', 'telefone']);
  assert.ok((await erros({ email: { $ne: 1 } })).email);
  await n.post('criar-conta', cadastro());
  const repetido = await navegador().post('criar-conta', cadastro({ nome: 'Outra Pessoa' }));
  assert.equal(repetido.status, 409);
  assert.equal(repetido.corpo.erro.codigo, 'conta_nao_criada');
  assert.equal(db.prepare('SELECT count(*) AS n FROM usuarios').get().n, 1);
  const malformado = await fetch(`${base}/api/auth/entrar`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' });
  assert.equal(malformado.status, 400);
  assert.equal((await malformado.json()).erro.codigo, 'dados_invalidos');
});

test('entrar gira a sessão, sair a invalida no servidor', async () => {
  const n = navegador();
  await n.post('criar-conta', cadastro());
  const antiga = n.cookies.get('sessao');
  assert.equal((await entrar(n)).status, 200);
  const atual = n.cookies.get('sessao');
  assert.notEqual(atual, antiga);
  assert.equal(db.prepare('SELECT count(*) AS n FROM sessoes').get().n, 1);
  await n.post('sair');
  n.cookies.set('sessao', atual);
  assert.equal((await n.get('/api/auth/eu')).corpo.usuario, null);
});

test('sessão expira por inatividade e no limite absoluto', async () => {
  const n = navegador();
  await n.post('criar-conta', cadastro());
  avancar(23 * 60 * MIN);
  assert.equal((await n.get('/paciente')).status, 200);
  avancar(23 * 60 * MIN);
  assert.equal((await n.get('/paciente')).status, 200); // o uso renovou a inatividade
  avancar(25 * 60 * MIN);
  assert.equal((await n.get('/paciente')).status, 401);
  await entrar(n);
  for (let i = 0; i < 8; i++) { avancar(20 * 60 * MIN); assert.equal((await n.get('/paciente')).status, 200); }
  avancar(9 * 60 * MIN);
  assert.equal((await n.get('/paciente')).status, 401); // sete dias, mesmo em uso
});

test('e-mail inexistente: mesma resposta e tempo parecido', async () => {
  await navegador().post('criar-conta', cadastro());
  const medir = async (email) => {
    const tempos = [];
    let resposta;
    for (let i = 0; i < 4; i++) {
      const inicio = performance.now();
      resposta = await entrar(navegador(`198.51.100.${i}`), NOVA, email);
      tempos.push(performance.now() - inicio);
    }
    return { mediana: tempos.sort((a, b) => a - b)[2], status: resposta.status, corpo: resposta.corpo };
  };
  const existe = await medir('ana@x.invalid');
  const naoExiste = await medir('ninguem@x.invalid');
  assert.equal(existe.status, 401);
  assert.deepEqual(existe.corpo, naoExiste.corpo);
  const razao = existe.mediana / naoExiste.mediana;
  assert.ok(razao > 0.4 && razao < 2.5, `razão de tempo ${razao}`);
});

test('limite de tentativas: bloqueia o atacante, não a dona da conta', async () => {
  const dona = navegador('203.0.113.1');
  await dona.post('criar-conta', cadastro());
  const atacante = navegador('198.51.100.7');
  const paralelas = await Promise.all(Array.from({ length: 8 }, () => entrar(atacante, NOVA)));
  assert.equal(paralelas.filter((r) => r.status === 401).length, 5);
  assert.equal(paralelas.filter((r) => r.status === 429).length, 3);
  const bloqueio = await entrar(atacante, SENHA); // nem a senha certa passa
  assert.equal(bloqueio.status, 429);
  assert.ok(Number(bloqueio.cabecalhos.get('retry-after')) > 0);
  assert.equal((await entrar(navegador('192.0.2.9'))).status, 200); // outra rede segue entrando

  // Ataque distribuído esgota o limite da conta, mas o aparelho conhecido continua entrando.
  for (let i = 0; i < 6; i++) await Promise.all(Array.from({ length: 5 }, () => entrar(navegador(`198.51.${i}.1`), NOVA)));
  assert.equal((await entrar(navegador('192.0.2.10'))).status, 429);
  assert.equal((await entrar(dona)).status, 200);
  dona.cookies.set('dispositivo', 'x'.repeat(43));
  db.prepare("UPDATE tentativas SET falhas = 30 WHERE chave LIKE 'entrar:conta:%'").run();
  assert.equal((await entrar(dona)).status, 429); // marca forjada não vale
  avancar(16 * MIN); // e ninguém fica bloqueado para sempre
  assert.equal((await entrar(navegador('192.0.2.10'))).status, 200);
});

test('admin: senha sozinha não acessa nada; TOTP não repete; recuperação vale uma vez', async () => {
  const cred = await criarAdmin(db, { nome: 'Nutri Teste', email: 'nutri@x.invalid' });
  assert.ok(!db.prepare('SELECT totp_segredo FROM usuarios').get().totp_segredo.includes(cred.segredo));
  await assert.rejects(criarAdmin(db, { nome: 'Outra', email: 'outra@x.invalid' }), /Já existe/);

  const n = navegador();
  const senhaOk = () => entrar(n, cred.senha, cred.email);
  assert.deepEqual((await senhaOk()).corpo, { precisa_totp: true });
  const parcial = n.cookies.get('sessao');
  assert.equal((await n.get('/admin')).status, 401);
  assert.equal((await n.get('/api/auth/eu')).corpo.usuario, null);
  assert.equal((await n.post('trocar-senha', { senha_atual: cred.senha, senha_nova: NOVA })).status, 401);
  assert.equal((await n.post('totp', { codigo: '12345' })).status, 401);

  const codigo = codigoTotp(cred.segredo, instante);
  assert.equal((await n.post('totp', { codigo })).corpo.usuario.papel, 'admin');
  assert.notEqual(n.cookies.get('sessao'), parcial);
  assert.equal((await n.get('/admin')).status, 200);
  assert.equal((await n.get('/paciente')).status, 403);

  await senhaOk();
  assert.equal((await n.post('totp', { codigo })).status, 401); // mesmo código, ainda na janela
  assert.equal((await n.post('totp', { codigo: cred.codigos[0].toLowerCase() })).status, 200);
  await senhaOk();
  assert.equal((await n.post('totp', { codigo: cred.codigos[0] })).status, 401);
  avancar(6 * MIN);
  assert.equal((await n.post('totp', { codigo: codigoTotp(cred.segredo, instante) })).status, 401); // sessão parcial venceu

  await senhaOk();
  await n.post('totp', { codigo: codigoTotp(cred.segredo, instante) });
  avancar(2 * 60 * MIN + MIN);
  assert.equal((await n.get('/admin')).status, 401); // inatividade menor no painel

  const nova = await criarAdmin(db, { email: cred.email, redefinir: true });
  assert.equal((await entrar(navegador('192.0.2.1'), cred.senha, cred.email)).status, 401);
  assert.equal((await entrar(navegador('192.0.2.1'), nova.senha, cred.email)).status, 200);
});

test('TOTP limita adivinhação', async () => {
  const cred = await criarAdmin(db, { nome: 'Nutri Teste', email: 'nutri@x.invalid' });
  const n = navegador();
  await entrar(n, cred.senha, cred.email);
  const status = [];
  for (let i = 0; i < 6; i++) status.push((await n.post('totp', { codigo: 'ERRADO' })).status);
  assert.deepEqual(status, [401, 401, 401, 401, 401, 429]);
  assert.equal((await n.post('totp', { codigo: codigoTotp(cred.segredo, instante) })).status, 429);
});

test('trocar senha exige a atual e encerra as outras sessões', async () => {
  const a = navegador();
  await a.post('criar-conta', cadastro());
  const b = navegador('192.0.2.2');
  await entrar(b);
  assert.ok((await a.post('trocar-senha', { senha_atual: NOVA, senha_nova: NOVA })).corpo.erro.campos.senha_atual);
  assert.equal((await b.get('/paciente')).status, 200);
  assert.equal((await a.post('trocar-senha', { senha_atual: SENHA, senha_nova: NOVA })).status, 200);
  assert.equal((await a.get('/paciente')).status, 200);
  assert.equal((await b.get('/paciente')).status, 401);
  assert.equal((await entrar(b, SENHA)).status, 401);
  assert.equal((await entrar(b, NOVA)).status, 200);
});

test('link de acesso: uso único, prazo, só o último vale, só paciente ativo', async () => {
  const n = navegador();
  const { id } = (await n.post('criar-conta', cadastro())).corpo.usuario;
  const tokenDe = ({ caminho }) => caminho.split('#')[1];
  const velho = auth.criarLinkAcesso(id, 'nova_senha');
  const link = transacao(db, () => auth.criarLinkAcesso(id, 'nova_senha'));
  assert.equal(link.expira_em, '2027-01-10T13:00:00.000Z');
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM tokens_acesso').all()).includes(tokenDe(link)));
  const definir = (l, senha = NOVA) => navegador('192.0.2.3').post('definir-senha', { token: tokenDe(l), senha, aceite_privacidade: true });
  assert.equal((await definir(velho)).corpo.erro.codigo, 'link_invalido');
  assert.ok((await definir(link, 'curta')).corpo.erro.campos.senha); // senha recusada não gasta o link
  const simultaneos = await Promise.all([definir(link), definir(link)]);
  assert.deepEqual(simultaneos.map((r) => r.status).sort(), [200, 400]);
  assert.equal((await n.get('/paciente')).status, 401);
  assert.equal((await entrar(n, NOVA)).status, 200);

  const vencido = auth.criarLinkAcesso(id, 'ativacao');
  avancar(72 * 60 * MIN);
  assert.equal((await definir(vencido)).status, 400);

  const pendente = auth.criarLinkAcesso(id, 'ativacao');
  await entrar(n, NOVA);
  db.prepare("UPDATE usuarios SET situacao = 'desativada' WHERE id = ?").run(id);
  assert.equal((await n.get('/paciente')).status, 401);
  assert.equal((await definir(pendente)).status, 400);
  assert.equal((await entrar(n, NOVA)).status, 401);
  assert.throws(() => auth.criarLinkAcesso(id, 'ativacao'), /conta ativa/);
  const cred = await criarAdmin(db, { nome: 'Nutri', email: 'nutri@x.invalid' });
  const adminId = db.prepare('SELECT id FROM usuarios WHERE email = ?').get(cred.email).id;
  assert.throws(() => auth.criarLinkAcesso(adminId, 'nova_senha'), /Só pacientes/);
});

test('ativação exige aceite da privacidade sem gastar o link; nova senha ignora o campo', async () => {
  const { id } = db.prepare("INSERT INTO usuarios (papel, nome, email) VALUES ('paciente', 'Bia Teste', 'bia@x.invalid') RETURNING id").get();
  db.prepare("INSERT INTO pacientes (id, telefone, nascimento) VALUES (?, '11900000000', '1990-01-01')").run(id);
  db.exec("UPDATE configuracao SET valor = '7' WHERE chave = 'versao_privacidade'");
  const aceites = () => db.prepare('SELECT paciente_id, tipo, versao, registrado_em FROM consentimentos').all().map((l) => ({ ...l }));
  const n = navegador();
  const definir = (tipo, extra) => {
    const token = auth.criarLinkAcesso(id, tipo).caminho.split('#')[1];
    return (outro) => n.post('definir-senha', { token, senha: NOVA, ...extra, ...outro });
  };
  const ativar = definir('ativacao');
  for (const extra of [{}, { aceite_privacidade: false }]) {
    const r = await ativar(extra);
    assert.equal(r.status, 400);
    assert.equal(r.corpo.erro.codigo, 'aceite_necessario');
    assert.ok(r.corpo.erro.campos.aceite_privacidade);
  }
  assert.equal((await ativar({ aceite_privacidade: 'true' })).corpo.erro.codigo, 'dados_invalidos');
  assert.deepEqual(aceites(), []);
  assert.equal((await entrar(n, NOVA, 'bia@x.invalid')).status, 401);
  const ok = await ativar({ aceite_privacidade: true });
  assert.deepEqual([ok.status, ok.corpo], [200, { definida: true }]);
  const esperado = [{ paciente_id: id, tipo: 'privacidade', versao: '7', registrado_em: instante.toISOString() }];
  assert.deepEqual(aceites(), esperado);
  assert.equal((await entrar(n, NOVA, 'bia@x.invalid')).status, 200);

  assert.equal((await definir('nova_senha')({})).status, 200);
  assert.equal((await definir('nova_senha')({ aceite_privacidade: true })).status, 200);
  assert.deepEqual(aceites(), esperado);
});

test('em produção os cookies são Secure com prefixo __Host-', async () => {
  auth = criarAuth(db, { agora: () => instante, producao: true, chaveSegredos: 'ab'.repeat(32) });
  const cookies = (await navegador().post('criar-conta', cadastro())).cabecalhos.getSetCookie();
  assert.equal(cookies.length, 2);
  for (const cookie of cookies) assert.match(cookie, /^__Host-.*Path=\/;.*HttpOnly; Secure; SameSite=Lax/);
});
