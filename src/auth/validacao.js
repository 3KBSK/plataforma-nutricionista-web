import { CONTROLE, ehEmail } from '../servicos/validar.js';
import { problemaNaSenha } from './senha.js';

/** Regras: 'texto' (1 a 1000 caracteres), 'senha' (regra de senha nova) ou 'booleano' (opcional). Devolve { campo: mensagem } ou null. */
export function validarCampos(corpo, regras) {
  const campos = desconhecidos(corpo, Object.keys(regras));
  for (const [nome, regra] of Object.entries(regras)) {
    const valor = corpo?.[nome];
    if (regra === 'senha') {
      const problema = problemaNaSenha(valor);
      if (problema) campos[nome] = problema;
    } else if (regra === 'booleano') {
      if (valor !== undefined && typeof valor !== 'boolean') campos[nome] = 'Valor inválido.';
    } else if (typeof valor !== 'string' || valor.length === 0 || valor.length > 1000) campos[nome] = 'Preencha este campo.';
  }
  return Object.keys(campos).length ? campos : null;
}

function desconhecidos(corpo, permitidos) {
  return Object.fromEntries(Object.keys(corpo ?? {}).filter((c) => !permitidos.includes(c)).map((c) => [c, 'Campo não reconhecido.']));
}

const CAMPOS_CADASTRO = ['nome', 'nome_social', 'email', 'telefone', 'nascimento', 'senha', 'aceite_privacidade', 'aceita_comunicacoes'];

export function validarCadastro(corpo, agora) {
  const c = corpo ?? {};
  const campos = desconhecidos(c, CAMPOS_CADASTRO);
  const texto = (nome) => (typeof c[nome] === 'string' ? c[nome].trim().replace(/\s+/g, ' ') : '');

  const nome = texto('nome');
  if (nome.length < 2 || nome.length > 200 || CONTROLE.test(nome)) campos.nome = 'Informe seu nome completo.';
  if (c.nome_social !== undefined && (typeof c.nome_social !== 'string' || c.nome_social.length > 200 || CONTROLE.test(c.nome_social))) campos.nome_social = 'Use texto simples, com até 200 caracteres.';
  const email = texto('email').toLowerCase();
  if (!ehEmail(email)) campos.email = 'Informe um e-mail válido.';
  const telefone = texto('telefone').replace(/[\s()+.-]/g, '');
  if (!/^(55)?[1-9]\d{9,10}$/.test(telefone)) campos.telefone = 'Informe o telefone com DDD.';
  const nascimento = texto('nascimento');
  const problemaNascimento = problemaNoNascimento(nascimento, agora,
    'O cadastro pelo site é para pessoas de 19 a 59 anos. Se o paciente for mais novo, o responsável deve falar com o consultório antes de marcar.',
    { min: 19, max: 59 });
  if (problemaNascimento) campos.nascimento = problemaNascimento;
  const problema = problemaNaSenha(c.senha);
  if (problema) campos.senha = problema;
  if (c.aceite_privacidade !== true) campos.aceite_privacidade = 'É preciso aceitar a política de privacidade.';
  if (c.aceita_comunicacoes !== undefined && typeof c.aceita_comunicacoes !== 'boolean') campos.aceita_comunicacoes = 'Valor inválido.';

  if (Object.keys(campos).length) return { campos };
  return { dados: { nome, nome_social: texto('nome_social'), email, telefone, nascimento, senha: c.senha, aceita_comunicacoes: c.aceita_comunicacoes === true } };
}

/** Mensagem para a data de nascimento recusada, ou null. Usada no cadastro pelo site e no do painel. */
export function problemaNoNascimento(nascimento, agora, foraDaIdade, { min = 18, max = 130 } = {}) {
  if (!nascimento) return 'Informe a data de nascimento.';
  const data = new Date(`${nascimento}T00:00:00.000Z`);
  if (Number.isNaN(+data) || data.toISOString().slice(0, 10) !== nascimento) return 'Essa data não existe. Confira dia, mês e ano.';
  const idade = idadeEm(nascimento, agora);
  if (idade === null) return 'Essa data está no futuro. Confira o ano de nascimento.';
  if (idade > 130) return 'Confira o ano de nascimento: essa data é antiga demais.';
  return idade < min || idade > max ? foraDaIdade : null;
}

/** Idade completa no fuso de São Paulo, ou null se a data for inválida ou futura. */
export function idadeEm(nascimento, agora) {
  const data = new Date(`${nascimento}T00:00:00.000Z`);
  if (Number.isNaN(+data) || data.toISOString().slice(0, 10) !== nascimento) return null;
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
  if (nascimento > hoje) return null;
  return Number(hoje.slice(0, 4)) - Number(nascimento.slice(0, 4)) - (hoje.slice(5) < nascimento.slice(5) ? 1 : 0);
}
