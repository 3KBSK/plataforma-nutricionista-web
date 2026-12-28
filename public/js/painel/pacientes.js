import { $, el } from '../comum/dom.js';
import { api } from '../comum/api.js';
import { idade, telefone } from '../comum/formato.js';
import { alerta, campo, carregar, dialogo, dialogoLink, lerCampos, situacao, vazio } from '../comum/ui.js';

const area = $('#area');
const busca = $('#busca');
let pagina = 1;
let relogio;
let pedido = 0;

function listar() {
  const termo = busca.value.trim();
  const meu = ++pedido;
  // O termo não vai para a URL da página: nome de paciente não deve ficar no histórico.
  carregar(area, () => api.get(`/admin/pacientes?${new URLSearchParams({ busca: termo, pagina })}`), ({ itens, total, por_pagina }) => {
    if (meu !== pedido) return;
    $('#total').textContent = total === 1 ? '1 paciente' : `${total} pacientes`;
    if (!itens.length) {
      area.append(vazio(termo ? `Nenhum paciente com “${termo}”.` : 'Nenhum paciente cadastrado ainda.', el('button', { type: 'button', classe: 'botao botao-2', click: cadastrar }, 'Cadastrar paciente')));
      return;
    }
    area.append(el('table', { classe: 'tabela tabela-blocos' },
      el('thead', {}, el('tr', {}, ['Nome', 'Telefone', 'E-mail', 'Idade', 'Conta'].map((t) => el('th', { scope: 'col', classe: t === 'Idade' ? 'n' : undefined }, t)))),
      el('tbody', {}, itens.map((p) => el('tr', {},
        el('td', {}, el('a', { href: `/painel/pacientes/${p.id}` }, p.nome_social || p.nome), p.nome_social && el('div', { classe: 'metadado' }, `Registro: ${p.nome}`)),
        el('td', { classe: 'numeros' }, telefone(p.telefone)), el('td', {}, p.email), el('td', { classe: 'n' }, `${idade(p.nascimento)} anos`),
        el('td', {}, p.situacao !== 'ativa' ? situacao('Desativada', 'i-bloquear') : p.ativado ? situacao('Ativa', 'i-ok') : situacao('Falta criar a senha', 'i-relogio', 'aviso')))))));
    const paginas = Math.ceil(total / por_pagina);
    if (paginas > 1) area.append(el('div', { classe: 'paginas' },
      el('button', { type: 'button', classe: 'botao botao-2', disabled: pagina === 1, click: () => { pagina--; listar(); } }, 'Anterior'), `Página ${pagina} de ${paginas}`,
      el('button', { type: 'button', classe: 'botao botao-2', disabled: pagina === paginas, click: () => { pagina++; listar(); } }, 'Próxima')));
  });
}

async function cadastrar() {
  const novo = await dialogo({ titulo: 'Cadastrar paciente', botao: 'Cadastrar', enviando: 'Cadastrando…', corpo: [
    campo({ nome: 'nome', rotulo: 'Nome completo', required: true }), campo({ nome: 'email', rotulo: 'E-mail', tipo: 'email', required: true }),
    el('div', { classe: 'dupla' }, campo({ nome: 'telefone', rotulo: 'Telefone com DDD', tipo: 'tel', required: true }), campo({ nome: 'nascimento', rotulo: 'Nascimento', tipo: 'date', required: true, min: '1900-01-01' })),
    alerta('info', 'Depois de cadastrar, você recebe um link para a pessoa criar a própria senha.')],
  acao: (form) => api.post('/admin/pacientes', lerCampos(form)) });
  if (!novo) return;
  await dialogoLink('Paciente cadastrado', `Envie este link para ${novo.paciente.nome} criar a senha. Vale por 72 horas e só funciona uma vez.`, novo.link_ativacao);
  location.assign(`/painel/pacientes/${novo.paciente.id}`);
}

$('#cadastrar').addEventListener('click', cadastrar);
busca.addEventListener('input', () => { clearTimeout(relogio); relogio = setTimeout(() => { pagina = 1; listar(); }, 250); });
listar();
