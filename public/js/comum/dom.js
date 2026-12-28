export const $ = (seletor, raiz = document) => raiz.querySelector(seletor);
export const $$ = (seletor, raiz = document) => [...raiz.querySelectorAll(seletor)];

const PROPRIEDADES = new Set(['value', 'checked', 'open', 'hidden', 'disabled', 'selected', 'noValidate']);

/** Cria elemento sem innerHTML: filho em texto vira nó de texto. */
export function el(tag, atributos = {}, ...filhos) {
  const no = document.createElement(tag);
  no.append(...filhos.flat(Infinity).filter((f) => f !== null && f !== undefined && f !== false && f !== ''));
  for (const [nome, valor] of Object.entries(atributos)) {
    if (valor === undefined || valor === null || valor === false) continue;
    if (typeof valor === 'function') no.addEventListener(nome, valor);
    else if (nome === 'classe') no.className = valor;
    else if (PROPRIEDADES.has(nome)) no[nome] = valor;
    else no.setAttribute(nome, valor === true ? '' : valor);
  }
  return no;
}

const SVG = 'http://www.w3.org/2000/svg';
export function desenho(id, classe = 'icone') {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', classe);
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `/assets/icones.svg#${id}`);
  svg.append(use);
  return svg;
}

const semAcento = (v) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const UTENSILIOS = [
  [/concha/, 'm-concha'], [/escumadeira/, 'm-escumadeira'], [/colher(es)? de (cha|cafe|sobremesa)/, 'm-colher-cha'],
  [/colher/, 'm-colher-sopa'], [/copo/, 'm-copo'], [/xicara|caneca/, 'm-xicara'], [/pegador/, 'm-pegador'],
  [/prato|pires/, 'm-prato'],
  // Estes dois desenhos são de comida, não de utensílio: só valem para o alimento certo.
  [/fatia/, 'm-fatia', /\bpao\b|torrada/], [/unidade/, 'm-unidade', /laranja|tangerina|mexerica|bergamota|limao/],
];
/** O desenho sai da primeira medida conhecida no texto livre da nutricionista. Sem correspondência, talheres. */
export function utensilio(medida, alimento) {
  const id = UTENSILIOS.find(([re, , comida]) => re.test(semAcento(medida ?? '')) && (!comida || comida.test(semAcento(alimento ?? ''))))?.[1];
  return desenho(id ?? 'i-talheres', id ? 'utensilio' : 'utensilio utensilio-vazio');
}

export const movimentoReduzido = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
