// Editor do plano: refeições à esquerda, prévia do paciente à direita.
import { $, $$, desenho, el, utensilio } from '../comum/dom.js';
import { api } from '../comum/api.js';
import { dataLonga, hora } from '../comum/formato.js';
import { criarRascunho } from '../comum/rascunho.js';
import { alerta, aviso, botaoDeAcao, campo, carregar, dialogo, lerCampos, limparErros, mostrarErros, ocupar, situacao } from '../comum/ui.js';
import { corpoDoPlano, linhaDaVersao } from '../comum/plano.js';

const area = $('#area');
const id = location.pathname.split('/').filter(Boolean).at(-1);
const caminho = `/admin/planos/${id}`;
carregar(area, () => api.get(caminho), (p) => (p.situacao === 'rascunho' ? editor(p) : leitura(p)));

const topo = (p) => el('p', { classe: 'voltar' }, el('a', { href: `/painel/pacientes/${p.paciente.id}?aba=planos` }, `Planos de ${p.paciente.nome}`));

function leitura(p) {
  area.append(topo(p), el('div', { classe: 'painel-topo' }, el('div', {}, el('h1', {}, p.titulo), el('p', { classe: 'secundario' }, linhaDaVersao(p))),
    botaoDeAcao('', 'Duplicar para nova versão', 'Duplicando…', async () => {
      const novo = await api.post(`/admin/pacientes/${p.paciente.id}/planos`, { duplicar_de: p.id });
      location.assign(`/painel/planos/${novo.id}`);
    })),
  el('div', { classe: 'ficha-linha' }, p.situacao === 'publicado' ? situacao('Publicado, é o plano atual', 'i-ok', 'ok') : situacao('Substituído por uma versão mais nova', 'i-historico'),
    p.recebido_em ? el('span', {}, `Recebido em ${dataLonga(p.recebido_em)}, às ${hora(p.recebido_em)}`) : el('span', {}, 'O paciente ainda não confirmou o recebimento'), el('span', {}, `Código ${p.codigo}`)),
  p.ocultar_valores && el('div', { classe: 'bloco' }, alerta('info', 'Energia e nutrientes estão ocultos para o paciente e continuam neste registro.')) || '',
  el('div', { classe: 'folha texto bloco' }, corpoDoPlano({ ...p, ocultar_valores: false })));
}

function editor(plano) {
  let quadro;
  const refeicoes = el('div');
  const previa = el('aside', { classe: 'previa', 'aria-label': 'Prévia do paciente' });
  const estado = situacao('Rascunho', 'i-editar', 'aviso');
  const salvo = el('p', { classe: 'metadado', role: 'status' }, 'O paciente só vê depois de publicar.');
  const rascunho = criarRascunho({ ler: semVazios, gravar: (dados) => api.put(caminho, dados), estado: salvo, final: ' O paciente ainda não vê.' });
  const numeroCampo = (nome, rotulo, unidade, tipo = 'numero') => campo({ nome, rotulo, unidade, tipo, opcional: true, valor: plano[nome] });
  const salvarBotao = el('button', { type: 'button', classe: 'botao botao-2', click: () => tentar(salvarBotao, 'Salvando…', salvarTudo) }, 'Salvar rascunho');
  const publicarBotao = el('button', { type: 'button', classe: 'botao', click: publicar }, 'Publicar plano');
  const adicionar = el('button', { type: 'button', classe: 'botao botao-2', click: () => { const r = refeicao(); refeicoes.append(r); mudou(); $('input', r).focus(); } }, desenho('i-mais'), 'Adicionar refeição');

  const form = el('form', { classe: 'formulario', input: mudou, submit: (e) => e.preventDefault() },
    el('datalist', { id: 'nomes-refeicao' }, ['Café da manhã', 'Lanche da manhã', 'Almoço', 'Lanche da tarde', 'Jantar', 'Ceia'].map((value) => el('option', { value }))),
    el('datalist', { id: 'medidas-caseiras' }, ['1 colher de sopa', '2 colheres de sopa', '1 colher de chá', '1 concha média', '1 escumadeira', '1 pegador', '1 fatia', '1 unidade', '1 copo americano', '1 xícara', '1 prato raso', 'À vontade'].map((value) => el('option', { value }))),
    campo({ nome: 'titulo', rotulo: 'Título do plano', valor: plano.titulo, maxlength: 200 }),
    el('fieldset', { classe: 'parte', 'data-campo': 'refeicoes' }, el('legend', {}, 'Refeições'), refeicoes, el('div', {}, adicionar)),
    el('fieldset', { classe: 'parte' }, el('legend', {}, 'Orientações'),
      campo({ nome: 'objetivo', rotulo: 'Objetivo', tipo: 'textarea', opcional: true, rows: 2, valor: plano.objetivo }),
      campo({ nome: 'orientacoes', rotulo: 'Orientações gerais', tipo: 'textarea', opcional: true, rows: 4, valor: plano.orientacoes }),
      el('div', { classe: 'dupla' }, numeroCampo('meta_agua_ml', 'Água por dia', 'ml', 'inteiro'), campo({ nome: 'consistencia', rotulo: 'Consistência', opcional: true, valor: plano.consistencia })),
      el('div', { classe: 'dupla' }, campo({ nome: 'vigencia_inicio', rotulo: 'Vale a partir de', tipo: 'date', opcional: true, valor: plano.vigencia_inicio }), campo({ nome: 'vigencia_fim', rotulo: 'Vale até', tipo: 'date', opcional: true, valor: plano.vigencia_fim }))),
    el('fieldset', { classe: 'parte' }, el('legend', {}, 'Energia e nutrientes'),
      el('div', { classe: 'dupla tripla' }, numeroCampo('energia_kcal', 'Energia', 'kcal'), numeroCampo('proteina_g', 'Proteína', 'g'), numeroCampo('carboidrato_g', 'Carboidrato', 'g'), numeroCampo('gordura_g', 'Gordura', 'g'), numeroCampo('fibra_g', 'Fibra', 'g')),
      campo({ nome: 'ocultar_valores', tipo: 'caixa', rotulo: 'Ocultar estes valores do paciente', valor: plano.ocultar_valores, ajuda: 'Eles continuam no seu registro.' })),
    el('div', { classe: 'barra-salvar' }, publicarBotao, salvarBotao, salvo));

  plano.refeicoes.forEach((r) => refeicoes.append(refeicao(r)));
  area.append(topo(plano), el('div', { classe: 'painel-topo' }, el('h1', {}, 'Editar plano'), el('div', { classe: 'editor-situacao' }, estado)), el('div', { classe: 'editor' }, form, previa));
  desenharPrevia();

  // ---- linhas

  /** Subir, descer e remover com desfazer. O foco nunca se perde. */
  function controles(alvo, nome) {
    const mover = (n) => (e) => {
      const vizinho = n < 0 ? alvo.previousElementSibling : alvo.nextElementSibling;
      if (!vizinho) return;
      if (n < 0) vizinho.before(alvo); else vizinho.after(alvo);
      e.currentTarget.focus();
      mudou();
      anunciar(`${nome()} na posição ${[...alvo.parentElement.children].indexOf(alvo) + 1}`);
    };
    const remover = () => {
      const pai = alvo.parentElement;
      const depois = alvo.nextElementSibling;
      const foco = depois ?? alvo.previousElementSibling;
      const oQue = nome();
      alvo.remove();
      mudou();
      ($('input', foco ?? pai) ?? adicionar).focus();
      aviso(`${oQue} removido do plano`, { texto: 'Desfazer', fazer: () => {
        if (depois?.parentElement === pai) depois.before(alvo); else pai.append(alvo);
        mudou();
        $('input', alvo).focus();
      } });
    };
    const botao = (rotulo, icone, click) => el('button', { type: 'button', classe: 'botao botao-3 botao-icone', title: rotulo, 'aria-label': rotulo, click }, desenho(icone));
    return el('div', { classe: 'mover linha-acoes' }, botao('Subir', 'i-cima', mover(-1)), botao('Descer', 'i-baixo', mover(1)), botao('Remover', 'i-excluir', remover));
  }

  function item(v = {}) {
    const medida = campo({ nome: 'medida_caseira', rotulo: 'Medida caseira', valor: v.medida_caseira, list: 'medidas-caseiras' });
    const alimento = campo({ nome: 'alimento', rotulo: 'Alimento', valor: v.alimento });
    medida.classList.add('larga');
    alimento.classList.add('larga');
    const linha = el('li', { classe: 'item' }, utensilio(v.medida_caseira, v.alimento), el('div', { classe: 'item-campos' }, medida, alimento,
      campo({ nome: 'quantidade', rotulo: 'Peso', tipo: 'numero', valor: v.quantidade }), campo({ nome: 'unidade', rotulo: 'Unidade', tipo: 'select', valor: v.unidade ?? 'g', opcoes: { g: 'g', ml: 'ml' } }),
      el('div', { classe: 'item-pe' }, campo({ nome: 'substituicoes', rotulo: 'Pode trocar por', valor: v.substituicoes, maxlength: 1000 }))));
    $('.item-pe', linha).append(controles(linha, () => alimento.ler() || 'Alimento'));
    for (const c of [medida, alimento]) c.addEventListener('input', () => $('.utensilio', linha).replaceWith(utensilio(medida.ler(), alimento.ler())));
    linha.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !e.target.matches('input')) return;
      e.preventDefault();
      const novo = item();
      linha.after(novo);
      mudou();
      $('input', novo).focus();
    });
    linha.ler = () => { const d = lerCampos(linha); return { ...d, unidade: d.quantidade === null ? null : d.unidade }; };
    return linha;
  }

  function refeicao(v = { itens: [{}] }) {
    const nome = campo({ nome: 'nome', rotulo: 'Refeição', valor: v.nome, list: 'nomes-refeicao' });
    const itens = el('ul', { classe: 'itens' }, v.itens.map(item));
    const observacao = campo({ nome: 'observacao', rotulo: 'Observação da refeição', opcional: true, valor: v.observacao });
    const caixa = el('section', { classe: 'folha editor-refeicao', 'aria-label': 'Refeição' });
    caixa.append(el('div', { classe: 'refeicao-cabeca' }, nome, campo({ nome: 'horario', rotulo: 'Horário', tipo: 'time', valor: v.horario }), controles(caixa, () => nome.ler() || 'Refeição')), itens,
      el('div', { 'data-campo': 'itens' }, el('button', { type: 'button', classe: 'botao botao-3', click: () => { const novo = item(); itens.append(novo); mudou(); $('input', novo).focus(); } }, desenho('i-mais'), 'Adicionar alimento')), observacao);
    caixa.ler = () => {
      const cabeca = Object.fromEntries([...$$('.refeicao-cabeca [data-campo]', caixa), observacao].map((c) => [c.dataset.campo, c.ler()]));
      return { ...cabeca, itens: [...itens.children].map((i) => i.ler()) };
    };
    return caixa;
  }

  // ---- estado

  const vazioItem = (i) => !i.alimento && !i.medida_caseira && i.quantidade === null && !i.substituicoes;
  function ler() {
    const geral = Object.fromEntries($$('[data-campo]', form).filter((c) => c.ler && !refeicoes.contains(c)).map((c) => [c.dataset.campo, c.ler()]));
    return { ...geral, refeicoes: [...refeicoes.children].map((r) => r.ler()) };
  }
  function desenharPrevia() {
    cancelAnimationFrame(quadro);
    quadro = requestAnimationFrame(() => {
      const d = ler();
      previa.replaceChildren(el('h2', {}, 'Como o paciente vê'), el('div', { classe: 'folha' }, corpoDoPlano({ ...d, refeicoes: d.refeicoes.map((r) => ({ ...r, itens: r.itens.filter((i) => !vazioItem(i)) })) }, 'h3')));
    });
  }
  function mudou() {
    rascunho.mudou();
    desenharPrevia();
  }
  function anunciar(texto) { salvo.textContent = `${texto}. Há mudanças não salvas.`; }

  /** Linha em branco não é erro: fica na tela, mas não é gravada. */
  function semVazios() {
    const d = ler();
    d.refeicoes.forEach((r) => { r.itens = r.itens.filter((i) => !vazioItem(i)); });
    return d;
  }
  function salvarTudo() {
    $$('.item', refeicoes).filter((i) => vazioItem(i.ler()) && i.parentElement.children.length > 1).forEach((i) => i.remove());
    return rascunho.salvar({ exato: true });
  }

  async function tentar(botao, ocupado, acao) {
    limparErros(form);
    try { await ocupar(botao, ocupado, acao); return true; } catch (erro) { apontar(erro); return false; }
  }
  /** "refeicoes.0.itens.1.unidade" acha o campo certo pela posição. */
  function apontar(erro) {
    if (!erro.codigo) console.error(erro);
    const caixas = [];
    const nomear = (c, nome) => { caixas.push([c, c.dataset.campo]); c.dataset.campo = nome; };
    [...refeicoes.children].forEach((r, i) => {
      $$('[data-campo]', r).forEach((c) => {
        const linha = c.closest('.item');
        nomear(c, linha ? `refeicoes.${i}.itens.${[...linha.parentElement.children].indexOf(linha)}.${c.dataset.campo}` : `refeicoes.${i}.${c.dataset.campo}`);
      });
      // "Inclua ao menos um alimento" aponta para a primeira linha
      const primeira = $('.item [data-campo$=".alimento"]', r);
      if (primeira && erro.campos?.[`refeicoes.${i}.itens`]) { erro.campos[primeira.dataset.campo] = erro.campos[`refeicoes.${i}.itens`]; delete erro.campos[`refeicoes.${i}.itens`]; }
    });
    mostrarErros(form, erro.campos, { resumo: true, mensagem: erro.codigo ? erro.message : 'Algo deu errado. Tente de novo.' });
    caixas.forEach(([c, nome]) => { c.dataset.campo = nome; });
  }

  async function publicar() {
    if (!await tentar(publicarBotao, 'Salvando…', salvarTudo)) return;
    const d = ler();
    const falta = !d.refeicoes.length ? { refeicoes: 'Inclua ao menos uma refeição.' }
      : Object.fromEntries(d.refeicoes.flatMap((r, i) => (r.itens.some((x) => !vazioItem(x)) ? [] : [[`refeicoes.${i}.itens`, 'Inclua ao menos um alimento.']])));
    if (Object.keys(falta).length) { apontar({ codigo: 'faltam', campos: falta, message: 'Complete o plano antes de publicar.' }); return; }
    await rascunho.parar();
    const publicado = await dialogo({ titulo: 'Publicar este plano?', botao: 'Publicar plano', enviando: 'Publicando…',
      corpo: [el('p', {}, `${plano.paciente.nome} passa a ver este plano na área do paciente. O plano atual, se houver, vira anterior.`), el('p', { classe: 'secundario' }, 'Depois de publicado, ele não pode ser editado. Para mudar, você duplica e publica outra versão.')],
      acao: () => api.post(`${caminho}/publicar`) });
    if (!publicado) { rascunho.seguir(); return; }
    rascunho.encerrar();
    area.replaceChildren();
    leitura(publicado);
    scrollTo(0, 0);
    $('#conteudo').focus();
    aviso('Plano publicado');
  }
}
