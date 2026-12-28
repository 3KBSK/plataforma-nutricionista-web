import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG, subir } from './apoio.js';

const RESPOSTAS = {
  motivo: 'Exemplo', condicoes: ['nenhuma'], gestante_amamentando: 'nao_se_aplica', remedios: 'nenhum',
  alergias: 'nenhuma', intolerancias: 'nenhuma', peso_kg: 70.5, ontem: { almoco: 'Arroz e feijão' },
};
const PRE = '/api/paciente/pre-consulta';
const trilha = (s) => s.db.prepare('SELECT usuario_id, acao, tipo, registro_id FROM trilha_acesso').all().map((l) => ({ ...l }));

test('pré-consulta: rascunho, envio, somente leitura e reabertura com versão preservada', async (t) => {
  const s = await subir(t);
  const [p, a] = [await s.paciente(), await s.admin()];
  assert.deepEqual((await p.get(PRE)).json, { situacao: 'nenhuma', respostas: {}, enviada_em: null });
  let r = await p.put(PRE, { respostas: { motivo: 'Rascunho', ontem: { cafe: '' } } });
  assert.deepEqual(r.json, { situacao: 'rascunho', respostas: { motivo: 'Rascunho', ontem: {} }, enviada_em: null });

  assert.ok((await p.post(`${PRE}/enviar`, { respostas: RESPOSTAS })).json.erro.campos.consentimento_saude);
  r = await p.post(`${PRE}/enviar`, { respostas: { ...RESPOSTAS, remedios: '', ontem: {} }, consentimento_saude: true });
  assert.deepEqual(Object.keys(r.json.erro.campos), ['respostas.remedios', 'respostas.ontem']);
  for (const ruim of [{ peso_kg: '70' }, { condicoes: ['gripe'] }, { ontem: { brunch: 'x' } }, { extra: 1 }, { sono: 'otima' }]) {
    assert.equal((await p.put(PRE, { respostas: ruim })).status, 400, JSON.stringify(ruim));
  }

  r = await p.post(`${PRE}/enviar`, { respostas: RESPOSTAS, consentimento_saude: true });
  assert.equal(r.json.situacao, 'enviada');
  assert.deepEqual(r.json.respostas, RESPOSTAS);
  assert.equal((await p.put(PRE, { respostas: {} })).codigo, 'pre_consulta_enviada');
  assert.equal((await p.post(`${PRE}/enviar`, { respostas: RESPOSTAS, consentimento_saude: true })).status, 409);
  assert.equal(s.db.prepare("SELECT count(*) AS n FROM consentimentos WHERE tipo = 'saude'").get().n, 1, 'reenvio recusado não duplica consentimento');

  const reabrir = `/api/admin/pacientes/${p.id}/pre-consulta/reabrir`;
  assert.equal((await a.post(reabrir)).json.situacao, 'reaberta');
  assert.equal((await a.post(reabrir)).status, 409);
  assert.equal((await p.put(PRE, { respostas: { ...RESPOSTAS, motivo: 'Mudou' } })).json.situacao, 'reaberta');
  await p.post(`${PRE}/enviar`, { respostas: { ...RESPOSTAS, motivo: 'Mudou' }, consentimento_saude: true });
  const ficha = (await a.get(`/api/admin/pacientes/${p.id}`)).json;
  assert.deepEqual(ficha.pre_consulta.versoes.map((v) => v.respostas.motivo), ['Mudou', 'Exemplo']);
  const acoes = trilha(s).filter((l) => l.tipo === 'pre_consulta').map((l) => l.acao);
  assert.deepEqual(acoes, ['ler', 'editar', 'enviar', 'reabrir', 'editar', 'enviar', 'ler']);
});

test('planos: só os próprios e publicados, sem valores ocultos, recebimento uma vez', async (t) => {
  const s = await subir(t);
  s.configurar(CONFIG);
  const [p, outro, a] = [await s.paciente(), await s.paciente(), await s.admin()];
  const { id } = (await a.post(`/api/admin/pacientes/${p.id}/planos`)).json;
  await a.put(`/api/admin/planos/${id}`, {
    energia_kcal: 1900, fibra_g: 25, ocultar_valores: true, objetivo: 'Exemplo',
    refeicoes: [{ nome: 'Almoço', horario: '12:30', itens: [{ alimento: 'Feijão', quantidade: 100, unidade: 'g' }] }],
  });
  const url = `/api/paciente/planos/${id}`;
  assert.equal((await p.get(url)).status, 404, 'rascunho é invisível');
  assert.deepEqual((await p.get('/api/paciente/planos')).json.itens, []);
  const { codigo } = (await a.post(`/api/admin/planos/${id}/publicar`)).json;

  assert.equal((await outro.get(url)).status, 404);
  assert.equal((await outro.post(`${url}/recebido`)).status, 404);
  let plano = (await p.get(url)).json;
  assert.equal(plano.refeicoes[0].itens[0].alimento, 'Feijão');
  for (const oculto of ['energia_kcal', 'fibra_g', 'proteina_g', 'evolucao_id']) assert.ok(!(oculto in plano), oculto);
  plano = (await p.post(`${url}/recebido`)).json;
  assert.equal(plano.recebido_em, '2027-01-04T12:00:00.000Z');
  s.relogio.agora = new Date('2027-01-04T13:00:00.000Z');
  assert.equal((await p.post(`${url}/recebido`)).json.recebido_em, plano.recebido_em);
  const itens = (await p.get('/api/paciente/planos')).json.itens;
  assert.deepEqual(itens.map((i) => [i.id, i.versao, i.atual]), [[id, 1, true]]);

  const c = s.cliente();
  const esperado = { valido: true, publicado_em: '2027-01-04T12:00:00.000Z', versao: 1, nome_profissional: CONFIG.nome_profissional, crn: 'CRN-3 00000' };
  assert.deepEqual((await c.get(`/api/verificar?codigo=${codigo}`)).json, esperado);
  const papel = codigo.toLowerCase().match(/.{4}/g).join('-');
  assert.deepEqual((await c.get(`/api/verificar?codigo=${papel}`)).json, esperado);
  assert.deepEqual((await c.get('/api/verificar?codigo=AAAAAAAAAAAAAAAA')).json, { valido: false });
  assert.equal((await c.get('/api/verificar')).status, 400);
});

test('conta: edita só o permitido, registra revogação e baixa só os próprios dados', async (t) => {
  const s = await subir(t);
  const [p, outro] = [await s.paciente(), await s.paciente()];
  for (const proibido of [{ email: 'x@exemplo.invalid' }, { nome: 'X' }, { papel: 'admin' }, { nascimento: '1980-01-01' }]) {
    assert.equal((await p.put('/api/paciente/conta', proibido)).status, 400);
  }
  assert.equal((await p.put('/api/paciente/conta', { telefone: '' })).status, 400);
  const r = await p.put('/api/paciente/conta', { telefone: '(11) 90000-9999', cidade_uf: 'Cidade Exemplo/XX', aceita_comunicacoes: true });
  assert.equal(r.json.telefone, '11900009999');
  assert.equal(r.json.aceita_comunicacoes, true);
  await p.put('/api/paciente/conta', { aceita_comunicacoes: false });
  const acoes = s.db.prepare("SELECT acao FROM consentimentos WHERE tipo = 'comunicacoes' ORDER BY id").all().map((c) => c.acao);
  assert.deepEqual(acoes, ['aceito', 'revogado']);

  await outro.put(PRE, { respostas: { motivo: 'segredo do outro' } });
  const baixa = await p.get('/api/paciente/meus-dados');
  assert.match(baixa.cabecalhos.get('content-disposition'), /attachment; filename=meus-dados.json/);
  assert.equal(baixa.json.cadastro.id, p.id);
  assert.ok(!/segredo do outro|paciente2|senha|totp/i.test(baixa.texto));
  assert.ok(trilha(s).some((l) => l.acao === 'baixar' && l.usuario_id === p.id));
});

test('pedidos: um aberto por tipo, só os próprios', async (t) => {
  const s = await subir(t);
  const [p, outro] = [await s.paciente(), await s.paciente()];
  const url = '/api/paciente/pedidos';
  assert.equal((await p.post(url, { tipo: 'outro' })).status, 400);
  assert.equal((await p.post(url, { tipo: 'exclusao', mensagem: 'Exemplo' })).json.situacao, 'aberto');
  assert.equal((await p.post(url, { tipo: 'exclusao' })).codigo, 'pedido_em_aberto');
  assert.equal((await p.get(url)).json.itens.length, 1);
  assert.equal((await outro.get(url)).json.itens.length, 0);
});
