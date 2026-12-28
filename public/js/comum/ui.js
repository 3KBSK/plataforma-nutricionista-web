import { $, $$, desenho, el } from './dom.js';
import { deslizante } from './deslizante.js';
import { lerNumero } from './formato.js';
import { ErroApi, conferirPessoa, outraPessoa } from './api.js';

let sequencia = 0;

// ---------------------------------------------------------------- avisos e estados

export const situacao = (texto, icone, tom = '') =>
  el('span', { classe: `situacao${tom ? ` situacao-${tom}` : ''}` }, desenho(icone), texto);

export const alerta = (tom, ...conteudo) => el('div', { classe: `alerta alerta-${tom}`, role: tom === 'erro' ? 'alert' : undefined },
  desenho({ erro: 'i-erro', aviso: 'i-aviso', sucesso: 'i-ok-circulo' }[tom] ?? 'i-info'), el('div', {}, ...conteudo));

/** Aviso passageiro. Some em 6 s (10 s com ação), mas espera enquanto há foco ou ponteiro em cima. */
export function aviso(texto, acao) {
  let caixa = $('.avisos');
  if (!caixa) document.body.append(caixa = el('div', { classe: 'avisos', role: 'status' }));
  const item = el('div', { classe: 'aviso revelar' }, texto);
  let relogio;
  const sair = () => { clearTimeout(relogio); item.remove(); };
  const contar = () => { clearTimeout(relogio); relogio = setTimeout(sair, acao ? 10_000 : 6000); };
  if (acao) item.append(el('button', { type: 'button', click: () => { sair(); acao.fazer(); } }, acao.texto));
  item.addEventListener('pointerenter', () => clearTimeout(relogio));
  item.addEventListener('focusin', () => clearTimeout(relogio));
  item.addEventListener('pointerleave', contar);
  item.addEventListener('focusout', contar);
  caixa.append(item);
  contar();
}

/** Endereço do consultório, vindo do modelo da página. Nada, se não estiver configurado. */
export const localDaConsulta = () => $('#modelo-local')?.content.cloneNode(true);

export const vazio = (texto, acao, medida) =>
  el('div', { classe: 'estado' }, medida && desenho(medida, 'utensilio utensilio-vazio'), el('p', {}, texto), acao);

/** Busca dados e desenha em `alvo`, cobrindo espera e falha com nova tentativa. */
export async function carregar(alvo, buscar, desenhar) {
  alvo.setAttribute('aria-busy', 'true');
  const espera = setTimeout(() => alvo.replaceChildren(el('p', { classe: 'estado', role: 'status' }, 'Carregando…')), 200);
  try {
    const dados = await buscar();
    clearTimeout(espera);
    alvo.replaceChildren();
    await desenhar(dados);
  } catch (erro) {
    clearTimeout(espera);
    if (!erro.codigo) console.error(erro);
    alvo.replaceChildren(el('div', { classe: 'estado' },
      alerta('erro', erro.codigo ? erro.message : 'Não foi possível mostrar esta parte da página.'),
      erro.status !== 404 && el('button', { type: 'button', classe: 'botao botao-2', click: () => carregar(alvo, buscar, desenhar) }, 'Tentar de novo')));
  } finally {
    alvo.removeAttribute('aria-busy');
  }
}

/** Troca o texto do botão enquanto a ação corre e ignora novos cliques. */
export async function ocupar(botao, texto, acao) {
  if (botao.getAttribute('aria-disabled') === 'true') return undefined;
  const conteudo = [...botao.childNodes];
  botao.style.minWidth = `min(100%, ${botao.offsetWidth}px)`;
  botao.setAttribute('aria-disabled', 'true');
  botao.replaceChildren(texto);
  try {
    return await acao();
  } finally {
    botao.replaceChildren(...conteudo);
    botao.removeAttribute('aria-disabled');
    botao.style.minWidth = '';
  }
}

/** Botão de ação solta: a falha vira diálogo com a mensagem do servidor. */
export const botaoDeAcao = (classe, conteudo, ocupado, acao) => el('button', {
  type: 'button', classe: `botao ${classe}`,
  click: async (e) => {
    try { await ocupar(e.currentTarget, ocupado, acao); } catch (erro) { falhou(erro); }
  },
}, conteudo);

export function falhou(erro) {
  if (!erro.codigo) console.error(erro);
  return dialogo({ titulo: 'Não foi possível concluir', voltar: 'Fechar',
    corpo: [alerta('erro', erro.codigo ? erro.message : 'Tente de novo.', Object.values(erro.campos ?? {}).map((t) => el('p', {}, t)))] });
}

// ---------------------------------------------------------------- campos

const ENTRADAS = {
  numero: { type: 'text', inputmode: 'decimal' }, inteiro: { type: 'text', inputmode: 'numeric' }, tel: { type: 'tel' },
  email: { type: 'email', spellcheck: 'false' }, url: { type: 'url', spellcheck: 'false' }, date: { type: 'date' }, time: { type: 'time' },
};

/**
 * Campo com rótulo, ajuda e leitura. `caixa.ler()` devolve o valor no formato da API (vazio é null).
 * tipo: text, textarea, numero, inteiro, tel, email, url, date, time, select, escolha (rádio), marcas (caixas), caixa, grupo.
 */
export function campo({ nome, rotulo, tipo = 'text', ajuda, opcoes, valor, unidade, opcional, campos, ...extras }) {
  const id = `f${++sequencia}`;
  const titulo = rotulo + (opcional ? ' (opcional)' : '');
  const dica = ajuda && el('p', { classe: 'ajuda', id: `${id}-ajuda` }, ajuda);
  const ligado = ajuda ? `${id}-ajuda` : undefined;
  let caixa;

  if (tipo === 'grupo') {
    const partes = campos.map((c) => campo({ ...c, valor: valor?.[c.nome] }));
    caixa = el('fieldset', { classe: 'campo', 'aria-describedby': ligado }, el('legend', {}, titulo), dica, partes);
    caixa.ler = () => Object.fromEntries(partes.map((p) => [p.dataset.campo, p.ler()]));
  } else if (tipo === 'escolha' || tipo === 'marcas') {
    const marcado = (v) => (tipo === 'marcas' ? valor?.includes(v) : valor === v);
    caixa = el('fieldset', { classe: 'campo', 'aria-describedby': ligado }, el('legend', {}, titulo), dica,
      el('div', { classe: 'opcoes-linha' }, Object.entries(opcoes).map(([v, texto]) => el('label', { classe: 'opcao' },
        el('input', { type: tipo === 'marcas' ? 'checkbox' : 'radio', name: id, value: v, checked: Boolean(marcado(v)) }), el('span', {}, texto)))));
    const marcados = () => $$('input:checked', caixa).map((i) => i.value);
    caixa.ler = () => (tipo === 'marcas' ? marcados() : marcados()[0] ?? null);
  } else if (tipo === 'caixa') {
    const entrada = el('input', { type: 'checkbox', id, checked: Boolean(valor), 'aria-describedby': ligado });
    caixa = el('div', { classe: 'campo' }, el('label', { classe: 'opcao' }, entrada, el('span', {}, rotulo)), dica);
    caixa.ler = () => entrada.checked;
  } else {
    const comuns = { id, name: nome, classe: 'controle', 'aria-describedby': ligado, autocomplete: 'off', ...extras };
    const escrito = valor === undefined && tipo === 'select' ? Object.keys(opcoes)[0] : valor === null || valor === undefined ? '' : typeof valor === 'number' ? String(valor).replace('.', ',') : valor;
    const entrada = tipo === 'textarea' ? el('textarea', { rows: 3, ...comuns, value: escrito })
      : tipo === 'select' ? el('select', { ...comuns, value: escrito }, Object.entries(opcoes).map(([v, t]) => el('option', { value: v }, t)))
        : el('input', { type: 'text', ...ENTRADAS[tipo], ...comuns, value: escrito });
    caixa = el('div', { classe: 'campo' }, el('label', { for: id }, titulo), dica,
      unidade ? el('div', { classe: 'com-unidade' }, entrada, el('span', {}, unidade)) : entrada);
    caixa.ler = () => (tipo === 'numero' || tipo === 'inteiro' ? lerNumero(entrada.value) : entrada.value.trim() || null);
  }
  caixa.dataset.campo = nome;
  return caixa;
}

/** Junta os campos de primeiro nível de `raiz` num objeto. */
export const lerCampos = (raiz) => Object.fromEntries($$('[data-campo]', raiz)
  .filter((c) => { const pai = c.parentElement.closest('[data-campo]'); return c.ler && (!pai || pai === raiz || !raiz.contains(pai)); }).map((c) => [c.dataset.campo, c.ler()]));

// ---------------------------------------------------------------- erros de formulário

export function limparErros(raiz) {
  $$('.erro-campo, .resumo-erros', raiz).forEach((n) => n.remove());
  $$('[aria-invalid]', raiz).forEach((n) => n.removeAttribute('aria-invalid'));
  $$('[data-descrito]', raiz).forEach((n) => {
    if (n.dataset.descrito) n.setAttribute('aria-describedby', n.dataset.descrito); else n.removeAttribute('aria-describedby');
    delete n.dataset.descrito;
  });
}

/** Mostra `{ campo: mensagem }` junto de cada campo e leva o foco ao resumo ou ao primeiro erro. */
export function mostrarErros(raiz, campos, { resumo = false, mensagem = 'Confira os campos indicados.', focar = true } = {}) {
  limparErros(raiz);
  const achados = [];
  const soltos = [];
  for (const [nome, texto] of Object.entries(campos ?? {})) {
    const caixa = $$('[data-campo]', raiz).find((c) => c.dataset.campo === nome);
    const controles = caixa ? $$('input, select, textarea', caixa) : [];
    if (!controles.length) { soltos.push(texto); continue; }
    const id = `e${++sequencia}`;
    const alvo = caixa.tagName === 'FIELDSET' ? caixa : controles[0];
    alvo.dataset.descrito = alvo.getAttribute('aria-describedby') ?? '';
    alvo.setAttribute('aria-describedby', `${alvo.dataset.descrito} ${id}`.trim());
    controles.forEach((c) => c.setAttribute('aria-invalid', 'true'));
    controles[0].id ||= `f${++sequencia}`;
    caixa.append(el('p', { classe: 'erro-campo', id }, desenho('i-erro'), texto));
    achados.push({ caixa, primeiro: controles[0], texto });
  }
  achados.sort((a, b) => (a.primeiro.compareDocumentPosition(b.primeiro) & 4 ? -1 : 1));
  const listar = resumo && achados.length > 1;
  if (soltos.length || !achados.length || listar) {
    const caixa = alerta('erro', el('p', {}, listar ? `Confira ${achados.length} campos:` : mensagem), soltos.map((t) => el('p', {}, t)),
      listar && el('ul', {}, achados.map(({ caixa: c, primeiro, texto }) => el('li', {},
        el('a', { href: `#${primeiro.id}`, click: (e) => { e.preventDefault(); primeiro.focus(); } }, `${$('label, legend', c).textContent.trim()}: ${texto}`)))));
    caixa.classList.add('resumo-erros');
    caixa.tabIndex = -1;
    raiz.prepend(caixa);
    if (focar && (listar || !achados.length)) { caixa.focus(); caixa.scrollIntoView({ block: 'nearest' }); return; }
  }
  if (focar) achados[0]?.primeiro.focus();
}

/** O erro some assim que o campo deixa de estar vazio ou fora do formato, e sai também do resumo. */
function aoCorrigir({ target }) {
  const caixa = target.closest?.('[data-campo]:has(> .erro-campo)');
  if (!caixa) return;
  const controles = $$('input, select, textarea', caixa);
  const vazio = controles.every((c) => (/^(checkbox|radio)$/.test(c.type) ? !c.checked : !c.value.trim()));
  if (vazio || !controles.every((c) => c.validity.valid)) return;
  const raiz = caixa.closest('form') ?? caixa.parentElement;
  for (const item of $$('.resumo-erros li', raiz)) if (controles.some((c) => $('a', item)?.hash === `#${c.id}`)) item.remove();
  const resumo = $('.resumo-erros:has(ul)', raiz);
  const restam = resumo ? $$('li', resumo).length : 0;
  if (resumo && !restam) resumo.remove();
  else if (resumo) $('p', resumo).textContent = restam === 1 ? 'Confira 1 campo:' : `Confira ${restam} campos:`;
  $$(':scope > .erro-campo', caixa).forEach((n) => n.remove());
  [caixa, ...controles].forEach((n) => {
    n.removeAttribute('aria-invalid');
    if (n.dataset.descrito === undefined) return;
    if (n.dataset.descrito) n.setAttribute('aria-describedby', n.dataset.descrito); else n.removeAttribute('aria-describedby');
    delete n.dataset.descrito;
  });
}
document.addEventListener('input', aoCorrigir);
document.addEventListener('change', aoCorrigir);

const FALTA = {
  valueMissing: () => 'Preencha este campo.', typeMismatch: () => 'Digite o e-mail com @, como nome@exemplo.com.',
  tooShort: (c) => `Use ao menos ${c.minLength} caracteres.`, badInput: () => 'Informe uma data válida.',
  rangeUnderflow: (c) => (c.type === 'date' ? 'Confira o ano: a data digitada não é possível.' : `Use ${c.min} ou mais.`),
};
function conferir(form) {
  const campos = {};
  for (const c of form.elements) {
    if (!c.willValidate || c.validity.valid) continue;
    const nome = c.closest('[data-campo]')?.dataset.campo;
    const tipo = Object.keys(FALTA).find((t) => c.validity[t]);
    if (nome) campos[nome] ??= (c.validity.valueMissing && c.dataset.falta) || (tipo ? FALTA[tipo](c) : 'Confira este campo.');
  }
  return campos;
}

/** Envio de formulário: confere, ocupa o botão, mostra erros. O que foi digitado permanece na falha. */
export function aoEnviar(form, { enviando = 'Enviando…', acao, resumo }) {
  form.noValidate = true;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const botao = e.submitter ?? $('[type="submit"]', form);
    if (botao.getAttribute('aria-disabled') === 'true') return;
    const faltas = conferir(form);
    if (Object.keys(faltas).length) { mostrarErros(form, faltas, { resumo }); return; }
    limparErros(form);
    try {
      await ocupar(botao, enviando, () => acao(form));
    } catch (erro) {
      if (!erro.codigo) console.error(erro);
      mostrarErros(form, erro.campos, { resumo, mensagem: erro.codigo ? erro.message : 'Algo deu errado. Tente de novo.' });
    }
  });
}

// ---------------------------------------------------------------- diálogo

/** Diálogo nativo. `acao` roda antes de fechar; se falhar, o erro aparece dentro. Devolve o resultado ou undefined. */
export function dialogo({ titulo, corpo = [], botao, perigo, acao = () => true, voltar = 'Voltar', enviando = 'Enviando…' }) {
  return new Promise((resolver) => {
    const anterior = document.activeElement;
    const id = `d${++sequencia}`;
    let resultado;
    const caixa = el('dialog', { classe: 'dialogo', 'aria-labelledby': id });
    const form = el('form', {}, el('h2', { id }, titulo), el('div', { classe: 'corpo' }, corpo),
      el('div', { classe: 'acoes' }, el('button', { type: 'button', classe: 'botao botao-2', click: () => caixa.close() }, voltar),
        botao && el('button', { type: 'submit', classe: `botao${perigo ? ' botao-perigo' : ''}` }, botao)));
    aoEnviar(form, { enviando, acao: async () => { resultado = await acao(form); caixa.close(); } });
    caixa.append(form);
    caixa.addEventListener('close', () => { caixa.remove(); if (anterior?.isConnected) anterior.focus(); resolver(resultado); });
    document.body.append(caixa);
    caixa.showModal();
    $('.corpo :is(input, select, textarea)', form)?.focus();
  });
}

export function dialogoLink(titulo, texto, link) {
  const entrada = el('input', { classe: 'controle', readonly: true, value: link, 'aria-label': 'Link', focus: (e) => e.target.select() });
  const copiar = async (e) => {
    const botao = e.currentTarget;
    try { await navigator.clipboard.writeText(link); botao.textContent = 'Copiado'; } catch { entrada.select(); botao.textContent = 'Use Ctrl+C'; }
  };
  return dialogo({ titulo, voltar: 'Fechar', corpo: [el('p', {}, texto),
    el('div', { classe: 'com-botao' }, entrada, el('button', { type: 'button', classe: 'botao', click: copiar }, 'Copiar'))] });
}

let avisando = false;
document.addEventListener('sessao-expirada', async () => {
  if (avisando) return;
  avisando = true;
  const voltou = await dialogo({
    titulo: 'Sua sessão terminou', botao: 'Já entrei, continuar', enviando: 'Conferindo…',
    acao: async () => { if (!await conferirPessoa()) throw new ErroApi(401, { codigo: 'sem_sessao', mensagem: 'Você ainda não entrou. Use o botão acima e volte para cá.' }); return true; },
    corpo: [el('p', {}, 'Entre de novo em outra aba e volte para cá. O que você digitou continua nesta tela.'),
      el('a', { classe: 'botao botao-2', target: '_blank', href: `/entrar?volta=${encodeURIComponent(location.pathname)}` }, desenho('i-externo'), 'Entrar em outra aba')],
  });
  avisando = false;
  if (voltou) document.dispatchEvent(new CustomEvent('sessao-retomada'));
});

// ---------------------------------------------------------------- menu e abas

/** Menu que nasce no botão: Esc e clique fora fecham, foco vai e volta. O painel tem a classe "nasce". */
export function ligarMenu(botao, painel) {
  const aberto = () => botao.getAttribute('aria-expanded') === 'true';
  const abrir = (sim, devolver) => {
    botao.setAttribute('aria-expanded', String(sim));
    painel.toggleAttribute('data-aberto', sim);
    if (sim) $('a, button', painel)?.focus({ preventScroll: true });
    else if (devolver) botao.focus();
  };
  botao.setAttribute('aria-expanded', 'false');
  botao.addEventListener('click', () => abrir(!aberto(), true));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && aberto()) abrir(false, true); });
  document.addEventListener('pointerdown', (e) => { if (aberto() && !painel.contains(e.target) && !botao.contains(e.target)) abrir(false); });
  painel.addEventListener('focusout', (e) => {
    if (aberto() && e.relatedTarget && !painel.contains(e.relatedTarget) && e.relatedTarget !== botao) abrir(false);
  });
  painel.addEventListener('click', (e) => { if (aberto() && e.target.closest('a, button')) abrir(false); });
}

/** itens: [texto, icone, função ou href, perigo?] */
export function menuDeOpcoes(rotulo, itens) {
  const id = `m${++sequencia}`;
  const botao = el('button', { type: 'button', classe: 'botao botao-3 botao-icone', 'aria-label': rotulo, 'aria-controls': id }, desenho('i-mais-opcoes'));
  const lista = el('ul', { classe: 'menu-lista nasce', id }, itens.filter(Boolean).map(([texto, icone, fazer, perigo]) => el('li', {},
    typeof fazer === 'string' ? el('a', { href: fazer }, desenho(icone), texto)
      : el('button', { type: 'button', classe: perigo ? 'perigo' : undefined, click: () => { botao.focus(); fazer(); } }, desenho(icone), texto))));
  ligarMenu(botao, lista);
  return el('div', { classe: 'menu' }, botao, lista);
}

/** Abas de conteúdo (tablist) com setas, Home e End. A aba atual fica na URL. */
export function ligarAbas(lista, aoTrocar) {
  const abas = $$('[role="tab"]', lista);
  const deslizar = deslizante(lista, () => $('[aria-selected="true"]', lista));
  const escolher = (aba, foco) => {
    abas.forEach((a) => {
      const ativa = a === aba;
      a.setAttribute('aria-selected', String(ativa));
      a.tabIndex = ativa ? 0 : -1;
      document.getElementById(a.getAttribute('aria-controls')).hidden = !ativa;
    });
    deslizar();
    if (foco) aba.focus();
    const url = new URL(location);
    url.searchParams.set('aba', aba.dataset.aba);
    history.replaceState(null, '', url);
    aoTrocar?.(aba.dataset.aba);
  };
  lista.addEventListener('click', (e) => { const aba = e.target.closest('[role="tab"]'); if (aba) escolher(aba); });
  lista.addEventListener('keydown', (e) => {
    const i = abas.indexOf(document.activeElement);
    const destino = { ArrowRight: (i + 1) % abas.length, ArrowLeft: (i - 1 + abas.length) % abas.length, Home: 0, End: abas.length - 1 }[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    escolher(abas[destino], true);
  });
  const inicial = new URLSearchParams(location.search).get('aba');
  escolher(abas.find((a) => a.dataset.aba === inicial) ?? abas[0]);
}

/** Pergunta antes de sair só enquanto `pendente()` for verdadeiro. */
export const avisarAoSair = (pendente) => addEventListener('beforeunload', (e) => { if (pendente() && !outraPessoa()) e.preventDefault(); });
