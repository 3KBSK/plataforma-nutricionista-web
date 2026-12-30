// Perguntas da pré-consulta: a mesma lista monta o formulário e a leitura no painel.
import { el } from './dom.js';
import { numero } from './formato.js';

const longo = (nome, rotulo, extra = {}) => ({ nome, rotulo, tipo: 'textarea', opcional: true, ...extra });
const curto = (nome, rotulo, extra = {}) => ({ nome, rotulo, opcional: true, ...extra });
const REFEICOES = { cafe: 'Café da manhã', lanche_manha: 'Lanche da manhã', almoco: 'Almoço', lanche_tarde: 'Lanche da tarde', jantar: 'Jantar', ceia: 'Ceia' };

export const SECOES = [
  { titulo: 'Objetivo', campos: [
    longo('motivo', 'O que fez você buscar a consulta?', { opcional: false }),
    longo('ja_tentou', 'O que você já tentou?'), longo('expectativa', 'O que espera do acompanhamento?')] },
  { titulo: 'Saúde', campos: [
    { nome: 'condicoes', rotulo: 'Condições com diagnóstico', tipo: 'marcas', ajuda: 'Marque todas que tiver ou “Nenhuma”.', opcoes: { diabetes: 'Diabetes', hipertensao: 'Hipertensão', colesterol: 'Colesterol alto', tireoide: 'Tireoide', renal: 'Doença renal', hepatica: 'Doença no fígado', gastrointestinal: 'Gastrointestinal', outra: 'Outra', nenhuma: 'Nenhuma' } },
    curto('condicoes_outra', 'Qual outra condição?'), longo('cirurgias', 'Cirurgias'), longo('historico_familiar', 'Doenças na família'),
    { nome: 'gestante_amamentando', rotulo: 'Gestante ou amamentando?', tipo: 'escolha', opcoes: { sim: 'Sim', nao: 'Não', nao_se_aplica: 'Não se aplica' } },
    longo('remedios', 'Remédios em uso', { opcional: false, ajuda: 'Se não houver, escreva “nenhum”.' }), longo('suplementos', 'Suplementos'),
    longo('alergias', 'Alergias', { opcional: false, ajuda: 'Se não houver, escreva “nenhuma”.' }),
    longo('intolerancias', 'Intolerâncias', { opcional: false, ajuda: 'Se não houver, escreva “nenhuma”.' })] },
  { titulo: 'Relação com a comida', apoio: 'Responda só o que se sentir confortável.', campos: [
    { nome: 'transtorno_alimentar', rotulo: 'Já teve ou suspeita de transtorno alimentar?', tipo: 'escolha', opcional: true, opcoes: { sim: 'Sim', nao: 'Não', prefiro_conversar: 'Prefiro conversar na consulta' } },
    longo('transtorno_comentario', 'Quer contar algo sobre isso?')] },
  { titulo: 'Medidas', apoio: 'Tudo aqui é opcional e fica registrado como informado por você.', campos: [
    { nome: 'peso_kg', rotulo: 'Peso', tipo: 'numero', unidade: 'kg', opcional: true }, { nome: 'altura_cm', rotulo: 'Altura', tipo: 'numero', unidade: 'cm', opcional: true, ajuda: 'Em centímetros. Quem mede 1,58 m escreve 158.' },
    curto('mudanca_peso', 'Seu peso mudou nos últimos 6 meses?')] },
  { titulo: 'Rotina', campos: [
    curto('acorda', 'Que horas acorda?'), curto('dorme', 'Que horas dorme?'),
    { nome: 'sono', rotulo: 'Qualidade do sono', tipo: 'escolha', opcional: true, opcoes: { boa: 'Boa', regular: 'Regular', ruim: 'Ruim' } },
    curto('trabalho', 'Trabalho ou estudo'), curto('atividade_fisica', 'Atividade física', { ajuda: 'Qual, quantas vezes por semana e por quanto tempo.' }),
    curto('agua', 'Água por dia'), curto('intestino', 'Como funciona o intestino?'), curto('alcool', 'Bebida alcoólica'), curto('tabaco', 'Cigarro ou similar')] },
  { titulo: 'Alimentação', campos: [
    { nome: 'padrao_alimentar', rotulo: 'Padrão alimentar', tipo: 'escolha', opcional: true, opcoes: { onivora: 'Como de tudo', vegetariana: 'Vegetariana', vegana: 'Vegana', outro: 'Outro' } },
    { nome: 'refeicoes_dia', rotulo: 'Quantas refeições faz por dia?', tipo: 'numero', opcional: true },
    { nome: 'ontem', rotulo: 'O que você comeu ontem?', tipo: 'grupo', ajuda: 'Preencha ao menos uma refeição. Vale do jeito que lembrar.',
      campos: Object.entries(REFEICOES).map(([nome, rotulo]) => ({ nome, rotulo, tipo: 'textarea', rows: 2 })) },
    longo('gosta', 'Do que você gosta?'), longo('nao_gosta', 'Do que não gosta?'), curto('quem_cozinha', 'Quem cozinha em casa?'),
    { nome: 'refeicoes_fora', rotulo: 'Refeições fora de casa por semana', tipo: 'numero', opcional: true },
    longo('restricoes', 'Orçamento ou restrição religiosa ou cultural')] },
  { titulo: 'Exames', campos: [longo('exames', 'Resultados que quer informar', { rows: 6, ajuda: 'Escreva nome, valor e data. Leve os originais à consulta.' })] },
];

export const respondido = (v) => (Array.isArray(v) ? v.length > 0 : v && typeof v === 'object' ? Object.values(v).some(respondido) : v !== null && v !== undefined && v !== '');

function escrito(c, v) {
  if (c.tipo === 'marcas') return v.map((x) => c.opcoes[x] ?? x).join(', ');
  if (c.tipo === 'escolha') return c.opcoes[v] ?? v;
  if (c.tipo === 'grupo') return c.campos.filter((s) => v[s.nome]).map((s) => `${s.rotulo}: ${v[s.nome]}`).join('\n');
  return typeof v === 'number' ? `${numero(v)}${c.unidade ? ` ${c.unidade}` : ''}` : v;
}

export const respostasEscritas = (respostas, titulo = 'h2') => el('div', { classe: 'respostas' },
  SECOES.map((s) => [s, s.campos.filter((c) => respondido(respostas[c.nome]))]).filter(([, campos]) => campos.length)
    .map(([s, campos]) => el('section', {}, el(titulo, {}, s.titulo), el('dl', { classe: 'ficha' },
      campos.map((c) => el('div', {}, el('dt', {}, c.rotulo), el('dd', {}, escrito(c, respostas[c.nome]))))))));
