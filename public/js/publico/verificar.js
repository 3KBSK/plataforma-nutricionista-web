import { $, el } from '../comum/dom.js';
import { api } from '../comum/api.js';
import { dataLonga } from '../comum/formato.js';
import { alerta, aoEnviar } from '../comum/ui.js';

const form = $('#form-verificar');
const resultado = $('#resultado');
aoEnviar(form, { enviando: 'Conferindo…', acao: async () => {
  resultado.replaceChildren();
  const d = await api.get(`/verificar?${new URLSearchParams({ codigo: form.codigo.value })}`);
  resultado.replaceChildren(d.valido
    ? el('div', { classe: 'folha' }, alerta('sucesso', 'Documento autêntico'), el('dl', { classe: 'ficha' },
      [['Documento', `Plano alimentar, versão ${d.versao}`], ['Publicado em', dataLonga(d.publicado_em)], ['Nutricionista', d.nome_profissional], ['Registro', d.crn]]
        .map(([t, v]) => el('div', {}, el('dt', {}, t), el('dd', {}, v)))))
    : alerta('erro', 'Nenhum documento com este código. Confira se digitou as 16 letras e números.'));
} });
