import test from 'node:test';
import assert from 'node:assert/strict';
import { subir } from './apoio.js';

const TER9 = '2027-01-05T12:00:00.000Z'; // terça, 9h em São Paulo: 24 h depois do relógio dos testes
const QUA9 = '2027-01-06T12:00:00.000Z';
const primeira = (inicio, extra = {}) => ({ tipo: 'primeira', modalidade: 'presencial', inicio, ...extra });
const URL = '/api/paciente/consultas';

test('horários públicos: vazio sem grade, sem ocupados, próximo dia livre e query estrita', async (t) => {
  const s = await subir(t);
  const c = s.cliente();
  const buscar = (q = '') => c.get(`/api/horarios?tipo=primeira&modalidade=presencial${q}`);
  let r = await buscar();
  assert.equal(r.json.dias.length, 7);
  assert.equal(r.json.proximo_dia_livre, null);

  s.abrirGrade();
  const p = await s.paciente();
  s.consultaPronta(p.id, TER9);
  s.db.prepare('INSERT INTO bloqueios (inicio, fim) VALUES (?, ?)').run('2027-01-06T03:00:00.000Z', '2027-01-07T03:00:00.000Z');
  r = await buscar('&de=2027-01-04&dias=3');
  assert.deepEqual(r.json.dias.map((d) => d.horarios.length), [0, 4, 0]); // hoje sem antecedência; terça parcial; quarta bloqueada
  assert.equal(r.json.dias[1].horarios[0], '2027-01-05T13:15:00.000Z');
  assert.equal(r.json.proximo_dia_livre, '2027-01-05');
  assert.equal((await buscar('&de=2027-01-06&dias=1')).json.proximo_dia_livre, '2027-01-11');
  assert.equal((await buscar('&de=2026-01-01&dias=1')).json.proximo_dia_livre, '2027-01-05');
  assert.ok(!r.texto.includes('Paciente'));

  for (const q of ['&dias=29', '&dias=0', '&de=2027-02-30', '&dias=1&dias=2', '&outro=1']) {
    assert.equal((await buscar(q)).status, 400, q);
  }
  r = await c.get('/api/horarios?tipo=primeira&modalidade=online');
  assert.equal(r.json.proximo_dia_livre, null, 'teleconsulta desligada não oferece horário');
});

test('grade fixa: ocupados aparecem sem dizer de quem, e fora dela não se marca', async (t) => {
  const s = await subir(t);
  s.db.exec("INSERT INTO disponibilidade (dia_semana, inicio, fim, modalidade) VALUES (2, '07:00', '21:00', 'presencial')");
  s.configurar({ duracao_primeira: 120, duracao_retorno: 60, intervalo_min: 60, inicios_primeira: '07:00 10:00 13:00 16:00', inicios_retorno: '07:00 09:00 11:00 13:00 15:00 17:00' });
  const [p, outro] = [await s.paciente(), await s.paciente()];
  assert.equal((await p.post(URL, primeira('2027-01-05T14:00:00.000Z'))).status, 400, '11h não está na grade');
  assert.equal((await p.post(URL, primeira('2027-01-05T13:00:00.000Z'))).status, 201);
  const terca = async (tipo) => (await s.cliente().get(`/api/horarios?tipo=${tipo}&modalidade=presencial&de=2027-01-05&dias=1`)).json.dias[0];
  const horas = (lista) => lista.map((i) => Number(i.slice(11, 13)) - 3);
  let d = await terca('primeira');
  assert.deepEqual([horas(d.horarios), horas(d.ocupados)], [[7, 13, 16], [10]]);
  assert.deepEqual(Object.keys(d), ['dia', 'horarios', 'ocupados']);
  assert.ok(d.ocupados.every((o) => typeof o === 'string'));
  d = await terca('retorno');
  assert.deepEqual([horas(d.horarios), horas(d.ocupados)], [[7, 13, 15, 17], [9, 11]]);
  assert.equal((await outro.post(URL, primeira('2027-01-05T13:00:00.000Z'))).codigo, 'horario_ocupado');
});

test('agendar: confirma, uma futura por pessoa, fora da grade e antecedência', async (t) => {
  const s = await subir(t);
  s.abrirGrade();
  const p = await s.paciente();
  assert.equal((await p.post(URL, primeira('2027-01-05T18:00:00.000Z'))).status, 400);
  assert.equal((await p.post(URL, primeira('2027-01-05T12:00:30.000Z'))).status, 400);
  assert.equal((await p.post(URL, primeira('2027-01-04T13:00:00.000Z'))).status, 400);
  assert.equal((await p.post(URL, primeira('2027-04-06T12:00:00.000Z'))).status, 400);
  assert.equal((await p.post(URL, primeira(TER9, { paciente_id: 99 }))).status, 400);
  const r = await p.post(URL, primeira(TER9));
  assert.equal(r.status, 201);
  assert.deepEqual(r.json, {
    id: r.json.id, tipo: 'primeira', modalidade: 'presencial', inicio: TER9, fim: '2027-01-05T13:00:00.000Z',
    situacao: 'agendada', pode_alterar: true,
  });
  assert.equal((await p.post(URL, primeira(QUA9))).codigo, 'ja_tem_consulta');
  assert.equal((await p.get('/api/paciente/resumo')).json.proxima_consulta.id, r.json.id);
});

test('dois pedidos simultâneos: um confirma, o outro recebe 409', async (t) => {
  const s = await subir(t);
  s.abrirGrade();
  const pessoas = [await s.paciente(), await s.paciente(), await s.paciente()];
  const r = await Promise.all(pessoas.map((p) => p.post(URL, primeira(TER9))));
  assert.deepEqual(r.map((x) => x.status).sort(), [201, 409, 409]);
  const recusa = r.find((x) => x.status === 409).json.erro;
  assert.equal(recusa.codigo, 'horario_ocupado');
  assert.match(recusa.mensagem, /acabou de ser ocupado/);
  // Sobreposição parcial, só pelo intervalo.
  const outra = pessoas[r.findIndex((x) => x.status === 409)];
  assert.equal((await outra.post(URL, primeira('2027-01-05T13:00:00.000Z'))).codigo, 'horario_ocupado');
  assert.equal((await outra.post(URL, primeira('2027-01-05T13:15:00.000Z'))).status, 201);
});

test('remarcar e cancelar: prazo exato de 24 h, dono, atomicidade e liberação', async (t) => {
  const s = await subir(t);
  s.abrirGrade();
  const [p, outro] = [await s.paciente(), await s.paciente()];
  const { id } = (await p.post(URL, primeira(TER9))).json;

  assert.equal((await outro.post(`${URL}/${id}/remarcar`, { inicio: QUA9 })).status, 404);
  assert.equal((await outro.post(`${URL}/${id}/cancelar`)).status, 404);
  assert.equal((await p.post(`${URL}/abc/cancelar`)).status, 404);

  s.relogio.agora = new Date('2027-01-04T12:00:00.001Z');
  assert.equal((await p.post(`${URL}/${id}/remarcar`, { inicio: QUA9 })).codigo, 'fora_do_prazo');
  assert.equal((await p.post(`${URL}/${id}/cancelar`)).codigo, 'fora_do_prazo');
  s.relogio.agora = new Date('2027-01-04T12:00:00.000Z');

  // Falhou: a consulta continua onde estava.
  await outro.post(URL, primeira(QUA9));
  assert.equal((await p.post(`${URL}/${id}/remarcar`, { inicio: QUA9 })).codigo, 'horario_ocupado');
  assert.equal((await p.get('/api/paciente/resumo')).json.proxima_consulta.inicio, TER9);

  // Pode andar 15 min, mesmo encostando em si própria.
  const r = await p.post(`${URL}/${id}/remarcar`, { inicio: '2027-01-05T12:15:00.000Z' });
  assert.equal(r.status, 200);
  assert.equal(r.json.id, id);
  assert.equal(s.db.prepare('SELECT inicio_anterior AS i FROM consultas_historico WHERE consulta_id = ?').get(id).i, TER9);

  assert.equal((await p.post(`${URL}/${id}/cancelar`)).json.situacao, 'cancelada_paciente');
  assert.equal((await p.post(`${URL}/${id}/cancelar`)).codigo, 'consulta_encerrada');
  assert.equal((await p.post(URL, primeira(TER9))).status, 201, 'horário liberado na hora');
});

test('retorno só com consulta realizada nos últimos 6 meses', async (t) => {
  const s = await subir(t);
  s.abrirGrade();
  const p = await s.paciente();
  const pedido = { ...primeira(TER9), tipo: 'retorno' };
  s.consultaPronta(p.id, '2026-12-01T12:00:00.000Z', { situacao: 'faltou' });
  s.consultaPronta(p.id, '2026-07-01T12:00:00.000Z', { situacao: 'realizada' });
  assert.ok((await p.post(URL, pedido)).json.erro.campos.tipo);
  assert.equal((await p.get('/api/paciente/resumo')).json.pode_retorno, false);
  s.consultaPronta(p.id, '2026-12-02T12:00:00.000Z', { situacao: 'realizada' });
  assert.equal((await p.get('/api/paciente/resumo')).json.pode_retorno, true);
  const r = await p.post(URL, pedido);
  assert.equal(r.status, 201);
  assert.equal(r.json.fim, '2027-01-05T12:45:00.000Z');
});

test('online: teleconsulta ativa, termo da versão atual e link só no dia', async (t) => {
  const s = await subir(t);
  s.abrirGrade();
  const p = await s.paciente();
  const online = primeira(TER9, { modalidade: 'online' });
  assert.ok((await p.post(URL, online)).json.erro.campos.modalidade);
  s.configurar({ teleconsulta_ativa: true, termo_teleconsulta: 'Termo fictício.', versao_termo_teleconsulta: 'v1' });
  assert.equal((await p.post(URL, online)).codigo, 'termo_necessario');
  assert.equal((await p.post(URL, { ...online, aceite_termo_teleconsulta: false })).codigo, 'termo_necessario');
  const { id } = (await p.post(URL, { ...online, aceite_termo_teleconsulta: true })).json;
  const { versao, texto } = s.db.prepare("SELECT versao, texto FROM consentimentos WHERE tipo = 'teleconsulta'").get();
  assert.deepEqual([versao, texto], ['v1', 'Termo fictício.']);

  const a = await s.admin();
  assert.equal((await a.patch(`/api/admin/consultas/${id}`, { link_video: 'http://exemplo.invalid/x' })).status, 400);
  assert.equal((await a.patch(`/api/admin/consultas/${id}`, { link_video: 'javascript:alert(1)' })).status, 400);
  assert.equal((await a.patch(`/api/admin/consultas/${id}`, { link_video: 'https://exemplo.invalid/sala' })).status, 200);
  const proxima = async () => (await p.get('/api/paciente/resumo')).json.proxima_consulta;
  assert.equal((await proxima()).link_video, undefined);
  s.relogio.agora = new Date('2027-01-05T11:30:00.000Z');
  assert.equal((await proxima()).link_video, 'https://exemplo.invalid/sala');
  s.configurar({ versao_termo_teleconsulta: 'v2' });
  assert.equal((await proxima()).link_video, undefined, 'termo novo ainda não aceito');
  assert.equal((await p.post('/api/paciente/termo-teleconsulta', { aceite: true })).status, 200);
  assert.equal((await proxima()).link_video, 'https://exemplo.invalid/sala');
});

test('painel: ignora grade e antecedência, nunca conflito, bloqueio ou passado', async (t) => {
  const s = await subir(t);
  const [p, a] = [await s.paciente(), await s.admin()];
  const marcar = (inicio, extra) => a.post('/api/admin/consultas', { paciente_id: p.id, ...primeira(inicio), ...extra });
  const r = await marcar('2027-01-04T12:30:00.000Z');
  assert.equal(r.status, 201);
  assert.deepEqual(r.json.paciente, { id: p.id, nome: 'Paciente Exemplo 1' });
  assert.equal(r.json.pre_consulta_enviada, false);
  assert.equal((await marcar('2027-01-04T13:30:00.000Z')).codigo, 'horario_ocupado');
  assert.equal((await marcar('2027-01-04T11:00:00.000Z')).status, 400);
  assert.equal((await marcar(QUA9, { paciente_id: 999 })).status, 404);
  assert.equal((await marcar(QUA9, { modalidade: 'online' })).status, 400);
  await a.post('/api/admin/bloqueios', { inicio: QUA9, fim: '2027-01-06T15:00:00.000Z' });
  assert.equal((await marcar(QUA9)).codigo, 'horario_ocupado');

  const url = `/api/admin/consultas/${r.json.id}`;
  assert.equal((await a.patch(url, { situacao: 'realizada' })).status, 400, 'ainda não começou');
  assert.equal((await a.patch(url, { inicio: '2027-01-04T13:00:00.000Z' })).json.inicio, '2027-01-04T13:00:00.000Z');
  s.relogio.agora = new Date('2027-01-04T13:30:00.000Z');
  assert.equal((await a.patch(url, { situacao: 'faltou' })).json.situacao, 'faltou');
  assert.equal((await a.patch(url, { situacao: 'realizada' })).json.situacao, 'realizada');
  assert.equal((await a.patch(url, { situacao: 'agendada' })).codigo, 'consulta_encerrada');
  assert.equal((await a.patch('/api/admin/consultas/999', { situacao: 'faltou' })).status, 404);
  const agenda = (await a.get('/api/admin/agenda?de=2027-01-04&dias=7')).json;
  assert.equal(agenda.itens.length, 1);
  assert.equal(agenda.bloqueios.length, 1);
});

test('grade e bloqueios: não apagam consulta, listam conflitos, recusam sobreposição', async (t) => {
  const s = await subir(t);
  s.abrirGrade();
  const [p, a] = [await s.paciente(), await s.admin()];
  const { id } = (await p.post(URL, primeira(TER9))).json;
  const grade = '/api/admin/disponibilidade';
  const janela = { dia_semana: 1, inicio: '09:00', fim: '12:00', modalidade: 'ambas' };
  assert.equal((await a.put(grade, { janelas: [janela, { ...janela, inicio: '11:00', fim: '13:00' }] })).status, 400);
  assert.equal((await a.put(grade, { janelas: [{ ...janela, fim: '08:00' }] })).status, 400);
  assert.equal((await a.get(grade)).json.janelas.length, 3, 'grade recusada não apaga a anterior');
  assert.deepEqual((await a.put(grade, { janelas: [janela, { ...janela, inicio: '12:00', fim: '13:00' }] })).json.janelas.length, 2);
  assert.equal((await a.put(grade, { janelas: [] })).status, 200);

  const bloqueio = { inicio: '2027-01-05T03:00:00.000Z', fim: '2027-01-06T03:00:00.000Z', motivo: 'Exemplo' };
  let r = await a.post('/api/admin/bloqueios', bloqueio);
  assert.equal(r.codigo, 'ha_consultas');
  assert.deepEqual(r.json.erro.conflitos.map((c) => c.id), [id]);
  assert.equal((await a.get('/api/admin/bloqueios')).json.itens.length, 0);
  r = await a.post('/api/admin/bloqueios', { ...bloqueio, confirmar_conflitos: true });
  assert.equal(r.status, 201);
  assert.equal((await p.get('/api/paciente/resumo')).json.proxima_consulta.id, id);
  assert.equal((await a.delete(`/api/admin/bloqueios/${r.json.id}`)).status, 200);
  assert.equal((await a.delete(`/api/admin/bloqueios/${r.json.id}`)).status, 404);
});
