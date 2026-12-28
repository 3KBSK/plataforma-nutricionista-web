import { $, desenho, el } from '../comum/dom.js';
import { api } from '../comum/api.js';
import { dataLonga } from '../comum/formato.js';
import { carregar, vazio } from '../comum/ui.js';

const area = $('#area');
carregar(area, async () => {
  const { itens } = await api.get('/paciente/planos');
  return itens.length ? { itens } : { itens, resumo: await api.get('/paciente/resumo') };
}, ({ itens, resumo }) => {
  if (!itens.length) {
    area.append(vazio('Seu plano aparece aqui depois da consulta.', resumo.proxima_consulta
      ? el('a', { classe: 'botao botao-2', href: '/minha-area' }, 'Ver minha consulta') : el('a', { classe: 'botao', href: '/agendar' }, 'Agendar consulta'), 'm-prato'));
    return;
  }
  const atual = itens.find((p) => p.atual);
  const anteriores = itens.filter((p) => p !== atual);
  if (atual) area.append(el('section', { classe: 'folha pendencia' }, el('h2', {}, atual.titulo),
    el('p', { classe: 'secundario' }, `Plano atual, versão ${atual.versao}, de ${dataLonga(atual.publicado_em)}`),
    el('a', { classe: 'botao', href: `/minha-area/planos/${atual.id}` }, desenho('i-refeicao'), 'Abrir plano')));
  if (anteriores.length) area.append(el('section', { classe: 'bloco' }, el('h2', {}, 'Planos anteriores'), el('ul', { classe: 'lista' },
    anteriores.map((p) => el('li', {}, el('div', {}, el('b', {}, p.titulo), el('span', { classe: 'metadado' }, `Versão ${p.versao}, de ${dataLonga(p.publicado_em)}`)),
      el('a', { classe: 'botao botao-3', href: `/minha-area/planos/${p.id}`, 'aria-label': `Abrir ${p.titulo}, versão ${p.versao}` }, 'Abrir'))))));
});
