import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dentroDoPrazo, diaLocal, diaSemana, gradeDoDia, horariosDoDia, localParaMs, podeRetorno, seisMesesAntes, somarDias,
} from '../src/servicos/horarios.js';

const agora = new Date('2027-01-04T12:00:00.000Z'); // segunda, 9h em São Paulo
const manha = { dia_semana: 2, inicio: '09:00', fim: '12:00', modalidade: 'ambas' };
const regras = { duracao: 60, intervalo: 15, antecedencia_min_horas: 12, antecedencia_max_dias: 60 };
const livres = (extra = {}) => horariosDoDia({
  dia: '2027-01-05', modalidade: 'online', janelas: [manha], ocupados: [], agora, regras, ...extra,
});
const ms = (iso) => Date.parse(iso);

test('fuso: dia local, conversão e horário de verão antigo', () => {
  assert.equal(diaLocal(new Date('2027-01-05T02:59:00Z')), '2027-01-04');
  assert.equal(diaLocal(new Date('2027-01-05T03:00:00Z')), '2027-01-05');
  assert.equal(new Date(localParaMs('2027-01-05', '09:00')).toISOString(), '2027-01-05T12:00:00.000Z');
  assert.equal(new Date(localParaMs('2027-01-05', '23:45')).toISOString(), '2027-01-06T02:45:00.000Z');
  assert.equal(new Date(localParaMs('2018-12-05', '09:00')).toISOString(), '2018-12-05T11:00:00.000Z');
  assert.equal(diaSemana('2027-01-10'), 0);
  assert.equal(somarDias('2026-12-31', 1), '2027-01-01');
});

test('sem grade fixa: a cada 15 min, com a consulta inteira na janela e o intervalo podendo passar', () => {
  const lista = livres();
  assert.equal(lista[0], '2027-01-05T12:00:00.000Z');
  assert.equal(lista[1], '2027-01-05T12:15:00.000Z');
  assert.equal(lista.at(-1), '2027-01-05T14:00:00.000Z'); // 11h + 60 min = 12h; os 15 min vêm depois
  assert.equal(lista.length, 9);
});

test('grade fixa: só os inícios do tipo que cabem na janela, e os tomados à parte', () => {
  const dia = '2027-01-05';
  const janelas = [{ dia_semana: 2, inicio: '07:00', fim: '21:00', modalidade: 'ambas' }];
  const base = { dia, modalidade: 'presencial', janelas, agora };
  const horas = (lista) => lista.map((i) => Number(i.slice(11, 13)) - 3);
  const ocupados = [{ inicio: localParaMs(dia, '13:00'), fim: localParaMs(dia, '16:00') }]; // primeira consulta com a sala
  const primeira = { ...regras, duracao: 120, intervalo: 60, inicios: ['07:00', '10:00', '13:00', '16:00', '19:00', '20:00'] };
  let g = gradeDoDia({ ...base, ocupados, regras: primeira });
  assert.deepEqual([horas(g.livres), horas(g.ocupados)], [[7, 10, 16, 19], [13]], '19h termina às 21h; 20h não cabe');
  g = gradeDoDia({ ...base, ocupados, regras: { ...primeira, duracao: 60, inicios: ['07:00', '11:00', '13:00', '15:00', '17:00'] } });
  assert.deepEqual([horas(g.livres), horas(g.ocupados)], [[7, 11, 17], [13, 15]]);
});

test('modalidade, dia sem janela e janelas repetidas', () => {
  assert.deepEqual(livres({ janelas: [{ ...manha, modalidade: 'presencial' }] }), []);
  assert.deepEqual(livres({ dia: '2027-01-06' }), []);
  assert.equal(livres({ janelas: [manha, manha] }).length, 9);
});

test('encostar em outra consulta ou bloqueio não é conflito', () => {
  const ocupados = [{ inicio: ms('2027-01-05T13:15:00Z'), fim: ms('2027-01-05T13:45:00Z') }];
  assert.deepEqual(livres({ ocupados }), ['2027-01-05T12:00:00.000Z', '2027-01-05T13:45:00.000Z', '2027-01-05T14:00:00.000Z']);
});

test('antecedência mínima e máxima, com o limite exato valendo', () => {
  const quando = (iso) => livres({ agora: new Date(iso) });
  assert.equal(quando('2027-01-05T00:00:00.000Z')[0], '2027-01-05T12:00:00.000Z');
  assert.equal(quando('2027-01-05T00:00:00.001Z')[0], '2027-01-05T12:15:00.000Z');
  assert.deepEqual(quando('2026-11-06T12:00:00.000Z'), ['2027-01-05T12:00:00.000Z']);
  assert.deepEqual(quando('2026-11-06T11:59:59.999Z'), []);
});

test('prazo de alteração: exatamente 24 h ainda vale', () => {
  assert.equal(dentroDoPrazo('2027-01-05T12:00:00.000Z', agora, 24), true);
  assert.equal(dentroDoPrazo('2027-01-05T11:59:59.999Z', agora, 24), false);
});

test('retorno: seis meses de calendário', () => {
  assert.equal(seisMesesAntes(new Date('2027-08-31T10:00:00Z')).toISOString(), '2027-02-28T10:00:00.000Z');
  assert.equal(podeRetorno(['2026-07-04T12:00:00.000Z'], agora), true);
  assert.equal(podeRetorno(['2026-07-04T11:59:59.000Z'], agora), false);
  assert.equal(podeRetorno(['2027-02-01T12:00:00.000Z'], agora), false);
  assert.equal(podeRetorno([], agora), false);
});
