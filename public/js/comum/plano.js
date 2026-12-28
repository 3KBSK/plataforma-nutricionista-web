import { desenho, el, utensilio } from './dom.js';
import { dataCurta, dataLonga, numero } from './formato.js';

const linhaDeMedida = (item) => el('li', { classe: 'medida' }, utensilio(item.medida_caseira, item.alimento),
  el('div', {}, el('strong', {}, item.medida_caseira || item.alimento || 'Alimento sem nome'), item.medida_caseira && el('span', { classe: 'medida-alimento' }, item.alimento)),
  typeof item.quantidade === 'number' && el('span', { classe: 'medida-peso' }, `${numero(item.quantidade)} ${item.unidade ?? ''}`),
  item.substituicoes && el('details', {}, el('summary', {}, desenho('i-trocar'), 'Pode trocar por'), el('p', {}, item.substituicoes)));

export const refeicao = (r, titulo = 'h2') => el('section', { classe: 'refeicao' },
  el('p', { classe: 'refeicao-hora' }, r.horario),
  el('div', {}, el(titulo, {}, r.nome || 'Refeição sem nome'), r.observacao && el('p', { classe: 'refeicao-obs linhas' }, r.observacao),
    el('ul', { classe: 'medidas' }, r.itens.map(linhaDeMedida))));

const VALORES = [['energia_kcal', 'Energia', 'kcal'], ['proteina_g', 'Proteína', 'g'], ['carboidrato_g', 'Carboidrato', 'g'], ['gordura_g', 'Gordura', 'g'], ['fibra_g', 'Fibra', 'g']];

/** Corpo do plano como o paciente vê. */
export function corpoDoPlano(plano, titulo = 'h2') {
  const nota = (nome, texto) => texto && el('div', {}, el(titulo, {}, nome), el('p', { classe: 'linhas' }, texto));
  const valores = plano.ocultar_valores ? [] : VALORES.filter(([c]) => typeof plano[c] === 'number');
  const notas = [nota('Objetivo', plano.objetivo), nota('Orientações', plano.orientacoes), nota('Consistência', plano.consistencia),
    typeof plano.meta_agua_ml === 'number' && nota('Água no dia', `${numero(plano.meta_agua_ml)} ml`),
    valores.length > 0 && el('div', { classe: 'plano-valores numeros' }, valores.map(([c, n, u]) => el('p', {}, `${n}: ${numero(plano[c])} ${u}`)))].filter(Boolean);
  return [notas.length > 0 && el('div', { classe: 'plano-notas' }, notas), plano.refeicoes.map((r) => refeicao(r, titulo))].flat().filter(Boolean);
}

export const linhaDaVersao = (plano) => [`Versão ${plano.versao}, publicada em ${dataLonga(plano.publicado_em)}`,
  plano.vigencia_inicio && `vale a partir de ${dataCurta(plano.vigencia_inicio)}`, plano.vigencia_fim && `até ${dataCurta(plano.vigencia_fim)}`].filter(Boolean).join(', ');
