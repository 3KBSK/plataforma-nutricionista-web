export class ErroApi extends Error {
  constructor(status, { codigo = 'erro', mensagem, campos, ...extras } = {}) {
    super(mensagem ?? 'Algo deu errado por aqui. Tente de novo em instantes.');
    Object.assign(this, { status, codigo, campos, extras });
  }
}

async function pedir(metodo, caminho, corpo) {
  if (metodo !== 'GET') await conferirPessoa();
  let resposta;
  try {
    resposta = await fetch(`/api${caminho}`, {
      method: metodo,
      headers: metodo === 'GET' ? {} : { 'Content-Type': 'application/json' },
      body: metodo === 'GET' ? undefined : JSON.stringify(corpo ?? {}),
    });
  } catch {
    throw new ErroApi(0, { codigo: 'sem_conexao', mensagem: 'Não foi possível conectar. Verifique a internet e tente de novo.' });
  }
  const dados = await resposta.json().catch(() => ({}));
  if (resposta.ok) return dados;
  const erro = new ErroApi(resposta.status, dados.erro);
  if (erro.codigo === 'sem_sessao' && caminho !== '/auth/totp') document.dispatchEvent(new CustomEvent('sessao-expirada'));
  throw erro;
}

export const api = {
  get: (caminho) => pedir('GET', caminho),
  post: (caminho, corpo) => pedir('POST', caminho, corpo),
  put: (caminho, corpo) => pedir('PUT', caminho, corpo),
  patch: (caminho, corpo) => pedir('PATCH', caminho, corpo),
  apagar: (caminho) => pedir('DELETE', caminho),
};

// Se outra pessoa entrou neste navegador, o texto desta tela não é dela: nada é enviado nem fica à vista.
const quemEntrou = () => api.get('/auth/eu').then(({ usuario }) => usuario);
let trocou = false;
export const outraPessoa = () => trocou;
/** Quem estava usando quando a página abriu, ou null. */
export const sessao = quemEntrou().catch(() => null);

/** Devolve quem está usando agora. Se mudou, limpa a tela e abre a área de quem entrou. */
export async function conferirPessoa() {
  const antes = await sessao;
  if (!antes) return null;
  const agora = await quemEntrou();
  if (!agora || agora.id === antes.id) return agora;
  trocou = true;
  document.body.replaceChildren();
  sessionStorage.clear();
  location.replace(agora.papel === 'admin' ? '/painel' : '/minha-area');
  return new Promise(() => {}); // a página está saindo: quem chamou não continua
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) conferirPessoa().catch(() => {}); });
