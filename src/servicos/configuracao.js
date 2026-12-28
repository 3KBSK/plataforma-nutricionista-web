// Dados do consultório: guardados como texto (chave/valor), usados com tipo.
import {
  booleano, email, horasDoDia, inteiro, padrao, telefone, texto, urlHttps, validar,
} from './validar.js';
import { invalido } from './erros.js';
import { diaLocal } from './horarios.js';

// Res. CFN 856/2026, art. 68: divulgar valores só é permitido a partir desta data (requisitos, seção 7).
export const VALORES_LIBERADOS_EM = '2027-01-23';

const NUMEROS = {
  duracao_primeira: inteiro(15, 240).obrigatorio, duracao_retorno: inteiro(15, 240).obrigatorio,
  intervalo_min: inteiro(0, 240).obrigatorio,
  antecedencia_min_horas: inteiro(0, 720).obrigatorio, antecedencia_max_dias: inteiro(1, 365).obrigatorio,
  cancelamento_horas: inteiro(0, 720).obrigatorio, prazo_plano_dias: inteiro(1, 60),
};
const BOOLEANOS = { teleconsulta_ativa: booleano, cadastro_enutricionista: booleano, exibir_valores: booleano };
const PRECO = padrao(/^(\d{1,5}|\d{1,2}\.\d{3}),\d{2}$/, 'Use o formato 259,90.');
const TEXTOS = {
  nome_profissional: texto(200), crn_regiao: padrao(/^\d{1,2}$/, 'Informe só o número da região.'),
  crn_numero: padrao(/^[\dA-Za-z./-]{1,20}$/, 'Informe o número do registro.'),
  email_contato: email, contato_privacidade: texto(300), whatsapp: telefone, telefone,
  endereco: texto(300), bairro: texto(100), cidade: texto(100), uf: padrao(/^[A-Z]{2}$/, 'Use a sigla, como SP.'),
  cep: padrao(/^\d{5}-?\d{3}$/, 'Use o formato 00000-000.'),
  link_mapa: urlHttps(1000), horario_atendimento: texto(500), instagram: urlHttps(),
  dominio: padrao(/^[a-z0-9.-]{3,253}$/, 'Informe só o domínio, como exemplo.com.br.'),
  foto_perfil: padrao(/^\/assets\/[\w/-]+\.(jpe?g|png|webp|avif)$/i, 'Use um arquivo da pasta /assets/.'),
  biografia: texto(5000), formacao: texto(3000), especialidade_registrada: texto(200),
  termo_teleconsulta: texto(50_000), versao_termo_teleconsulta: texto(40), ferramenta_video: texto(100),
  inicios_primeira: horasDoDia, inicios_retorno: horasDoDia, taxa_cancelamento: texto(60),
  preco_basico: PRECO, preco_intermediario: PRECO, preco_avancado: PRECO, convenios: texto(1000), cpf_cnpj: texto(20),
  texto_privacidade: texto(50_000), versao_privacidade: texto(40).obrigatorio, texto_termos: texto(50_000),
};
const ESQUEMA = { ...TEXTOS, ...NUMEROS, ...BOOLEANOS };

export const OBRIGATORIAS = {
  nome_profissional: 'nome completo da nutricionista',
  crn_regiao: 'região do CRN',
  crn_numero: 'número do CRN',
  email_contato: 'e-mail de contato',
  contato_privacidade: 'nome e e-mail do responsável pela privacidade',
  texto_privacidade: 'política de privacidade revisada',
  texto_termos: 'termos de uso revisados',
};

/** Tudo com tipo certo: número, booleano ou texto ('' quando a dona ainda não informou). */
export function lerConfiguracao(db) {
  const config = {};
  for (const { chave, valor } of db.prepare('SELECT chave, valor FROM configuracao').all()) {
    if (chave in NUMEROS) config[chave] = valor === '' ? null : Number(valor);
    else if (chave in BOOLEANOS || chave === 'modo_demo') config[chave] = valor === 'true';
    else config[chave] = valor;
  }
  return config;
}

export const faltando = (config) => Object.keys(OBRIGATORIAS).filter((chave) => !config[chave]);

export const crn = (config) =>
  (config.crn_regiao && config.crn_numero ? `CRN-${config.crn_regiao} ${config.crn_numero}` : '');

// A demonstração mostra os valores antes da data para a profissional conferir a página: ela não abre em produção.
const podeExibirValores = (config, agora) =>
  config.exibir_valores && (config.modo_demo || diaLocal(agora) >= VALORES_LIBERADOS_EM);

/** Desconto no Pix (%) e parcelas sem juros de cada plano de acompanhamento. */
const PAGAMENTO = { basico: { pix: 3, vezes: 3 }, intermediario: { pix: 5, vezes: 5 }, avancado: { pix: 10, vezes: 10 } };
const reais = (centavos) => (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** preco_, pix_ e parcela_ de cada plano, já escritos em reais; vazios enquanto não puderem aparecer. */
function precosDosPlanos(config, exibir) {
  const saida = {};
  for (const [plano, { pix, vezes }] of Object.entries(PAGAMENTO)) {
    const centavos = exibir ? Number((config[`preco_${plano}`] ?? '').replace(/\D/g, '')) : 0;
    saida[`preco_${plano}`] = centavos ? reais(centavos) : '';
    saida[`pix_${plano}`] = centavos ? reais(Math.round(centavos * (100 - pix) / 100)) : '';
    saida[`parcela_${plano}`] = centavos ? reais(Math.round(centavos / vezes)) : '';
  }
  return saida;
}

function porExtenso(minutos) {
  const [h, min] = [Math.floor(minutos / 60), minutos % 60];
  return [h && `${h} ${h === 1 ? 'hora' : 'horas'}`, min && `${min} minutos`].filter(Boolean).join(' e ');
}

/** Configuração para as páginas: igual à do painel, sem valores enquanto não puderem aparecer. */
export function configuracaoDasPaginas(config, agora) {
  const exibir = podeExibirValores(config, agora);
  return {
    ...config,
    exibir_valores: exibir,
    ...precosDosPlanos(config, exibir),
    tempo_primeira: porExtenso(config.duracao_primeira),
    tempo_retorno: porExtenso(config.duracao_retorno),
    prazo_plano: config.prazo_plano_dias === 5 ? '1 semana' : config.prazo_plano_dias ? `${config.prazo_plano_dias} dias úteis` : '',
  };
}

export function configuracaoPublica(config, agora) {
  const publica = { exibir_valores: podeExibirValores(config, agora) };
  for (const chave of ['nome_profissional', 'crn_regiao', 'crn_numero', 'whatsapp', 'cidade', 'teleconsulta_ativa',
    'cancelamento_horas', 'duracao_primeira', 'duracao_retorno', 'versao_privacidade', 'versao_termo_teleconsulta']) {
    publica[chave] = config[chave];
  }
  return publica;
}

export function configuracaoDoPainel(config) {
  // Só o que o painel grava: banco antigo pode ter chaves que saíram do site.
  return Object.fromEntries(Object.keys(ESQUEMA).filter((c) => c in config).map((c) => [c, config[c]]));
}

/** Valida e grava só as chaves enviadas. Chamar dentro de transação. */
export function salvarConfiguracao(db, corpo, agora) {
  const novo = validar(corpo, ESQUEMA, { parcial: true });
  const antes = lerConfiguracao(db);
  for (const chave of Object.keys(novo)) {
    if (chave in BOOLEANOS) novo[chave] ??= false;
    else if (chave in TEXTOS) novo[chave] ??= '';
  }
  // O link do WhatsApp precisa do código do país.
  if (novo.whatsapp && novo.whatsapp.length <= 11) novo.whatsapp = `55${novo.whatsapp}`;

  const depois = { ...antes, ...novo };
  const campos = {};
  for (const chave of Object.keys(OBRIGATORIAS)) {
    if (antes[chave] && !depois[chave]) campos[chave] = 'Este dado é obrigatório e não pode ficar vazio.';
  }
  if (novo.exibir_valores && diaLocal(agora) < VALORES_LIBERADOS_EM) {
    campos.exibir_valores = 'O conselho só permite divulgar valores a partir de 23/01/2027.';
  }
  if (depois.teleconsulta_ativa) {
    if (!depois.cadastro_enutricionista) campos.cadastro_enutricionista = 'Confirme o cadastro no e-Nutricionista para ativar a teleconsulta.';
    if (!depois.termo_teleconsulta) campos.termo_teleconsulta = 'Preencha o termo para ativar a teleconsulta.';
    if (!depois.versao_termo_teleconsulta) campos.versao_termo_teleconsulta = 'Informe a versão do termo.';
  }
  // Mudar o texto sem mudar a versão faria valer um aceite dado a outro texto.
  for (const [textoLegal, versao] of [['termo_teleconsulta', 'versao_termo_teleconsulta'], ['texto_privacidade', 'versao_privacidade']]) {
    if (antes[textoLegal] && depois[textoLegal] !== antes[textoLegal] && depois[versao] === antes[versao]) {
      campos[versao] = 'O texto mudou: informe uma nova versão.';
    }
  }
  if (Object.keys(campos).length) throw invalido(campos);

  const gravar = db.prepare(`INSERT INTO configuracao (chave, valor, atualizado_em) VALUES (?, ?, ?)
    ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor, atualizado_em = excluded.atualizado_em`);
  for (const [chave, valor] of Object.entries(novo)) {
    gravar.run(chave, valor === false || valor === null ? '' : String(valor), agora.toISOString());
  }
  return lerConfiguracao(db);
}
