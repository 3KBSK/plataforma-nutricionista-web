import { $, $$, desenho, el } from '../comum/dom.js';
import { api } from '../comum/api.js';
import { dataLonga, hora } from '../comum/formato.js';
import { alerta, aviso, botaoDeAcao, carregar, situacao } from '../comum/ui.js';
import { corpoDoPlano, linhaDaVersao } from '../comum/plano.js';

const area = $('#area');
const caminho = `/paciente/planos/${location.pathname.split('/').filter(Boolean).at(-1)}`;

carregar(area, () => api.get(caminho), desenhar);

function desenhar(plano) {
  document.title = `${plano.titulo} | Meu plano`;
  $('#pe-codigo').textContent = `Código do documento: ${plano.codigo}. Confira em ${location.host}/verificar`;
  const recebido = (p) => situacao(`Recebido em ${dataLonga(p.recebido_em)}, às ${hora(p.recebido_em)}`, 'i-ok', 'ok');
  const confirmar = plano.recebido_em ? recebido(plano) : botaoDeAcao('', 'Recebi o plano', 'Registrando…', async () => {
    const novo = await api.post(`${caminho}/recebido`);
    aviso('Recebimento registrado');
    // ocupar() ainda devolve o texto ao botão: a troca vem depois
    setTimeout(() => confirmar.replaceWith(recebido(novo)));
  });
  area.append(
    el('header', { classe: 'plano-topo' }, el('h1', {}, plano.titulo),
      el('p', { classe: 'secundario' }, linhaDaVersao(plano)), el('p', { classe: 'so-impresso' }, `Paciente: ${plano.paciente.nome}`),
      plano.situacao === 'substituido' && alerta('aviso', el('p', { classe: 'so-tela' }, 'Este plano foi substituído por um mais novo. '), el('a', { href: '/minha-area/planos' }, 'Ver plano atual')),
      el('div', { classe: 'acoes so-tela' }, confirmar, el('button', { type: 'button', classe: 'botao botao-2', click: () => print() }, desenho('i-imprimir'), 'Imprimir'))),
    el('div', { classe: 'folha' }, corpoDoPlano(plano)),
    el('p', { classe: 'metadado so-tela plano-pe' }, 'Código do documento: ', el('strong', {}, plano.codigo), '. Qualquer pessoa pode ', el('a', { href: '/verificar' }, 'conferir a autoria'), '.'));
}

// No papel não dá para abrir as trocas: abre todas para imprimir e devolve como estavam.
let fechadas = [];
addEventListener('beforeprint', () => { fechadas = $$('details:not([open])', area); fechadas.forEach((d) => { d.open = true; }); });
addEventListener('afterprint', () => fechadas.forEach((d) => { d.open = false; }));
