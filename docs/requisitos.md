# Requisitos

> Mudou em 28/12/2026: atendimento só presencial no site (a teleconsulta continua no servidor, sem tela), pessoas de 19 a 59 anos, horários fixos por tipo de consulta e página de planos. Onde o texto abaixo disser outra coisa, vale esta nota.

Pesquisa feita em 27/12/2026. Escopo: site público, agendamento, área do paciente e painel da nutricionista. HTML/CSS/JS puro, Node 24 + Express, SQLite local. Sem pagamento online e sem serviço externo obrigatório.
Marcadores entre colchetes são dados que só a dona fornece (seção 8). **[decisão]** indica escolha minha, não exigência legal. Isto não substitui parecer jurídico.

## 1. Quem visita e o que quer resolver

| Quem | Quer resolver | O site responde com |
|---|---|---|
| Pessoa buscando a primeira consulta | "É confiável? Como funciona? Tem horário?" | Nome e CRN visíveis, etapas da consulta, horários reais |
| Pessoa com diagnóstico ou exame alterado | "Ela atende o meu caso? O que levo?" | Lista de atendimentos, o que levar, limite claro com o médico |
| Pessoa de outra cidade | "Online funciona? É permitido?" | Como é a teleconsulta e quando o presencial é melhor |
| Paciente atual | "Cadê meu plano? Quando volto? Preciso remarcar" | Plano atual e próxima consulta na primeira tela após o login |
| Nutricionista | "Quem atendo hoje e o que essa pessoa me contou?" | Agenda do dia com atalho para pré-consulta, plano e evolução |

## 2. Páginas públicas (textos utilizáveis)

Fixo em todas: cabeçalho com **[Nome da nutricionista], Nutricionista, CRN-[região] [número]**, menu (Início, Sobre, Atendimento, Dúvidas, Contato), botão "Agendar consulta" e link "Entrar". No rodapé: nome e CRN, endereço, e-mail, WhatsApp, Privacidade e Termos.

### Início `/`
- **Título:** "Comer bem precisa caber na sua rotina."
- **Apoio:** "Consultas de nutrição em [Cidade] e online. O plano parte do que você já come, dos seus horários e dos seus exames."
- **Ações:** "Agendar consulta" e "Como funciona a consulta".
- **Para quem:** "Pressão, glicose ou colesterol alterados", "Desconfortos digestivos", "Mudança de peso com acompanhamento", "Alimentação vegetariana", "Rotina de treino", "Organizar a comida da semana". Exibir só o que a dona confirmar.
- **Como funciona:** 1. "Você escolhe o horário e responde à pré-consulta." 2. "Na consulta, conversamos sobre rotina, saúde e preferências, e faço a avaliação nutricional." 3. "Seu plano fica na área do paciente, com substituições." 4. "No retorno, revisamos o que funcionou e ajustamos o resto."
- **Presencial ou online:** "No consultório, faço as medidas corporais. Online, conversamos por vídeo e as medidas são informadas por você. Se o seu caso pedir avaliação presencial, eu aviso."
- **Fechamento:** "Veja os horários livres. Você pode remarcar pela área do paciente até 24 horas antes."

### Sobre `/sobre`
- "Sou [Nome da nutricionista], nutricionista formada pela [Instituição] em [ano], inscrita no CRN-[região] sob o nº [número]."
- "Atendo adultos no consultório em [Bairro, Cidade] e por teleconsulta. Trabalho com metas pequenas, revistas a cada retorno. Não entrego cardápio pronto: a comida da sua casa entra na conversa."
- Formação: lista [curso, instituição, ano]. "Especialista em" só com título reconhecido pelo CFN e registrado no CRN.
- Foto real da dona. Sem foto enviada, omitir; não usar pessoa de banco de imagens como se fosse ela.

### Atendimento `/atendimento`
- **Primeira consulta (60 min):** "Conversamos sobre histórico de saúde, rotina, sono, exames e relação com a comida. Faço a avaliação nutricional e definimos as primeiras metas."
- **Retorno (45 min):** "Revisamos as metas, atualizamos medidas quando fizer sentido e ajustamos o plano."
- **O que levar:** "Exames recentes, lista de remédios e suplementos e, se puder, anotações do que comeu em três dias."
- **Teleconsulta:** "Escolha um lugar reservado e com boa conexão. Antes da primeira teleconsulta, você lê e aceita o termo de consentimento. A consulta não pode ser gravada nem por mim nem por você." Se a dona tiver cadastro: "Meu cadastro no e-Nutricionista pode ser consultado no site do CFN."
- **Limites:** "A consulta de nutrição não substitui atendimento médico. Em uma emergência, ligue 192 (SAMU)."
- **Valores:** até 22/01/2027: "Para saber o valor da consulta, fale comigo pelo WhatsApp ou e-mail." Ver seção 7.

### Dúvidas `/duvidas`
- **Vou sair com uma dieta pronta?** "Você sai com metas combinadas. O plano aparece na sua área do paciente em até [X] dias úteis."
- **Vou ter que cortar tudo o que gosto?** "Não é o ponto de partida. Restrições só entram quando há motivo de saúde, e eu explico qual."
- **Em quanto tempo vejo resultado?** "Varia de pessoa para pessoa. Não prometo prazo nem número na balança."
- **Você atende convênio?** "[Resposta da dona]. Posso emitir recibo para você pedir reembolso, conforme as regras do seu plano."
- **Posso remarcar?** "Sim, pela área do paciente até 24 horas antes. Depois disso, fale comigo diretamente."
- **Atende crianças e adolescentes?** "O agendamento pelo site é para maiores de 18 anos. Para menores, o responsável deve falar comigo."
- **Quem vê minhas informações?** "Eu, para cuidar do seu atendimento. Ninguém recebe seus dados sem sua autorização, salvo obrigação legal."

### Contato `/contato`
Endereço, mapa por link (não incorporado), horários, WhatsApp e e-mail. Aviso: "Não envie exames nem detalhes de saúde pelo WhatsApp. Use a pré-consulta na área do paciente." Sem formulário na v1 **[decisão]**: cria caixa de spam e outro lugar com dados.

### Agendar `/agendar`
Tipo → modalidade → dia e horário → entrar ou criar conta → revisar e confirmar. Horários aparecem **antes** do cadastro. Sem vaga: "Não há horários livres nesta semana. Veja a próxima ou fale comigo."

### Privacidade `/privacidade` e Termos `/termos`
Privacidade: quem é a controladora, quais dados, para quê, base legal, tempo de guarda, direitos, canal de pedidos, incidentes. Termos: uso da conta, remarcação, limites do atendimento. Textos revisáveis pela dona e com data de versão.

## 3. Funções

### ESSENCIAL (v1)

**Visitante**
| ID | Função | Critério de aceite |
|---|---|---|
| V1 | Ler páginas públicas | Todas abrem sem login, em 360 px e em desktop, sem rolagem horizontal; nome e CRN vêm da configuração |
| V2 | Ver horários livres | A lista nunca mostra horário passado, bloqueado, ocupado ou fora da antecedência; não revela quem ocupa |
| V3 | Criar conta | E-mail repetido não cria segunda conta nem expõe dados da existente; menor de 18 é recusado com orientação de contato; exige aceite da privacidade |
| V4 | Falar por WhatsApp | O link abre a conversa com texto neutro, sem dado de saúde; sem número configurado, o botão some |
| V5 | Conferir documento | `/verificar` com código válido mostra só "documento autêntico", data, versão, nome e CRN da nutricionista; nunca dado do paciente |

**Paciente**
| ID | Função | Critério de aceite |
|---|---|---|
| P1 | Entrar, sair, trocar senha | Sair invalida a sessão no servidor; tentativas repetidas são limitadas; o erro não revela se o e-mail existe |
| P2 | Agendar | Dois pedidos simultâneos no mesmo horário: um confirma, o outro recebe "Esse horário acabou de ser ocupado" e vê alternativas |
| P3 | Remarcar e cancelar | Funciona até 24 h antes; depois, o servidor recusa e mostra o contato; cancelar libera o horário na hora; remarcar é atômico |
| P4 | Preencher a pré-consulta | Salva rascunho e reabre com os dados; só envia com obrigatórios e consentimento de saúde; após enviar, fica somente leitura até a nutricionista reabrir |
| P5 | Ver plano atual e anteriores | Vê só planos publicados e só os próprios; trocar o ID na URL devolve 404 |
| P6 | Imprimir o plano e confirmar recebimento | Impressão A4 com paciente, data, nome, CRN, contato e código; "Recebi o plano" grava data e hora |
| P7 | Aceitar o termo de teleconsulta | Sem aceite da versão atual, a consulta online não é confirmada; ficam gravados versão, data e hora |
| P8 | Baixar meus dados e pedir exclusão | Baixa JSON só com os próprios dados; o pedido aparece no painel com data e situação; o aceite de comunicação opcional pode ser revogado |

**Nutricionista**
| ID | Função | Critério de aceite |
|---|---|---|
| N1 | Entrar com dois fatores | Senha + código TOTP local; sem o código não acessa nenhuma rota do painel; há códigos de recuperação |
| N2 | Ver agenda do dia e da semana | Mostra horário, paciente, tipo, modalidade, pré-consulta enviada ou não; muda situação para realizada, faltou ou cancelada |
| N3 | Definir disponibilidade e bloqueios | Alterar a grade não apaga consulta marcada; bloquear período com consulta avisa e lista os conflitos |
| N4 | Marcar, remarcar e cancelar por um paciente | Pode ignorar antecedência, nunca o conflito de horário |
| N5 | Buscar e cadastrar pacientes | Busca por nome, e-mail ou telefone; cadastro manual gera link de ativação de uso único, válido por 72 h |
| N6 | Gerar link de nova senha | Como não há e-mail automático, a nutricionista confere a identidade e envia o link de uso único (1 h); o uso encerra as sessões antigas |
| N7 | Ler e reabrir a pré-consulta | Abre a partir da consulta; reabrir preserva a versão enviada |
| N8 | Registrar evolução | Rascunho editável; após finalizar, não edita: correção vira adendo com data; IMC calculado de peso e altura |
| N9 | Montar e publicar plano | Rascunho invisível ao paciente; publicar cria versão nova sem alterar a antiga; permite duplicar plano |
| N10 | Anexar link de vídeo à consulta | Aceita só `https://`; o paciente vê no dia da consulta |
| N11 | Tratar pedidos de dados | Atender ou recusar com motivo; prontuário em período de guarda não é apagado |
| N12 | Editar dados do consultório | Alterar CRN, contato, endereço, valores e durações muda o site sem mexer em código |

**Do sistema**: trilha de acesso a dados de saúde (quem, quando, o quê, sem o conteúdo), rotina de backup do SQLite documentada e testada, dados de demonstração claramente fictícios e fora de produção.

### DEPOIS
Lembrete automático por e-mail ou WhatsApp; upload de exames; busca de alimentos e cálculo pela TACO; diário alimentar; gráficos de evolução; blog; atendimento a menores com conta do responsável; lista de espera; recibo; secretária com acesso limitado; arquivo .ics; TOTP opcional para pacientes.

### NÃO FAZER
- Pagamento online, cupons, promoções, sorteios, contagem regressiva, "últimas vagas".
- Depoimentos, notas, contador de pacientes, "antes e depois", quiz ou calculadora de peso ideal.
- Plano ou diagnóstico gerado por IA; chat clínico em tempo real; gravação de consulta.
- Loja ou indicação de marcas; vários profissionais; app nativo.
- Rastreadores de anúncio (Pixel, Analytics) em qualquer página; dados de saúde em URL, log ou link de WhatsApp.

## 4. Regras de agenda **[decisão, valores configuráveis]**

| Regra | Valor inicial |
|---|---|
| Fuso | `America/Sao_Paulo`; gravar em UTC |
| Primeira consulta | 60 min + 15 min de intervalo |
| Retorno | 45 min + 15 min de intervalo |
| Início dos horários | A cada 15 min dentro da janela; consulta + intervalo cabem inteiros nela |
| Grade | Por dia da semana: início, fim, modalidade (presencial, online, ambas). Exemplo a trocar: seg a sex, 9h–12h e 14h–18h |
| Antecedência mínima / máxima | 12 h / 60 dias |
| Cancelar ou remarcar pelo site | Até 24 h antes do início; exatamente 24 h ainda vale |
| Consultas futuras por paciente | 1 pelo site; a nutricionista pode marcar mais |
| Retorno pelo site | Só com consulta **realizada** nos últimos 6 meses; senão, oferecer "Primeira consulta" |
| Falta ou cancelamento tardio | Só registrar. Sem multa automática |

- **Conflito:** dois intervalos `[início, fim + intervalo)` não se sobrepõem se um termina quando o outro começa. Conferir e gravar na mesma transação, no servidor. Há uma só nutricionista: presencial e online concorrem pela mesma agenda.
- **Situações:** `agendada` → `realizada`, `faltou`, `cancelada_paciente`, `cancelada_nutricionista`. Só `agendada` e `realizada` ocupam horário. Reservar já confirma; não há aprovação manual.
- **Remarcar** mantém a consulta e registra a data anterior no histórico.
- Alterar durações não mexe em consultas existentes (gravar início, fim e intervalo em cada uma).

## 5. Campos

`*` = obrigatório. Medidas em kg e cm, com vírgula aceita na digitação.

### Cadastro
nome completo*; nome social; e-mail* (único); telefone com DDD*; data de nascimento* (18+); senha* (mín. 12 caracteres); aceite da privacidade* (versão, data); aceita comunicações (desmarcado).
Só na área logada, para o prontuário: sexo; gênero; estado civil; profissão; cidade/UF; contato de emergência. **CPF não é pedido na v1** (minimização); pedir só se houver recibo.

### Pré-consulta (anamnese)
1. **Objetivo:** motivo da consulta*; o que já tentou; o que espera do acompanhamento.
2. **Saúde:** condições diagnosticadas* (diabetes, hipertensão, colesterol, tireoide, renal, hepática, gastrointestinal, outra, nenhuma); cirurgias; histórico familiar; gestante ou amamentando* (sim, não, não se aplica); remédios em uso*; suplementos; alergias* e intolerâncias* (texto ou "nenhuma").
3. **Relação com a comida:** já teve ou suspeita de transtorno alimentar (sim, não, prefiro conversar na consulta); comentário. Texto de apoio: "Responda só o que se sentir confortável."
4. **Medidas (opcional):** peso informado; altura; mudança de peso nos últimos 6 meses. Marcar como **autorreferidas**.
5. **Rotina:** horários de acordar e dormir; qualidade do sono (boa, regular, ruim); trabalho/estudo; atividade física (qual, vezes por semana, duração); água por dia; funcionamento intestinal; álcool; tabaco.
6. **Alimentação:** padrão (onívora, vegetariana, vegana, outro); refeições por dia; o que comeu ontem* (café, lanche, almoço, lanche, jantar, ceia); do que gosta; do que não gosta; quem cozinha; refeições fora por semana; orçamento ou restrição religiosa/cultural.
7. **Exames:** resultados que quer informar (texto; upload fica para depois).
8. **Consentimento*:** caixa própria, desmarcada: "Autorizo [Nome da nutricionista] a usar os dados de saúde que informei para meu atendimento nutricional." Ao lado, link da privacidade.

### Plano alimentar
paciente*; título*; versão (automática); situação (rascunho, publicado, substituído); data de publicação; vigência; objetivo; orientações gerais; meta de água; fibra, consistência, energia (kcal), proteína, carboidrato e gordura (opcionais, digitados pela nutricionista, com opção de ocultar do paciente); código verificador; recebido em.
- **Refeição*:** nome, horário, ordem, observação. **Item*:** alimento, medida caseira, gramas ou ml (opcional), ordem. **Substituições:** texto por item.
- Vínculo à avaliação: consulta ou evolução de origem. A Res. 594/2017 pede na prescrição do prontuário data, horário e características da dieta (energia, consistência, macro e micronutrientes, fracionamento); valores ocultos ao paciente ainda ficam no registro.

### Evolução (prontuário)
paciente*; consulta; data e hora*; tipo* (primeira, retorno, adendo); modalidade; relato do paciente*; triagem/nível de assistência; peso, altura, IMC (calculado), cintura, quadril, % de gordura e método; origem das medidas (aferida, autorreferida); exame físico nutricional; exames bioquímicos (nome, valor, unidade, data); diagnóstico nutricional*; conduta*; metas (texto, situação); próximo retorno sugerido; encerramento (alta, abandono, óbito); anotação privada (excluída da cópia automática e sinalizada para avaliação da nutricionista quando houver pedido de prontuário).
Autoria automática: nome, profissão, CRN, data e hora da finalização.

## 6. LGPD e prontuário

- Dado de saúde é **sensível** ([LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm), art. 5º, II). Bases possíveis: consentimento específico e destacado (art. 11, I), obrigação legal (art. 11, II, a) e tutela da saúde por profissional (art. 11, II, f). O consentimento é registrado mesmo assim: transparência e prova. Autorização genérica é nula (art. 8º).
- **Revogar ou excluir** (arts. 16 e 18): apagar o que depende só de consentimento (comunicações, conta sem atendimento, rascunhos). Conteúdo de prontuário é conservado por obrigação legal; a conta pode ser desativada. Texto: "Encerramos seu acesso. O prontuário fica guardado pelo prazo exigido e não será usado para outra finalidade."
- **Guarda:** [Res. CFN 594/2017](https://cfn.org.br/wp-content/uploads/resolucoes/Res_594_2017.htm): prontuário eletrônico pode ser eliminado após 20 anos do último registro; responsabilidade da nutricionista no consultório próprio. A [Lei 13.787/2018](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/L13787.htm), art. 6º, também fala em 20 anos. A v1 não apaga prontuário automaticamente.
- A Res. 594/2017 pede **no mínimo dois níveis de garantia de segurança** no prontuário eletrônico. Interpreto como senha + segundo fator no painel; a norma não detalha.
- O prontuário pertence ao paciente, que pode pedir cópia. A v1 atende pelo painel (N11); o download P8 traz cadastro, pré-consulta, planos, consultas e consentimentos e explica como pedir a evolução.
- **Contato de privacidade** visível. Agente de pequeno porte pode dispensar o encarregado se tiver canal de contato ([Res. CD/ANPD 2/2022](https://www.normasbrasil.com.br/norma/resolucao-2-2022_426801.html), art. 11), mas perde o benefício em tratamento de alto risco (arts. 3º e 4º), e dado sensível é um dos critérios. Por segurança, publicar nome e e-mail do responsável.
- **Incidente:** comunicar ANPD e titulares em 3 dias úteis quando houver risco ou dano relevante ([ANPD](https://www.gov.br/anpd/pt-br/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis)).
- HTTPS em produção; banco e backups fora da pasta pública e com acesso restrito; nenhum dado real em teste.

## 7. Regras do conselho

**Qual código vale:** hoje (27/12/2026), a [Res. CFN 599/2018](https://cfn.org.br/wp-content/uploads/resolucoes/Res_599_2018.html). O novo código, [Res. CFN 856/2026](https://www.legisweb.com.br/legislacao/?id=494878), só vale a partir de **23/01/2027**, por força da [Res. CFN 858/2026](https://legismap.com.br/leis-e-normas/resolucao-cfn-n-858-de-20-07-2026). O site deve cumprir os dois. Teleconsulta: [Res. CFN 760/2023](https://legismap.com.br/leis-e-normas/resolucao-cfn-n-760-de-22-10-2023).

| Tema | Regra | No site |
|---|---|---|
| Identificação | Informar profissão, nome e CRN (599, art. 21; 856, art. 24, inclusive em meio virtual) | Cabeçalho ou rodapé de todas as páginas, plano e teleconsulta; o servidor alerta se o CRN estiver vazio |
| Antes e depois, corpo | Proibido divulgar imagem corporal ligada a resultados, sua ou de terceiros, **mesmo com autorização** (599, art. 58). O novo veda resultados na divulgação de técnicas: imagens, composição corporal, exames, gráficos, inclusive de IA (856, art. 69, § 2º) | Sem fotos de corpo, balança ou fita métrica, sem gráfico de peso nem caso de paciente na área pública |
| Depoimentos | Nenhum dos dois códigos cita a palavra. Risco por sensacionalismo, garantia e resultados; orientação atribuída ao CRN-3 desaconselha expor depoimentos ([Nutritotal](https://nutritotal.com.br/pro/como-o-nutricionista-deve-se-comportar-na-internet-e-redes-sociais/)) | Sem seção de depoimentos, estrelas ou nota do Google |
| Preço | **Até 22/01/2027:** vedado usar honorários como publicidade (599, art. 57). **Desde 23/01/2027:** permitido divulgar, com identificação e sem termos que iludam (856, art. 68) | `exibir_valores` desligado. A dona pode ligar a partir de 23/01/2027; o servidor recusa antes. Exibição simples, sem destaque |
| Promoção e sorteio | Vedados nos dois (599, art. 57; 856, art. 68, III) | Sem desconto, pacote promocional, cupom, "primeira consulta grátis" |
| Promessa | Vedado garantir resultado, exclusividade ou usar mensagem enganosa (599, art. 56; 856, art. 69, § 6º) | Sem "emagreça X kg", "definitivo", "o melhor método"; dizer que resultados variam |
| Título | Vedado usar titulação que não possui ou fora do rol do CFN (856, art. 24, § 2º) | Campo de especialidade opcional; vazio não aparece |
| Marcas | Vedado indicar ou associar imagem a marcas, com exceções (599, art. 60; 856, art. 74) | Fotos de comida sem embalagem ou logotipo; sem parceiros |
| IA | Vedado simular pessoas reais ou resultados clínicos (856, art. 38); informar uso de IA em comunicações e materiais (art. 37) | Sem pessoas geradas por IA; se houver ilustração de IA, informar |
| Teleconsulta | Cadastro no e-Nutricionista antes de atender (760, art. 5º); termo aceito antes do primeiro atendimento e comprovante enviado e guardado; sem gravação (art. 9º); documentos identificados, com assinatura eletrônica e/ou código verificador e recebimento confirmado (art. 10) | `teleconsulta_ativa` desligada até a dona confirmar o cadastro; P6, P7 e V5 |

Menores de 16 anos desacompanhados em teleconsulta exigem autorização do responsável ([Manual CFN, rev. 2026](https://cfn.org.br/wp-content/uploads/2026/09/Manual-Pratico-de-Telenutricao-CFN-2024-rev.2026.pdf)). A v1 evita o caso ao aceitar só maiores de 18.

**Sem confirmação:** texto integral do termo (Anexo I da Res. 760), que a dona deve copiar da fonte oficial; se a Res. 594 e a 760 tiveram alteração posterior (não achei nenhuma, mas não há certidão disso); prazo em dobro de incidente para pequeno porte (fontes secundárias; usar 3 dias úteis); posição formal do CRN da região sobre depoimentos. As Res. 856, 858 e 760 foram lidas em repositórios jurídicos, não no DOU. Conferir com o CRN antes de publicar.

## 8. Configuração que só a dona fornece

Nada disso pode ser inventado. Enquanto faltar, mostrar o marcador em desenvolvimento e impedir a publicação se faltar item com `*`.

- `nome_profissional`*, `crn_regiao`*, `crn_numero`*, `email_contato`*, `contato_privacidade`* (nome e e-mail)
- `whatsapp`, `telefone`, `endereco` (rua, número, bairro, cidade, UF, CEP), `link_mapa`, `instagram`, `dominio`
- `foto_perfil`, `biografia`, `formacao`, `especialidade_registrada`
- `teleconsulta_ativa`, `cadastro_enutricionista` (sim/não), `termo_teleconsulta` (texto e versão), ferramenta de vídeo
- `grade_semanal`, durações, intervalos, antecedência, prazo de cancelamento, prazo de entrega do plano
- `preco_basico`, `preco_intermediario`, `preco_avancado`, `taxa_cancelamento`, `exibir_valores`, `convenios`, CPF/CNPJ para privacidade e recibo
- Textos finais de privacidade e termos, revisados

## 9. Referências de produto

Verifiquei README ou descrição, não o código. **Sem licença declarada = só observar, não copiar.**

| Projeto | Licença | O que aproveitar |
|---|---|---|
| [Easy!Appointments](https://github.com/alextselegidis/easyappointments) | GPL-3.0 | Referência madura de agendamento próprio; não copiar código para projeto de outra licença |
| [NutriHub](https://github.com/ErikAlexandreKestring/NutriHub) | Não declarada | Paciente vê o plano do dia, agenda e remarca; TACO na montagem do plano |
| [Nutri-Pal](https://github.com/noora-noureldin2000/Nutri_Pal) | MIT | Ficha de avaliação, plano para impressão A4, registro de progresso |
| [nutri-app](https://github.com/aaroncferrer/nutri-app) | Não declarada | Consultas futuras e passadas com o registro de cada uma |
| [NutriPlan](https://github.com/matheuskroska/NutriPlan) | Não confirmada | Remarcação pelo paciente e histórico alimentar |
| [Dotnet-Dietitian](https://github.com/ibrahimkahramann/Dotnet-Dietitian) | MIT | Papéis separados, histórico de consultas e planos |
| [tabela_taco](https://github.com/marcelosanto/tabela_taco), [taco-api](https://github.com/raulfdm/taco-api) | MIT | Alimentos brasileiros em JSON/API, para a fase DEPOIS |

[Dietbox](https://www.capterra.com/p/216141/Dietbox/) e WebDiet, comerciais, giram em torno do mesmo núcleo: plano, agenda e acesso do paciente. É o núcleo desta v1.
