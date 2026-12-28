import { $ } from '../comum/dom.js';
import { api } from '../comum/api.js';
import { destino } from '../comum/acesso.js';
import { aoEnviar } from '../comum/ui.js';

const form = $('#form-conta');
aoEnviar(form, { enviando: 'Criando conta…', resumo: true, acao: async () => {
  const { aceite_privacidade, aceita_comunicacoes } = form.elements;
  const corpo = Object.fromEntries(['nome', 'nome_social', 'email', 'telefone', 'nascimento', 'senha'].map((c) => [c, form.elements[c].value]));
  if (!corpo.nome_social) delete corpo.nome_social;
  await api.post('/auth/criar-conta', { ...corpo, aceite_privacidade: aceite_privacidade.checked, aceita_comunicacoes: aceita_comunicacoes.checked });
  location.assign(destino('paciente'));
} });
