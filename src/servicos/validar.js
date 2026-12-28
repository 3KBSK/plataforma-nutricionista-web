// Validação no limite: cada regra recebe o valor bruto e devolve o valor aceito ou lança Falha.
// Vazio (undefined, null, '') vira null em campo opcional e erro em campo obrigatório.
import { invalido } from './erros.js';

class Falha extends Error {
  constructor(campos) { super('campo inválido'); this.campos = campos; }
}
const falha = (mensagem) => { throw new Falha({ '': mensagem }); };
const vazio = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

const regra = (ler) => {
  const opcional = (v) => (vazio(v) ? null : ler(v));
  opcional.obrigatorio = (v) => (vazio(v) ? falha('Preencha este campo.') : ler(v));
  return opcional;
};

// Controles fora de tabulação e quebra de linha não têm uso legítimo em texto digitado.
export const CONTROLE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export const texto = (max) => regra((v) => {
  if (typeof v !== 'string' || CONTROLE.test(v)) falha('Use texto simples.');
  const limpo = v.trim();
  return limpo.length > max ? falha(`Use até ${max} caracteres.`) : limpo;
});

export const padrao = (re, mensagem) => regra((v) =>
  (typeof v === 'string' && re.test(v.trim()) ? v.trim() : falha(mensagem)));

export const numero = (min, max) => regra((v) =>
  (typeof v === 'number' && v >= min && v <= max ? v : falha(`Informe um número entre ${min} e ${max}.`)));

export const inteiro = (min, max) => regra((v) =>
  (Number.isInteger(v) && v >= min && v <= max ? v : falha(`Informe um número inteiro entre ${min} e ${max}.`)));

export const booleano = regra((v) => (typeof v === 'boolean' ? v : falha('Use verdadeiro ou falso.')));

export const sempreTrue = (mensagem) => (v) => (v === true ? true : falha(mensagem));

export const opcao = (...valores) => regra((v) =>
  (valores.includes(v) ? v : falha('Escolha uma das opções.')));

export const ehDia = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
  && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

export const dia = regra((v) => (ehDia(v) && v >= '1900-01-01' && v <= '2100-12-31' ? v : falha('Informe uma data válida.')));

export const hora = padrao(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use o formato 09:00.');

/** Grade de inícios: "7h, 10:00" vira "07:00 10:00", em ordem e sem repetir. */
export const horasDoDia = regra((v) => {
  const partes = (typeof v === 'string' ? v.trim() : '').split(/[\s,;]+/).filter(Boolean)
    .map((h) => /^([01]?\d|2[0-3])(?:h|:([0-5]\d))$/i.exec(h));
  if (!partes.length || partes.length > 48 || partes.includes(null)) falha('Separe os horários por vírgula, como 07:00, 10:00.');
  return [...new Set(partes.map(([, h, min = '00']) => `${h.padStart(2, '0')}:${min}`))].sort().join(' ');
});

/** Instante ISO UTC, normalizado com milissegundos para comparar como texto no banco. */
export const instante = regra((v) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/.test(v)
    || !ehDia(v.slice(0, 10)) || Number.isNaN(Date.parse(v))) falha('Informe data e hora válidas.');
  return new Date(v).toISOString();
});

/** Usada também pelo cadastro em src/auth/. Recebe o e-mail já sem espaços nas pontas. */
export const ehEmail = (v) => v.length <= 254 && !CONTROLE.test(v)
  && /^[^\s@<>"',;:\\]+@[^\s@<>"',;:\\]+\.[^\s@<>"',;:\\.]{2,}$/.test(v);

export const email = regra((v) => {
  const limpo = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return ehEmail(limpo) ? limpo : falha('Informe um e-mail válido.');
});

/** Com DDD, guardado só com dígitos (o 55 do país é aceito). Mesma regra do cadastro em src/auth/. */
export const telefone = regra((v) => {
  const digitos = typeof v === 'string' && v.length <= 30 ? v.replace(/[\s()+.-]/g, '') : '';
  return /^(55)?[1-9]\d{9,10}$/.test(digitos) ? digitos : falha('Informe o telefone com DDD.');
});

export const urlHttps = (max = 500) => regra((v) => {
  if (typeof v !== 'string' || v.length > max || !URL.canParse(v.trim())) falha('Informe um link que comece com https://.');
  const url = new URL(v.trim());
  return url.protocol === 'https:' && !url.username && !url.password
    ? url.href : falha('Informe um link que comece com https://.');
});

export const lista = (item, max) => regra((v) => {
  if (!Array.isArray(v)) falha('Envie uma lista.');
  if (v.length > max) falha(`Envie até ${max} itens.`);
  const campos = Object.create(null); // sem protótipo: a chave "__proto__" também precisa virar erro
  const saida = v.map((x, i) => tentar(() => item(x), campos, String(i)));
  if (Object.keys(campos).length) throw new Falha(campos);
  return saida;
});

function tentar(fn, campos, nome) {
  try {
    return fn();
  } catch (e) {
    if (!(e instanceof Falha)) throw e;
    for (const [k, m] of Object.entries(e.campos)) campos[k ? `${nome}.${k}` : nome] = m;
    return undefined;
  }
}

/** Objeto com exatamente os campos do esquema. Com `parcial`, só devolve os campos enviados. */
export const objeto = (esquema, { parcial = false } = {}) => regra((v) => {
  if (typeof v !== 'object' || Array.isArray(v)) falha('Envie um objeto.');
  const campos = Object.create(null); // sem protótipo: a chave "__proto__" também precisa virar erro
  for (const chave of Object.keys(v)) {
    if (!Object.hasOwn(esquema, chave)) campos[chave.slice(0, 60)] = 'Campo desconhecido.';
  }
  const saida = {};
  for (const [chave, ler] of Object.entries(esquema)) {
    if (parcial && !Object.hasOwn(v, chave)) continue;
    saida[chave] = tentar(() => ler(Object.hasOwn(v, chave) ? v[chave] : undefined), campos, chave);
  }
  if (Object.keys(campos).length) throw new Falha(campos);
  return saida;
});

/** Ponto de entrada das rotas: valida corpo ou query e lança o 400 do contrato. */
export function validar(valor, esquema, opcoes) {
  try {
    return objeto(esquema, opcoes).obrigatorio(valor ?? {});
  } catch (e) {
    if (e instanceof Falha) throw invalido(e.campos);
    throw e;
  }
}

/** Query chega como texto: aceita só valor único (nada de ?a=1&a=2). */
export const inteiroDaQuery = (min, max, inicial) => (v) => {
  if (v === undefined || v === '') return inicial;
  return typeof v === 'string' && /^\d{1,6}$/.test(v) && Number(v) >= min && Number(v) <= max
    ? Number(v) : falha(`Informe um número entre ${min} e ${max}.`);
};
