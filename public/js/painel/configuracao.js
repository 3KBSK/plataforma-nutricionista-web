import { $, el } from '../comum/dom.js';
import { api } from '../comum/api.js';
import { telefone } from '../comum/formato.js';
import { alerta, aoEnviar, avisarAoSair, aviso, campo, carregar, lerCampos } from '../comum/ui.js';

const t = (nome, rotulo, extra) => ({ nome, rotulo, ...extra });
const longo = (nome, rotulo, extra) => ({ nome, rotulo, tipo: 'textarea', ...extra });
const n = (nome, rotulo, unidade) => ({ nome, rotulo, unidade, tipo: 'inteiro' });
const caixa = (nome, rotulo, ajuda) => ({ nome, rotulo, ajuda, tipo: 'caixa' });
const OBRIGATORIAS = { nome_profissional: 'nome', crn_regiao: 'região do CRN', crn_numero: 'número do CRN', email_contato: 'e-mail de contato', contato_privacidade: 'responsável pela privacidade', texto_privacidade: 'política de privacidade', texto_termos: 'termos de uso' };

const PARTES = [
  ['Identificação', [t('nome_profissional', 'Nome completo'), [t('crn_regiao', 'Região do CRN', { ajuda: 'Só o número, como 3.', inputmode: 'numeric' }), t('crn_numero', 'Número do CRN', { ajuda: 'Como está na carteira.' })],
    t('especialidade_registrada', 'Especialidade registrada', { opcional: true, ajuda: 'Só título reconhecido pelo CFN e registrado no CRN.' }), t('cpf_cnpj', 'CPF ou CNPJ', { opcional: true, ajuda: 'Aparece na página de privacidade.' })]],
  ['Contato', [t('email_contato', 'E-mail', { tipo: 'email' }), [t('whatsapp', 'WhatsApp', { tipo: 'tel', opcional: true }), t('telefone', 'Telefone', { tipo: 'tel', opcional: true })],
    t('endereco', 'Rua, número e sala', { opcional: true }), [t('bairro', 'Bairro', { opcional: true }), t('cidade', 'Cidade', { opcional: true })], [t('uf', 'Estado', { opcional: true, ajuda: 'A sigla, como SP.', maxlength: 2 }), t('cep', 'CEP', { opcional: true, ajuda: 'Como 00000-000.', inputmode: 'numeric' })],
    longo('horario_atendimento', 'Horário de atendimento', { opcional: true, rows: 2 }), t('link_mapa', 'Link do mapa', { tipo: 'url', opcional: true }), t('instagram', 'Link do Instagram', { tipo: 'url', opcional: true }), t('dominio', 'Domínio do site', { opcional: true, ajuda: 'Como exemplo.com.br.' })]],
  ['Sobre você', [longo('biografia', 'Biografia', { opcional: true, rows: 5 }), longo('formacao', 'Formação', { opcional: true, ajuda: 'Uma por linha: curso, instituição, ano.' }),
    t('foto_perfil', 'Foto', { opcional: true, ajuda: 'Caminho de um arquivo na pasta do site, como /assets/img/foto.webp.' })]],
  ['Agenda', [t('inicios_primeira', 'Horários da primeira consulta', { opcional: true, ajuda: 'Separados por vírgula, como 07:00, 10:00. Vazio, o site calcula os horários.' }), t('inicios_retorno', 'Horários da segunda consulta', { opcional: true, ajuda: 'Separados por vírgula, como 07:00, 09:00.' }),
    [n('duracao_primeira', 'Primeira consulta', 'min'), n('duracao_retorno', 'Retorno (segunda consulta)', 'min')], [n('intervalo_min', 'Preparo da sala entre consultas', 'min'), n('cancelamento_horas', 'Remarcar ou cancelar até', 'h')],
    [n('antecedencia_min_horas', 'Antecedência mínima', 'h'), n('antecedencia_max_dias', 'Agenda aberta por', 'dias')], n('prazo_plano_dias', 'Prazo de entrega do plano em dias úteis (opcional)', 'dias'), t('taxa_cancelamento', 'Taxa de cancelamento fora do prazo', { opcional: true, ajuda: 'Como R$ 50,00. Vazia, o site só diz que há uma taxa.' })]],
  ['Valores e convênios', [[t('preco_basico', 'Plano básico', { opcional: true, ajuda: 'Só o número, como 259,90.' }), t('preco_intermediario', 'Plano intermediário', { opcional: true, ajuda: 'Só o número, como 259,90.' })], t('preco_avancado', 'Plano avançado', { opcional: true, ajuda: 'Pix e parcelas são calculados a partir destes valores.' }), caixa('exibir_valores', 'Mostrar valores no site', 'O conselho só permite a partir de 23/01/2027.'),
    longo('convenios', 'Convênios', { opcional: true, rows: 2, ajuda: 'Resposta à pergunta “Você atende convênio?”.' })]],
  ['Privacidade e termos', [t('contato_privacidade', 'Responsável pela privacidade', { ajuda: 'Nome e e-mail.' }), longo('texto_privacidade', 'Política de privacidade', { rows: 10, ajuda: 'Enquanto estiver vazia, o site mostra um modelo marcado para revisão.' }),
    t('versao_privacidade', 'Versão da política', { ajuda: 'Mude sempre que mudar o texto.' }), longo('texto_termos', 'Termos de uso', { rows: 10, ajuda: 'Enquanto estiver vazio, o site mostra um modelo marcado para revisão.' })]],
];

const area = $('#area');
let sujo = false;
avisarAoSair(() => sujo);
carregar(area, () => api.get('/admin/configuracao'), (config) => {
  const falta = el('div');
  const mostrarFalta = () => {
    const nomes = Object.entries(OBRIGATORIAS).filter(([c]) => !config[c]).map(([, nome]) => nome);
    falta.replaceChildren(nomes.length ? alerta('aviso', `Antes de publicar o site, preencha: ${nomes.join(', ')}.`) : '');
  };
  mostrarFalta();
  const montar = (c) => (Array.isArray(c) ? el('div', { classe: 'dupla' }, c.map(montar)) : campo({ ...c, valor: c.tipo === 'tel' ? telefone(config[c.nome]) : config[c.nome] }));
  const form = el('form', { classe: 'formulario', input: () => { sujo = true; } }, falta,
    PARTES.map(([titulo, campos]) => el('fieldset', { classe: 'parte' }, el('legend', {}, titulo), campos.map(montar))),
    el('div', { classe: 'barra-salvar' }, el('button', { type: 'submit', classe: 'botao' }, 'Salvar configuração')));
  area.append(form);
  let antes = lerCampos(form);
  aoEnviar(form, { enviando: 'Salvando…', resumo: true, acao: async () => {
    const agora = lerCampos(form);
    // Só o que mudou: campo intocado não derruba o resto na validação.
    const mudou = Object.fromEntries(Object.entries(agora).filter(([c, v]) => v !== antes[c]));
    if (!Object.keys(mudou).length) { aviso('Nada mudou'); return; }
    config = await api.put('/admin/configuracao', mudou);
    antes = agora;
    sujo = false;
    mostrarFalta();
    aviso('Configuração salva');
  } });
});
