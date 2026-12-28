import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG, SENHA, subir } from './apoio.js';

const PLANO = { refeicoes: [{ nome: 'Café', itens: [{ alimento: 'Cuscuz', medida_caseira: '1 fatia' }] }] };

test('pacientes: cadastro com link de uso único, busca, paginação e nova senha', async (t) => {
  const s = await subir(t);
  const a = await s.admin();
  const novo = { nome: 'João Exemplo', email: ' Joao@Exemplo.invalid ', telefone: '(21) 90000-1234', nascimento: '1980-02-29' };
  assert.ok((await a.post('/api/admin/pacientes', { ...novo, nascimento: '2010-01-01' })).json.erro.campos.nascimento);
  assert.ok((await a.post('/api/admin/pacientes', { ...novo, nascimento: '2027-02-01' })).json.erro.campos.nascimento);
  const r = await a.post('/api/admin/pacientes', novo);
  assert.equal(r.status, 201);
  assert.equal(r.json.paciente.email, 'joao@exemplo.invalid');
  assert.equal(r.json.paciente.ativado, false);
  assert.ok(r.json.link_ativacao.startsWith(`${s.base}/definir-senha#`));
  assert.equal(r.json.expira_em, '2027-01-07T12:00:00.000Z');
  assert.equal((await a.post('/api/admin/pacientes', novo)).codigo, 'email_em_uso');
  assert.ok(!/senha_hash|totp/.test(r.texto));

  const c = s.cliente();
  const [, token] = r.json.link_ativacao.split('#');
  const d = await c.post('/api/auth/definir-senha', { token, senha: SENHA, aceite_privacidade: true });
  assert.equal(d.status, 200, d.texto);
  assert.equal((await c.post('/api/auth/definir-senha', { token, senha: SENHA, aceite_privacidade: true })).status, 400);
  assert.equal((await c.post('/api/auth/entrar', { email: 'joao@exemplo.invalid', senha: SENHA })).status, 200);

  const buscar = async (q) => (await a.get(`/api/admin/pacientes?busca=${encodeURIComponent(q)}`)).json.total;
  assert.deepEqual(await Promise.all(['joao', 'JOÃO', 'exemplo.inv', '90000-1234', '%', '_', "' OR 1=1 --"].map(buscar)), [1, 1, 1, 1, 0, 0, 0]);
  for (let i = 0; i < 20; i += 1) {
    await a.post('/api/admin/pacientes', { ...novo, nome: `Pessoa ${i}`, email: `p${i}@exemplo.invalid` });
  }
  const p2 = (await a.get('/api/admin/pacientes?pagina=2')).json;
  assert.deepEqual([p2.itens.length, p2.total, p2.pagina], [1, 21, 2]);

  const url = `/api/admin/pacientes/${r.json.paciente.id}/link-senha`;
  assert.equal((await a.post(url)).status, 400);
  assert.equal((await a.post(url, { identidade_conferida: false })).status, 400);
  assert.equal((await a.post(url, { identidade_conferida: true })).json.expira_em, '2027-01-04T13:00:00.000Z');
  assert.equal((await a.post('/api/admin/pacientes/1/link-senha', { identidade_conferida: true })).status, 404, 'a própria admin não é paciente');
});

test('evolução: rascunho, IMC, finalização, imutabilidade, adendo e trilha', async (t) => {
  const s = await subir(t);
  const [p, outro, a] = [await s.paciente(), await s.paciente(), await s.admin()];
  const consulta = s.consultaPronta(p.id, '2027-01-04T10:00:00.000Z', { situacao: 'realizada' });
  const alheia = s.consultaPronta(outro.id, '2026-12-04T10:00:00.000Z', { situacao: 'realizada' });
  const url = `/api/admin/pacientes/${p.id}/evolucoes`;
  assert.ok((await a.post(url)).json.erro.campos.tipo);
  assert.ok((await a.post(url, { consulta_id: alheia })).json.erro.campos.consulta_id);
  let r = await a.post(url, { consulta_id: consulta, peso_kg: 70, altura_cm: 168 });
  assert.equal(r.status, 201);
  assert.deepEqual([r.json.tipo, r.json.modalidade, r.json.imc, r.json.situacao], ['primeira', 'presencial', 24.8, 'rascunho']);
  const ev = `/api/admin/evolucoes/${r.json.id}`;
  assert.equal((await a.put(ev, { imc: 20 })).status, 400);
  assert.equal((await a.post(`${ev}/adendos`, { texto: 'cedo' })).codigo, 'configuracao_incompleta');
  assert.deepEqual(Object.keys((await a.post(`${ev}/finalizar`)).json.erro.campos), ['relato', 'diagnostico', 'conduta']);
  r = await a.put(ev, {
    relato: 'segredo-relato', diagnostico: 'Exemplo', conduta: 'Exemplo', metas: [{ texto: 'Meta', situacao: 'aberta' }],
    exames: [{ nome: 'Glicose', valor: '90', unidade: 'mg/dL', data: '2026-12-01' }], anotacao_privada: 'segredo-privado',
  });
  assert.equal(r.json.peso_kg, 70, 'campo não enviado continua');
  assert.equal(r.json.exames[0].nome, 'Glicose');
  assert.equal((await a.post(`${ev}/finalizar`)).codigo, 'configuracao_incompleta');
  s.configurar(CONFIG);
  assert.equal((await a.post(`${ev}/adendos`, { texto: 'cedo' })).codigo, 'adendo_exige_finalizada');
  r = await a.post(`${ev}/finalizar`);
  assert.deepEqual([r.json.situacao, r.json.autor_crn], ['finalizada', 'CRN-3 00000']);
  assert.equal((await a.put(ev, { relato: 'x' })).codigo, 'evolucao_imutavel');
  assert.equal((await a.post(`${ev}/finalizar`)).status, 409);
  r = await a.post(`${ev}/adendos`, { texto: 'Correção' });
  assert.equal(r.status, 201);
  assert.equal(r.json.adendos[0].texto, 'Correção');

  const baixa = (await p.get('/api/paciente/meus-dados')).texto;
  assert.ok(!baixa.includes('segredo-'));
  await a.get(`/api/admin/pacientes/${p.id}`);
  const linhas = s.db.prepare("SELECT acao, tipo, paciente_id FROM trilha_acesso WHERE tipo IN ('evolucao', 'adendo') ORDER BY id").all();
  assert.deepEqual(linhas.map((l) => `${l.acao} ${l.tipo}`),
    ['criar evolucao', 'editar evolucao', 'finalizar evolucao', 'criar adendo', 'ler evolucao']);
  assert.ok(linhas.every((l) => l.paciente_id === p.id));
  assert.ok(!JSON.stringify(s.db.prepare('SELECT * FROM trilha_acesso').all()).includes('segredo'));
});

test('planos: publicar cria versão sem alterar a antiga; duplicar entre pacientes', async (t) => {
  const s = await subir(t);
  const [p, outro, a] = [await s.paciente(), await s.paciente(), await s.admin()];
  const url = `/api/admin/pacientes/${p.id}/planos`;
  const um = (await a.post(url)).json;
  assert.equal(um.situacao, 'rascunho');
  assert.ok((await a.post(`/api/admin/planos/${um.id}/publicar`)).json.erro.campos.refeicoes);
  for (const ruim of [
    { titulo: '' }, { situacao: 'publicado' }, { codigo: 'x' }, { vigencia_inicio: '2027-02-01', vigencia_fim: '2027-01-01' },
    { refeicoes: [{ nome: 'X', itens: [{ alimento: 'Y', quantidade: 10 }] }] }, { evolucao_id: 99 },
  ]) assert.equal((await a.put(`/api/admin/planos/${um.id}`, ruim)).status, 400, JSON.stringify(ruim));
  await a.put(`/api/admin/planos/${um.id}`, { ...PLANO, titulo: 'Plano A', vigencia_inicio: '2027-01-04' });
  assert.equal((await a.post(`/api/admin/planos/${um.id}/publicar`)).codigo, 'configuracao_incompleta');
  s.configurar(CONFIG);
  const publicado = (await a.post(`/api/admin/planos/${um.id}/publicar`)).json;
  assert.deepEqual([publicado.versao, publicado.situacao], [1, 'publicado']);
  assert.match(publicado.codigo, /^[2-9A-HJKMNP-Z]{16}$/);
  assert.equal((await a.put(`/api/admin/planos/${um.id}`, { titulo: 'Outro' })).codigo, 'plano_imutavel');

  const dois = (await a.post(url, { duplicar_de: um.id })).json;
  assert.deepEqual([dois.titulo, dois.vigencia_inicio, dois.codigo], ['Plano A', null, null]);
  assert.deepEqual(dois.refeicoes, publicado.refeicoes);
  await a.put(`/api/admin/planos/${dois.id}`, { titulo: 'Plano B' });
  assert.equal((await a.post(`/api/admin/planos/${dois.id}/publicar`)).json.versao, 2);
  const antigo = (await a.get(`/api/admin/planos/${um.id}`)).json;
  assert.deepEqual({ ...antigo, situacao: 'publicado' }, publicado);
  assert.equal(antigo.situacao, 'substituido');

  assert.equal((await a.post(`/api/admin/pacientes/${outro.id}/planos`, { duplicar_de: um.id })).json.paciente.id, outro.id);
  assert.equal((await a.post(url, { duplicar_de: 999 })).status, 404);
});

test('pedidos: recusar com motivo; excluir remove o que não tem guarda e preserva prontuário', async (t) => {
  const s = await subir(t);
  s.abrirGrade();
  const [semAtendimento, atendido, a] = [await s.paciente(), await s.paciente(), await s.admin()];
  s.consultaPronta(atendido.id, '2026-12-01T12:00:00.000Z', { situacao: 'realizada' });
  await semAtendimento.post('/api/paciente/consultas', { tipo: 'primeira', modalidade: 'presencial', inicio: '2027-01-05T12:00:00.000Z' });
  await semAtendimento.put('/api/paciente/pre-consulta', { respostas: { motivo: 'Exemplo' } });
  const pedidos = [];
  for (const p of [semAtendimento, atendido]) pedidos.push((await p.post('/api/paciente/pedidos', { tipo: 'exclusao' })).json.id);
  const correcao = (await atendido.post('/api/paciente/pedidos', { tipo: 'correcao' })).json.id;
  const responder = (id, corpo) => a.post(`/api/admin/pedidos/${id}/responder`, corpo);

  assert.ok((await responder(correcao, { situacao: 'recusado' })).json.erro.campos.motivo);
  assert.equal((await responder(correcao, { situacao: 'atendido', desativar_conta: true })).status, 400);
  assert.equal((await responder(correcao, { situacao: 'recusado', motivo: 'Exemplo' })).json.situacao, 'recusado');
  assert.equal((await responder(correcao, { situacao: 'atendido' })).codigo, 'pedido_respondido');
  assert.equal((await atendido.get('/api/paciente/pedidos')).json.itens[0].motivo, 'Exemplo');

  let r = await responder(pedidos[0], { situacao: 'atendido', desativar_conta: true });
  assert.equal(r.json.dados_removidos, true);
  assert.equal(r.json.paciente.nome, 'Conta excluída');
  assert.equal((await semAtendimento.get('/api/paciente/resumo')).status, 401);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM pre_consultas').get().n, 0);
  assert.equal(s.db.prepare('SELECT situacao FROM consultas WHERE paciente_id = ?').get(semAtendimento.id).situacao, 'cancelada_nutricionista');

  r = await responder(pedidos[1], { situacao: 'atendido', desativar_conta: true });
  assert.equal(r.json.dados_removidos, false);
  assert.equal(r.json.paciente.nome, 'Paciente Exemplo 2');
  assert.equal((await s.cliente().post('/api/auth/entrar', { email: 'paciente2@exemplo.invalid', senha: SENHA })).status, 401);
  assert.equal((await a.post(`/api/admin/pacientes/${atendido.id}/link-senha`, { identidade_conferida: true })).codigo, 'conta_desativada');
});

test('configuração: valores só desde 23/01/2027, teleconsulta, versões e obrigatórios', async (t) => {
  const s = await subir(t);
  const a = await s.admin();
  const url = '/api/admin/configuracao';
  const vazia = (await a.get(url)).json;
  assert.equal(vazia.duracao_primeira, 60);
  assert.equal(vazia.exibir_valores, false);
  assert.equal((await a.put(url, vazia)).status, 200, 'o que o painel lê, ele consegue gravar de volta');
  assert.deepEqual((await a.get(url)).json, vazia);

  for (const ruim of [
    { modo_demo: true }, { chave: 'x' }, { duracao_primeira: 0 }, { duracao_primeira: '60' }, { link_mapa: 'javascript:alert(1)' },
    { instagram: 'http://exemplo.invalid' }, { foto_perfil: '../../data/site.db' }, { crn_regiao: '3"><' },
  ]) assert.equal((await a.put(url, ruim)).status, 400, JSON.stringify(ruim));

  assert.equal((await a.put(url, { whatsapp: '(11) 90000-0000' })).json.whatsapp, '5511900000000');
  s.relogio.agora = new Date('2027-01-23T02:59:59.000Z'); // 22/01 às 23h59 em São Paulo
  let b = await relogar(s);
  const pagina = async () => (await s.cliente().get('/')).texto;
  assert.ok((await b.put(url, { exibir_valores: true, preco_basico: '100,00' })).json.erro.campos.exibir_valores);
  s.configurar({ exibir_valores: true, preco_basico: '1.250,50' }); // mesmo gravado à força, não aparece
  assert.equal((await b.get('/api/config')).json.exibir_valores, false);
  assert.ok(!(await pagina()).includes('1.250'));
  s.configurar({ modo_demo: true });
  assert.ok((await pagina()).includes('1.250,50'), 'a demonstração mostra a página como vai ficar');
  s.configurar({ modo_demo: '' });
  s.configurar({ exibir_valores: '' });
  s.relogio.agora = new Date('2027-01-23T03:00:00.000Z');
  assert.equal((await b.put(url, { exibir_valores: true })).status, 200);
  assert.match(await pagina(), /R\$\s1\.250,50\|R\$\s1\.212,99\|R\$\s416,83/, 'cheio, Pix com 3% e 3 parcelas');
  for (const preco of ['100', 'R$ 100,00', '-1,00']) assert.ok((await b.put(url, { preco_basico: preco })).json.erro.campos.preco_basico, preco);
  assert.equal((await b.put(url, { inicios_primeira: '13:00, 7h; 10:00 7:00' })).json.inicios_primeira, '07:00 10:00 13:00');
  assert.ok((await b.put(url, { inicios_primeira: '7:00, 25:00' })).json.erro.campos.inicios_primeira);

  assert.deepEqual(Object.keys((await b.put(url, { teleconsulta_ativa: true })).json.erro.campos),
    ['cadastro_enutricionista', 'termo_teleconsulta', 'versao_termo_teleconsulta']);
  const tele = { teleconsulta_ativa: true, cadastro_enutricionista: true, termo_teleconsulta: 'Texto', versao_termo_teleconsulta: 'v1' };
  assert.equal((await b.put(url, tele)).status, 200);
  assert.ok((await b.put(url, { termo_teleconsulta: 'Outro' })).json.erro.campos.versao_termo_teleconsulta);
  assert.ok((await b.put(url, { cadastro_enutricionista: false })).json.erro.campos.cadastro_enutricionista);
  assert.equal((await b.put(url, { termo_teleconsulta: 'Outro', versao_termo_teleconsulta: 'v2' })).status, 200);

  await b.put(url, CONFIG);
  assert.ok((await b.put(url, { nome_profissional: '' })).json.erro.campos.nome_profissional);
  const publica = (await s.cliente().get('/api/config')).json;
  assert.ok(!('cpf_cnpj' in publica) && !('termo_teleconsulta' in publica) && !('cadastro_enutricionista' in publica));
});

/** O relógio andou além da sessão: abre outra direto pelo segundo fator. */
async function relogar(s) {
  s.db.exec("DELETE FROM codigos_recuperacao; DELETE FROM sessoes; UPDATE usuarios SET email = 'antiga@exemplo.invalid', papel = 'paciente' WHERE papel = 'admin'");
  return s.admin();
}

test('D7: busca acha palavras em qualquer ordem, sem acento, e telefone com ou sem máscara', async (t) => {
  const s = await subir(t);
  const a = await s.admin();
  const criar = async (nome, email, telefone) => (await a.post('/api/admin/pacientes',
    { nome, email, telefone, nascimento: '1980-02-29' })).json.paciente.id;
  const celia = await criar('Célia Aparecida Ferreira', 'celia@exemplo.invalid', '(21) 98888-1234');
  const outra = await criar('Célia Souza', 'souza@exemplo.invalid', '+55 11 97777-0000');
  const buscar = async (q) => {
    const { itens, total } = (await a.get(`/api/admin/pacientes?busca=${encodeURIComponent(q)}`)).json;
    assert.equal(total, itens.length, q);
    return itens.map((p) => p.id);
  };
  for (const q of ['celia ferreira', 'FERREIRA  célia', 'ferr apar', '(21) 98888-1234', '21988881234', '98888', '+55 21 98888-1234', 'celia celia@']) {
    assert.deepEqual(await buscar(q), [celia], q);
  }
  for (const q of ['11977770000', '(11) 97777-0000', '5511977770000']) assert.deepEqual(await buscar(q), [outra], q);
  assert.deepEqual(await buscar('celia'), [celia, outra]);
  for (const q of ['ferreira souza', 'c%a', '%', '_', '\\', 'célia 5']) assert.deepEqual(await buscar(q), [], q);
});

test('D10: nascimento impossível tem mensagem própria no site e no painel', async (t) => {
  const s = await subir(t);
  const [a, c] = [await s.admin(), s.cliente()];
  const base = { nome: 'Pessoa Exemplo', email: 'p@exemplo.invalid', telefone: '11900000000' };
  for (const [nascimento, esperada] of [
    ['0199-05-10', /antiga demais/], ['2027-02-01', /futuro/], ['1990-02-30', /não existe/], ['', /^Informe a data de nascimento/],
  ]) {
    const site = await c.post('/api/auth/criar-conta', { ...base, nascimento, senha: SENHA, aceite_privacidade: true });
    const painel = await a.post('/api/admin/pacientes', { ...base, nascimento });
    for (const r of [site, painel]) {
      assert.equal(r.status, 400);
      assert.match(r.json.erro.campos.nascimento, esperada, nascimento);
    }
  }
  assert.equal((await a.post('/api/admin/pacientes', { ...base, nascimento: '1990-02-28' })).status, 201);
});

test('idade: o site aceita de 19 a 59 anos; o painel, a partir de 18', async (t) => {
  const s = await subir(t); // relógio em 04/01/2027
  const a = await s.admin();
  const pedir = (nascimento, i) => s.cliente().post('/api/auth/criar-conta', {
    nome: 'Paciente Exemplo', email: `idade${i}@exemplo.invalid`, telefone: '11900000000', nascimento, senha: SENHA, aceite_privacidade: true });
  const datas = ['2008-01-05', '2008-01-04', '1967-01-05', '1967-01-04'];
  const respostas = await Promise.all(datas.map(pedir));
  assert.deepEqual(respostas.map((r) => r.status), [400, 201, 201, 400]);
  assert.match(respostas[0].json.erro.campos.nascimento, /19 a 59 anos/);
  const painel = { nome: 'Paciente Exemplo', email: 'painel@exemplo.invalid', telefone: '11900000000' };
  assert.match((await a.post('/api/admin/pacientes', { ...painel, nascimento: '2015-01-01' })).json.erro.campos.nascimento, /maiores de 18/);
  assert.equal((await a.post('/api/admin/pacientes', { ...painel, nascimento: '1950-01-01' })).status, 201);
});
