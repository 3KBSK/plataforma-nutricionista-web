import { $, $$, desenho, el } from '../comum/dom.js';
import { api, sessao } from '../comum/api.js';
import { dataLonga, hora } from '../comum/formato.js';
import { criarRascunho } from '../comum/rascunho.js';
import { alerta, campo, carregar, lerCampos, limparErros, mostrarErros, ocupar, situacao } from '../comum/ui.js';
import { SECOES, respondido, respostasEscritas } from '../comum/pre-consulta.js';

const falta = (campo) => (campo === 'ontem' ? 'Conte ao menos uma refeição de ontem.' : 'Preencha este campo.');
const OBRIGATORIAS = ['motivo', 'condicoes', 'gestante_amamentando', 'remedios', 'alergias', 'intolerancias', 'ontem'];
const area = $('#area');
const nome = $('.marca b').textContent;
// Só o número da parte fica no navegador, por pessoa. As respostas moram no servidor.
const PARTE = `pre-parte-${(await sessao)?.id}`;
carregar(area, () => api.get('/paciente/pre-consulta'), (d) => (d.situacao === 'enviada' ? leitura(d) : formulario(d)));

function leitura({ respostas, enviada_em }) {
  area.append(el('div', { classe: 'bloco' },
    alerta('sucesso', el('p', {}, `Enviada em ${dataLonga(enviada_em)}, às ${hora(enviada_em)}. A nutricionista vai ler antes da consulta.`)),
    el('p', { classe: 'secundario' }, 'Precisa mudar algo? Peça ao consultório para reabrir.')),
  el('div', { classe: 'bloco' }, respostasEscritas(respostas)));
}

function formulario({ situacao: inicial, respostas }) {
  const total = SECOES.length + 1; // a última é o consentimento
  let atual = 0;
  let avisada = -1; // parte em que a pessoa já viu o que falta

  const salvo = el('p', { classe: 'metadado', role: 'status' }, 'Suas respostas são salvas enquanto você preenche.');
  const consentimento = campo({ nome: 'consentimento_saude', tipo: 'caixa', rotulo: `Autorizo ${nome} a usar os dados de saúde que informei para meu atendimento nutricional.` });
  const secoes = [
    ...SECOES.map((s) => el('section', { classe: 'pre-secao', tabindex: '-1' }, el('h2', {}, s.titulo), s.apoio && el('p', { classe: 'secundario' }, s.apoio),
      s.campos.map((c) => campo({ ...c, valor: respostas[c.nome] })))),
    el('section', { classe: 'pre-secao', tabindex: '-1' }, el('h2', {}, 'Consentimento'),
      el('p', {}, 'Dados de saúde são sensíveis e só são usados com a sua autorização. Veja como em ', el('a', { href: '/privacidade', target: '_blank' }, 'Privacidade'), '.'), consentimento),
  ];
  const corpo = el('div', {}, secoes);
  const voltar = el('button', { type: 'button', classe: 'botao botao-2', click: () => ir(atual - 1) }, 'Anterior');
  const seguir = el('button', { type: 'button', classe: 'botao', click: avancar }, 'Salvar e continuar');
  const indice = el('ol', { classe: 'indice' });
  const resumoIndice = el('span');
  const caixaIndice = el('details', { classe: 'indice-caixa' }, el('summary', {}, resumoIndice, desenho('i-baixo')), indice);
  const largo = matchMedia('(min-width: 1024px)');
  const abrirNoLargo = () => { caixaIndice.open = largo.matches; };
  largo.addEventListener('change', abrirNoLargo);
  abrirNoLargo();
  const erros = el('div');
  area.append(inicial === 'reaberta' && el('div', { classe: 'bloco' }, alerta('aviso', 'A nutricionista reabriu a pré-consulta. Revise e envie de novo.')) || '',
    el('div', { classe: 'pre' }, caixaIndice, el('div', {}, erros, corpo, el('div', { classe: 'pre-pe' }, salvo, el('div', { classe: 'acoes' }, voltar, seguir)))));

  const ler = () => { const { consentimento_saude, ...r } = lerCampos(corpo); return r; };
  const faltam = (i, r) => (SECOES[i] ? SECOES[i].campos.filter((c) => OBRIGATORIAS.includes(c.nome) && !respondido(r[c.nome])).length : consentimento.ler() ? 0 : 1);

  function desenharIndice() {
    const r = ler();
    resumoIndice.textContent = `Parte ${atual + 1} de ${total}: ${$('h2', secoes[atual]).textContent}`;
    const foco = indice.contains(document.activeElement);
    indice.replaceChildren(...secoes.map((s, i) => {
      const falta = faltam(i, r);
      const temAlgo = SECOES[i] ? SECOES[i].campos.some((c) => respondido(r[c.nome])) : consentimento.ler();
      const opcional = SECOES[i] && !SECOES[i].campos.some((c) => OBRIGATORIAS.includes(c.nome));
      return el('li', {}, el('button', { type: 'button', 'aria-current': i === atual ? 'step' : undefined, click: () => { ir(i); caixaIndice.open = largo.matches; } }, $('h2', s).textContent,
        falta && temAlgo ? situacao(falta === 1 ? 'Falta 1' : `Faltam ${falta}`, 'i-relogio', 'aviso')
          : temAlgo ? situacao('Pronta', 'i-ok', 'ok') : opcional && el('span', { classe: 'metadado' }, 'Opcional')));
    }));
    if (foco) $('[aria-current]', indice).focus();
  }

  function mostrar(i) {
    atual = i;
    secoes.forEach((s, n) => { s.hidden = n !== i; });
    voltar.hidden = i === 0;
    avisada = -1;
    nomearSeguir();
    localStorage.setItem(PARTE, i);
    desenharIndice();
  }
  const nomearSeguir = () => { seguir.textContent = atual === total - 1 ? 'Enviar pré-consulta' : avisada === atual ? 'Continuar mesmo assim' : 'Salvar e continuar'; };
  function abrir(i) {
    rascunho.salvar();
    mostrar(i);
    secoes[i].focus({ preventScroll: true });
    area.scrollIntoView({ block: 'start' });
  }
  /** Cada parte entra no histórico: o voltar do navegador anda entre elas. */
  function ir(i) {
    if (i !== atual) history.pushState({ parte: i }, '');
    abrir(i);
  }
  addEventListener('popstate', (e) => {
    if (!corpo.isConnected) { location.replace('/minha-area'); return; } // já enviada
    abrir(e.state?.parte ?? 0);
  });

  const comErro = (raiz) => $$('[data-campo]:has(> .erro-campo)', raiz);
  const rascunho = criarRascunho({
    ler: () => ({ respostas: ler() }), estado: salvo, final: ' Só você vê até enviar.',
    gravar: (dados) => api.put('/paciente/pre-consulta', dados),
    aoRecusar: (erro) => apontar(erro, { focar: false }),
    aoSalvar: () => comErro(corpo).filter((c) => !OBRIGATORIAS.includes(c.dataset.campo)).forEach((c) => limparErros(c)),
  });

  function apontar(erro, { focar = true } = {}) {
    if (!erro.codigo) console.error(erro);
    if (!erro.campos) { mostrarErros(erros, {}, { mensagem: erro.message }); return; }
    const campos = Object.fromEntries(Object.entries(erro.campos).map(([c, m]) => [c.replace(/^respostas\./, '').replace(/^ontem\./, ''), m]));
    const daParte = (s) => Object.fromEntries(Object.entries(campos).filter(([c]) => $$('[data-campo]', s).some((x) => x.dataset.campo === c)));
    const partes = secoes.filter((s) => Object.keys(daParte(s)).length);
    if (!partes.length) { mostrarErros(erros, campos, { mensagem: erro.message, focar }); return; }
    if (focar) ir(secoes.indexOf(partes[0]));
    partes.toReversed().forEach((s) => mostrarErros(s, daParte(s), { mensagem: erro.message, focar: focar && s === partes[0] }));
  }

  /** O que falta ou não serve nesta parte: mostra uma vez e, se a pessoa insistir, deixa seguir. */
  async function conferirParte() {
    await rascunho.salvar();
    const secao = secoes[atual];
    const r = ler();
    const campos = Object.fromEntries(SECOES[atual].campos.filter((c) => OBRIGATORIAS.includes(c.nome) && !respondido(r[c.nome])).map((c) => [c.nome, falta(c.nome)]));
    comErro(secao).filter((c) => respondido(c.ler())).forEach((c) => { campos[c.dataset.campo] = $('.erro-campo', c).textContent; });
    if (!Object.keys(campos).length || avisada === atual) return true;
    avisada = atual;
    mostrarErros(secao, campos);
    return false;
  }

  async function avancar() {
    if (atual < total - 1) {
      if (await ocupar(seguir, 'Salvando…', conferirParte)) ir(atual + 1);
      nomearSeguir();
      return;
    }
    await ocupar(seguir, 'Enviando…', async () => {
      await rascunho.parar();
      limparErros(area);
      const respostasAgora = ler();
      const campos = {};
      SECOES.forEach((s) => s.campos.forEach((c) => {
        if (OBRIGATORIAS.includes(c.nome) && !respondido(respostasAgora[c.nome])) campos[c.nome] = falta(c.nome);
      }));
      if (Object.keys(campos).length) { apontar({ codigo: 'faltam', campos }); return; }
      if (!consentimento.ler()) { apontar({ codigo: 'faltam', campos: { consentimento_saude: 'Marque a autorização para enviar.' } }); return; }
      try {
        const enviada = await api.post('/paciente/pre-consulta/enviar', { respostas: respostasAgora, consentimento_saude: true });
        rascunho.encerrar();
        localStorage.removeItem(PARTE);
        area.replaceChildren();
        leitura(enviada);
        scrollTo(0, 0);
        $('#conteudo').focus();
      } catch (erro) { apontar(erro); }
    });
    if (!seguir.isConnected) return;
    rascunho.seguir();
    nomearSeguir();
  }

  corpo.addEventListener('input', (e) => {
    if (e.target.value === 'nenhuma' && e.target.checked) $$('input[type="checkbox"]:checked', e.target.closest('fieldset')).forEach((c) => { if (c !== e.target) c.checked = false; });
    else if (e.target.closest('[data-campo="condicoes"]')) { const nenhuma = $('input[value="nenhuma"]', e.target.closest('fieldset')); if (nenhuma) nenhuma.checked = false; }
    if (consentimento.contains(e.target)) { desenharIndice(); return; } // só vale no envio
    avisada = -1;
    nomearSeguir();
    rascunho.mudou();
  });
  corpo.addEventListener('change', desenharIndice);

  // Onde parou: a parte guardada ou, em outro aparelho, a última com resposta. Reaberta começa do início, para revisar.
  const comResposta = SECOES.findLastIndex((s) => s.campos.some((c) => respondido(respostas[c.nome])));
  const parou = history.state?.parte ?? (inicial === 'rascunho' ? Number(localStorage.getItem(PARTE) ?? comResposta) : 0);
  mostrar(Math.min(Math.max(parou || 0, 0), total - 1));
  history.replaceState({ parte: atual }, '');
  if (atual > 0) salvo.textContent = `Você parou na parte ${atual + 1}, ${$('h2', secoes[atual]).textContent}. Suas respostas são salvas enquanto você preenche.`;
}
