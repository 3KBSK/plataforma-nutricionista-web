// Rascunho que se salva sozinho no servidor: pré-consulta, evolução e plano. Nada de saúde fica no navegador.
import { hora } from './formato.js';
import { alerta, avisarAoSair, dialogo } from './ui.js';

const abertos = new Set();
let saindo = false; // a pessoa já decidiu sair sem salvar

/** Sem rede, servidor fora do ar ou excesso de pedidos: vale tentar de novo sozinho. */
const passageira = (erro) => erro.status === 0 || erro.status === 429 || erro.status >= 500;

/** Cópia sem o que o servidor recusou: tira o item da lista ("exames.0.valor") ou só o campo. */
function semRecusados(dados, campos) {
  const copia = structuredClone(dados);
  const cortes = new Set(Object.keys(campos).map((caminho) => {
    const partes = caminho.split('.');
    const indice = partes.findLastIndex((p) => /^\d+$/.test(p));
    return (indice < 0 ? partes : partes.slice(0, indice + 1)).join('.');
  }));
  // Do fim para o começo, para os índices anteriores continuarem valendo.
  for (const corte of [...cortes].sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))) {
    const partes = corte.split('.');
    const ultimo = partes.pop();
    const pai = partes.reduce((o, p) => o?.[p], copia);
    if (Array.isArray(pai)) pai.splice(Number(ultimo), 1);
    else if (pai) delete pai[ultimo];
  }
  return copia;
}

/**
 * `ler()` devolve o conteúdo da tela; `gravar(dados)` envia; `estado` é onde a situação aparece.
 * `aoRecusar(erro)` recebe campos recusados num salvamento automático, sem mexer no foco.
 */
export function criarRascunho({ ler, gravar, estado, aoRecusar = () => {}, aoSalvar = () => {}, final = '' }) {
  let sujo = false;
  let enviando = false;
  let parado = false;
  let falhou = false; // a última falha foi passageira
  let tentativas = 0;
  let relogio;
  let fila = Promise.resolve();
  const escrever = (texto) => { if (estado.textContent !== texto) estado.textContent = texto; };

  function agendar(espera) {
    clearTimeout(relogio);
    if (!parado) relogio = setTimeout(() => salvar(), espera);
  }

  async function enviar(exato) {
    if (!sujo) return true;
    clearTimeout(relogio);
    sujo = false;
    enviando = true;
    escrever('Salvando…');
    try {
      let recusa = null;
      const dados = ler();
      try {
        await gravar(dados);
      } catch (erro) {
        if (exato || !erro.campos) throw erro;
        await gravar(semRecusados(dados, erro.campos));
        recusa = erro;
      }
      tentativas = 0;
      falhou = false;
      if (recusa) {
        sujo = true;
        aoRecusar(recusa);
        escrever(`Salvo às ${hora(Date.now())}, menos o que está incompleto ou fora do formato.`);
        return false;
      }
      aoSalvar();
      escrever(sujo ? 'Há mudanças não salvas.' : `Rascunho salvo às ${hora(Date.now())}.${final}`);
      return true;
    } catch (erro) {
      sujo = true;
      falhou = passageira(erro);
      if (!erro.codigo) console.error(erro);
      if (falhou) {
        agendar(Math.min(2000 * 2 ** tentativas++, 60_000));
        escrever(`Ainda não foi salvo. ${erro.status === 0 ? 'Sem conexão: o site tenta de novo sozinho.' : 'O site tenta de novo em instantes.'} Não feche esta página.`);
      } else {
        escrever(`Ainda não foi salvo. ${erro.codigo ? erro.message : 'Algo deu errado.'}`);
        if (erro.campos && !exato) aoRecusar(erro);
      }
      if (exato) throw erro;
      return false;
    } finally {
      enviando = false;
    }
  }

  /** Um envio por vez, sempre com o conteúdo mais novo: resposta atrasada nunca cobre a recente. Com `exato`, a falha é lançada. */
  function salvar({ exato = false } = {}) {
    if (parado) return Promise.resolve(!sujo);
    const vez = fila.then(() => enviar(exato));
    fila = vez.catch(() => {});
    return vez;
  }

  const rascunho = {
    mudou() {
      sujo = true;
      saindo = false;
      if (falhou) return; // já há nova tentativa marcada, e ela lê o conteúdo mais novo
      if (!enviando) escrever('Há mudanças não salvas.');
      agendar(2000);
    },
    salvar,
    pendente: () => sujo || enviando,
    /** Antes de finalizar ou publicar: espera o envio em curso e não começa outro. */
    async parar() { parado = true; clearTimeout(relogio); await fila; },
    seguir() { parado = false; if (sujo) agendar(2000); },
    /** O formulário saiu da tela. */
    encerrar() { parado = true; sujo = false; clearTimeout(relogio); abertos.delete(rascunho); },
    religar() { if (sujo && falhou) { tentativas = 0; salvar(); } },
    esconder() { if (sujo && !falhou) salvar(); },
    retomar() { if (sujo) salvar(); },
  };
  abertos.add(rascunho);
  return rascunho;
}

const pendentes = () => [...abertos].filter((r) => r.pendente());

/** Salva o que falta antes de sair da página. Se não der, pergunta. Devolve se pode sair. */
export async function podeSair() {
  for (const r of pendentes()) await r.salvar();
  if (!pendentes().length) return true;
  saindo = Boolean(await dialogo({ titulo: 'Sair sem salvar?', botao: 'Sair sem salvar', perigo: true, voltar: 'Continuar aqui',
    corpo: [alerta('aviso', 'Uma parte do que você escreveu ainda não foi salva e será perdida.')] }));
  return saindo;
}

avisarAoSair(() => !saindo && pendentes().length > 0);
addEventListener('online', () => abertos.forEach((r) => r.religar()));
document.addEventListener('visibilitychange', () => { if (document.hidden) abertos.forEach((r) => r.esconder()); });
document.addEventListener('sessao-retomada', () => abertos.forEach((r) => r.retomar()));
document.addEventListener('click', async (e) => {
  const link = e.target.closest?.('a[href]');
  if (!link || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  if (link.target || link.hasAttribute('download') || link.origin !== location.origin || !pendentes().length) return;
  if (link.hash && link.pathname === location.pathname) return;
  e.preventDefault();
  if (await podeSair()) location.assign(link.href);
});
