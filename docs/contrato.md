# Contrato técnico (v1)

Escopo funcional: `docs/requisitos.md` (IDs V1–V5, P1–P8, N1–N12). Visual: `DESIGN.md`. Este arquivo decide o que os dois não decidem. Em conflito de rota ou campo, vale este.

## Pilha
Node 24, ESM, Express 5, `node:sqlite`, `node:crypto` (scrypt, TOTP, tokens). Dependência de produção: só `express`. Front sem framework e sem build. Testes: `node --test`. Configuração por variáveis de ambiente (`.env.example`), carregadas com `node --env-file-if-exists=.env`.

## Pastas e donos
| Caminho | Dono |
|---|---|
| `src/db/` (schema.sql, index.js, seed-demo.js, criar-admin.js, backup.js) | banco |
| `src/auth/` (senha, sessão, TOTP, limitador, middlewares, rotas `/api/auth/*`), `tests/auth*.test.js`, `tests/db*.test.js` | banco |
| `src/app.js`, `src/server.js`, `src/rotas/`, `src/servicos/`, `src/paginas.js`, `package.json`, `.env.example`, `.gitignore`, `README.md`, demais `tests/` | backend |
| `views/`, `public/css/` (menos tokens.css), `public/js/` | frontend |
| `public/assets/`, `public/css/tokens.css`, `DESIGN.md` | designer |

Banco em `data/site.db` (`DB_PATH` troca; testes usam `:memory:` ou pasta temporária). `data/` fora do git e nunca servida.

## Interface banco → backend
- `src/db/index.js`: `abrirBanco(caminho)` → `DatabaseSync` com schema aplicado, `foreign_keys=ON`, WAL, `busy_timeout`; `transacao(db, fn)` usa `BEGIN IMMEDIATE` com rollback.
- `src/auth/index.js`: `criarAuth(db, opcoes)` → `{ rotas, carregarSessao, exigirPaciente, exigirAdmin, criarLinkAcesso(usuarioId, tipo) }`, `tipo`: `ativacao` (72 h) ou `nova_senha` (1 h); devolve `{ caminho, expira_em }`.
- Após `carregarSessao`, `req.usuario = { id, nome, email, papel }` ou `null`; `papel`: `paciente` | `admin`.
- `src/app.js`: `criarApp({ db, agora = () => new Date(), producao })` devolve o app sem abrir porta. O relógio é injetado.
- `schema.sql` é a fonte dos nomes de tabelas e colunas. O dono do banco escreve esse arquivo **primeiro**.

## Páginas
O servidor lê `views/*.html`, resolve `<!-- incluir: parciais/nome.html -->` e troca `{{chave}}` pela configuração pública **com escape HTML**. Sem lógica no template. Se a chave estiver vazia, em desenvolvimento aparece o marcador `[nome da chave]`. Blocos opcionais: elemento com `data-config="chave"`; o servidor injeta em `<html>` o atributo `data-config-vazias="chave1 chave2"` e o JS/CSS esconde os vazios. Booleanos: string `true` ou vazia.

Públicas: `/`, `/sobre`, `/atendimento`, `/duvidas`, `/contato`, `/agendar`, `/privacidade`, `/termos`, `/verificar`, `/entrar`, `/criar-conta`, `/definir-senha` (token no fragmento `#`), 404.
Paciente: `/minha-area`, `/minha-area/pre-consulta`, `/minha-area/planos`, `/minha-area/planos/:id`, `/minha-area/conta`.
Admin: `/painel`, `/painel/pacientes`, `/painel/pacientes/:id`, `/painel/planos/:id`, `/painel/disponibilidade`, `/painel/pedidos`, `/painel/configuracao`.
Arquivo de cada uma em `views/`: `inicio.html`, `sobre.html`, ..., `paciente/inicio.html`, `paciente/pre-consulta.html`, `paciente/planos.html`, `paciente/plano.html`, `paciente/conta.html`, `painel/agenda.html`, `painel/pacientes.html`, `painel/paciente.html`, `painel/plano.html`, `painel/disponibilidade.html`, `painel/pedidos.html`, `painel/configuracao.html`, `404.html`. Área logada sem sessão: 302 para `/entrar?volta=<caminho local>`; `volta` só aceita caminho interno. Respostas logadas: `Cache-Control: no-store`.

## API
JSON em `snake_case`. Datas e horas em ISO UTC (`2027-01-10T12:00:00.000Z`); dias em `AAAA-MM-DD` no fuso `America/Sao_Paulo`. Sucesso devolve o objeto direto; listas em `{ "itens": [] }`. Erro: `{ "erro": { "codigo", "mensagem", "campos"?: { campo: mensagem } } }`. Status: 400 validação, 401 sem sessão, 403 papel errado, 404 inexistente ou de outra pessoa, 409 conflito, 429 limite.
CSRF: cookie `SameSite=Lax; HttpOnly` (`Secure` em produção) + toda escrita exige `Content-Type: application/json` e `Origin` igual ao do site. Campos desconhecidos são recusados (400). CSP sem `unsafe-inline`: nada de `<script>`, `<style>`, `style=""` ou `onclick` inline.

### Público e auth
- `GET /api/config` → `{ nome_profissional, crn_regiao, crn_numero, whatsapp, cidade, teleconsulta_ativa, exibir_valores, valor_primeira?, valor_retorno?, cancelamento_horas, duracao_primeira, duracao_retorno, versao_privacidade, versao_termo_teleconsulta }`
- `GET /api/horarios?tipo=primeira|retorno&modalidade=presencial|online&de=AAAA-MM-DD&dias=7` (máx. 14) → `{ dias: [{ dia, horarios: [inicio_iso] }], proximo_dia_livre }`
- `GET /api/verificar?codigo=` → `{ valido, publicado_em, versao, nome_profissional, crn }`
- `GET /api/auth/eu` → `{ usuario: null | {id,nome,email,papel} }`
- `POST /api/auth/criar-conta` `{ nome, nome_social?, email, telefone, nascimento, senha, aceite_privacidade: true, aceita_comunicacoes }` → 201 `{ usuario }` com sessão. E-mail repetido: 409 `conta_nao_criada` com mensagem genérica "Não foi possível criar a conta com estes dados. Se você já tem conta, entre ou fale com o consultório."
- `POST /api/auth/entrar` `{ email, senha }` → `{ usuario }` ou, para admin, `{ precisa_totp: true }` (sessão parcial de 5 min, sem acesso a nada)
- `POST /api/auth/totp` `{ codigo }` (TOTP ou código de recuperação) → `{ usuario }`
- `POST /api/auth/sair` · `POST /api/auth/trocar-senha` `{ senha_atual, senha_nova }` · `POST /api/auth/definir-senha` `{ token, senha, aceite_privacidade? }` → `{ definida: true }`, sem abrir sessão (seguir para `/entrar`). O link é `/definir-senha#<token>`. Token de `ativacao` exige `aceite_privacidade: true`: sem ele, 400 `aceite_necessario` com `campos.aceite_privacidade`, sem gastar o token; com ele, grava o consentimento (versão e data) junto com a senha. Token de `nova_senha` ignora o campo

### Paciente (`/api/paciente`)
- `GET /resumo` → `{ proxima_consulta, consultas_anteriores: [], plano_atual, pre_consulta: { situacao }, termo_teleconsulta: { aceito, versao, texto } , pode_retorno }`
- Consulta: `{ id, tipo, modalidade, inicio, fim, situacao, pode_alterar, link_video? }` (`link_video` só no dia)
- `POST /consultas` `{ tipo, modalidade, inicio, aceite_termo_teleconsulta? }` → 201 Consulta; 409 `horario_ocupado` | `ja_tem_consulta`; 400 `termo_necessario`
- `POST /consultas/:id/remarcar` `{ inicio }` · `POST /consultas/:id/cancelar` `{}`; fora do prazo 409 `fora_do_prazo`
- `GET /pre-consulta` → `{ situacao: rascunho|enviada|reaberta|nenhuma, respostas, enviada_em }` · `PUT /pre-consulta` `{ respostas }` (rascunho) · `POST /pre-consulta/enviar` `{ respostas, consentimento_saude: true }`
- `GET /planos` → itens `{ id, titulo, versao, publicado_em, atual }` · `GET /planos/:id` → Plano sem valores ocultos · `POST /planos/:id/recebido`
- `GET /conta` · `PUT /conta` (telefone, nome_social, aceita_comunicacoes, sexo, genero, estado_civil, profissao, cidade_uf, contato_emergencia) · `GET /meus-dados` (download JSON) · `GET|POST /pedidos` `{ tipo: exclusao|copia_prontuario|correcao, mensagem? }`

`respostas` da pré-consulta, chaves: `motivo*, ja_tentou, expectativa, condicoes*[] (diabetes, hipertensao, colesterol, tireoide, renal, hepatica, gastrointestinal, outra, nenhuma), condicoes_outra, cirurgias, historico_familiar, gestante_amamentando* (sim|nao|nao_se_aplica), remedios*, suplementos, alergias*, intolerancias*, transtorno_alimentar (sim|nao|prefiro_conversar), transtorno_comentario, peso_kg, altura_cm, mudanca_peso, acorda, dorme, sono (boa|regular|ruim), trabalho, atividade_fisica, agua, intestino, alcool, tabaco, padrao_alimentar (onivora|vegetariana|vegana|outro), refeicoes_dia, ontem* { cafe, lanche_manha, almoco, lanche_tarde, jantar, ceia } (ao menos um), gosta, nao_gosta, quem_cozinha, refeicoes_fora, restricoes, exames`.

### Admin (`/api/admin`)
- `GET /agenda?de=&dias=` → itens Consulta + `{ paciente: {id,nome}, pre_consulta_enviada }`, `bloqueios: []`
- `POST /consultas` `{ paciente_id, tipo, modalidade, inicio }` · `PATCH /consultas/:id` `{ situacao?, inicio?, link_video? }`
- `GET|PUT /disponibilidade` `{ janelas: [{ dia_semana 0–6 (0=domingo), inicio "09:00", fim "12:00", modalidade presencial|online|ambas }] }`
- `GET /bloqueios` · `POST /bloqueios` `{ inicio, fim, motivo?, confirmar_conflitos? }` → 409 `ha_consultas` com `erro.conflitos` se não confirmado; não cancela consulta · `DELETE /bloqueios/:id`
- `GET /pacientes?busca=&pagina=` · `POST /pacientes` `{ nome, email, telefone, nascimento }` → `{ paciente, link_ativacao }` · `GET /pacientes/:id` → cadastro, consultas, planos, evoluções, pré-consulta · `POST /pacientes/:id/link-senha` `{ identidade_conferida: true }` → `{ link, expira_em }`
- `POST /pacientes/:id/pre-consulta/reabrir`
- `POST /pacientes/:id/evolucoes` · `PUT /evolucoes/:id` (só rascunho) · `POST /evolucoes/:id/finalizar` · `POST /evolucoes/:id/adendos` `{ texto }`. Campos: `tipo (primeira|retorno), consulta_id?, modalidade, relato*, triagem, peso_kg, altura_cm, cintura_cm, quadril_cm, gordura_pct, gordura_metodo, origem_medidas (aferida|autorreferida), exame_fisico, exames [{nome,valor,unidade,data}], diagnostico*, conduta*, metas [{texto,situacao: aberta|cumprida|revista}], proximo_retorno, encerramento (alta|abandono|obito), anotacao_privada`; `imc` calculado no servidor. Obrigatórios só ao finalizar.
- `POST /pacientes/:id/planos` `{ duplicar_de? }` · `GET|PUT /planos/:id` (PUT só rascunho) · `POST /planos/:id/publicar`. Plano: `{ id, paciente, titulo, versao, situacao (rascunho|publicado|substituido), publicado_em, vigencia_inicio, vigencia_fim, objetivo, orientacoes, meta_agua_ml, energia_kcal, proteina_g, carboidrato_g, gordura_g, fibra_g, consistencia, ocultar_valores, evolucao_id, codigo, recebido_em, refeicoes: [{ nome, horario, observacao, itens: [{ alimento, medida_caseira, quantidade, unidade g|ml, substituicoes }] }] }`
- `GET /pedidos` · `POST /pedidos/:id/responder` `{ situacao: atendido|recusado, motivo?, desativar_conta? }`
- `GET|PUT /configuracao`: chaves da seção 8 dos requisitos + durações, intervalo, antecedências, cancelamento, `versao_privacidade`. `exibir_valores: true` antes de 2027-01-23 → 400. `teleconsulta_ativa: true` exige `cadastro_enutricionista` e termo preenchido.

Toda leitura ou escrita de pré-consulta, evolução ou plano grava trilha (quem, quando, ação, tipo, id), sem conteúdo.

## Dados de demonstração
`npm run demo` recria **somente** `data/demo.db`: nutricionista e pacientes com nome obviamente fictício ("Paciente Exemplo Um"), consultas, planos com comida brasileira, faixa "demonstração" visível nas páginas via chave `modo_demo`. Imprime credenciais, segredo TOTP. Recusa rodar com `NODE_ENV=production`. `npm run criar-admin` cria a conta real, com segredo TOTP e códigos de recuperação mostrados uma vez.
