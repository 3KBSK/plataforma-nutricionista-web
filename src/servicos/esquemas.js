// Formato aceito nos registros de saúde: pré-consulta, evolução e plano.
import {
  booleano, dia, hora, inteiro, lista, numero, objeto, opcao, texto,
} from './validar.js';
import { invalido } from './erros.js';

const CURTO = 200;
const LONGO = 3000;
const PRONTUARIO = 10_000;

export const PRE_CONSULTA = {
  motivo: texto(LONGO), ja_tentou: texto(LONGO), expectativa: texto(LONGO),
  condicoes: lista(opcao('diabetes', 'hipertensao', 'colesterol', 'tireoide', 'renal', 'hepatica',
    'gastrointestinal', 'outra', 'nenhuma').obrigatorio, 9),
  condicoes_outra: texto(500), cirurgias: texto(LONGO), historico_familiar: texto(LONGO),
  gestante_amamentando: opcao('sim', 'nao', 'nao_se_aplica'),
  remedios: texto(LONGO), suplementos: texto(LONGO), alergias: texto(LONGO), intolerancias: texto(LONGO),
  transtorno_alimentar: opcao('sim', 'nao', 'prefiro_conversar'), transtorno_comentario: texto(LONGO),
  peso_kg: numero(20, 500), altura_cm: numero(80, 250), mudanca_peso: texto(500),
  acorda: texto(CURTO), dorme: texto(CURTO), sono: opcao('boa', 'regular', 'ruim'),
  trabalho: texto(500), atividade_fisica: texto(500), agua: texto(CURTO), intestino: texto(500),
  alcool: texto(500), tabaco: texto(500),
  padrao_alimentar: opcao('onivora', 'vegetariana', 'vegana', 'outro'), refeicoes_dia: inteiro(1, 20),
  ontem: objeto({
    cafe: texto(1000), lanche_manha: texto(1000), almoco: texto(1000),
    lanche_tarde: texto(1000), jantar: texto(1000), ceia: texto(1000),
  }),
  gosta: texto(1000), nao_gosta: texto(1000), quem_cozinha: texto(CURTO), refeicoes_fora: inteiro(0, 50),
  restricoes: texto(1000), exames: texto(LONGO),
};
const OBRIGATORIOS_PRE = ['motivo', 'condicoes', 'gestante_amamentando', 'remedios', 'alergias', 'intolerancias'];

/** Só ao enviar: rascunho aceita qualquer campo vazio. */
export function exigirPreConsultaCompleta(respostas) {
  const campos = {};
  for (const c of OBRIGATORIOS_PRE) {
    if (!respostas[c]?.length) campos[`respostas.${c}`] = 'Preencha este campo.';
  }
  if (respostas.condicoes?.includes('nenhuma') && respostas.condicoes.length > 1) {
    campos['respostas.condicoes'] = 'Marque "nenhuma" sozinha ou só as condições.';
  }
  if (!Object.values(respostas.ontem ?? {}).some(Boolean)) {
    campos['respostas.ontem'] = 'Conte ao menos uma refeição de ontem.';
  }
  if (Object.keys(campos).length) throw invalido(campos);
}

export const EVOLUCAO = {
  tipo: opcao('primeira', 'retorno'), consulta_id: inteiro(1, Number.MAX_SAFE_INTEGER),
  modalidade: opcao('presencial', 'online'), relato: texto(PRONTUARIO), triagem: texto(LONGO),
  peso_kg: numero(20, 500), altura_cm: numero(80, 250), cintura_cm: numero(30, 300), quadril_cm: numero(30, 300),
  gordura_pct: numero(1, 80), gordura_metodo: texto(CURTO), origem_medidas: opcao('aferida', 'autorreferida'),
  exame_fisico: texto(PRONTUARIO),
  exames: lista(objeto({
    nome: texto(CURTO).obrigatorio, valor: texto(CURTO).obrigatorio, unidade: texto(50), data: dia,
  }).obrigatorio, 100),
  diagnostico: texto(PRONTUARIO), conduta: texto(PRONTUARIO),
  metas: lista(objeto({
    texto: texto(500).obrigatorio, situacao: opcao('aberta', 'cumprida', 'revista').obrigatorio,
  }).obrigatorio, 50),
  proximo_retorno: dia, encerramento: opcao('alta', 'abandono', 'obito'), anotacao_privada: texto(PRONTUARIO),
};

export function exigirEvolucaoCompleta(evolucao) {
  const campos = {};
  for (const c of ['tipo', 'relato', 'diagnostico', 'conduta']) {
    if (!evolucao[c]) campos[c] = 'Preencha antes de finalizar.';
  }
  if (Object.keys(campos).length) throw invalido(campos);
}

export const PLANO = {
  titulo: texto(CURTO).obrigatorio, vigencia_inicio: dia, vigencia_fim: dia,
  objetivo: texto(LONGO), orientacoes: texto(PRONTUARIO), meta_agua_ml: inteiro(0, 20_000),
  energia_kcal: numero(0, 20_000), proteina_g: numero(0, 2000), carboidrato_g: numero(0, 3000),
  gordura_g: numero(0, 2000), fibra_g: numero(0, 500), consistencia: texto(CURTO),
  ocultar_valores: booleano, evolucao_id: inteiro(1, Number.MAX_SAFE_INTEGER),
  refeicoes: lista(objeto({
    nome: texto(CURTO).obrigatorio, horario: hora, observacao: texto(1000),
    itens: lista(objeto({
      alimento: texto(CURTO).obrigatorio, medida_caseira: texto(CURTO), quantidade: numero(0.1, 10_000),
      unidade: opcao('g', 'ml'), substituicoes: texto(1000),
    }).obrigatorio, 60),
  }).obrigatorio, 20),
};

export function exigirPlanoPublicavel(plano) {
  const campos = {};
  if (!plano.refeicoes?.length) campos.refeicoes = 'Inclua ao menos uma refeição.';
  plano.refeicoes.forEach((r, i) => {
    if (!r.itens?.length) campos[`refeicoes.${i}.itens`] = 'Inclua ao menos um alimento.';
  });
  if (Object.keys(campos).length) throw invalido(campos, 'Complete o plano antes de publicar.');
}

export function conferirPlano({ vigencia_inicio: a, vigencia_fim: b, refeicoes = [] }) {
  const campos = {};
  if (a && b && b < a) campos.vigencia_fim = 'O fim da vigência vem depois do início.';
  refeicoes.forEach((r, i) => r.itens?.forEach((item, j) => {
    if ((item.quantidade === null) !== (item.unidade === null)) {
      campos[`refeicoes.${i}.itens.${j}.unidade`] = 'Informe quantidade e unidade juntas.';
    }
  }));
  if (Object.keys(campos).length) throw invalido(campos);
}
