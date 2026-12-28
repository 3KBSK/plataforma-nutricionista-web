# Referências de design

Consulta em 27/12/2026. Li README, descrição e licença pela API do GitHub; não executei nem copiei código. "Só observar" quer dizer que a licença não permite reaproveitar aqui sem obrigações que não queremos.

## Os dois nomes sugeridos

### "Inspo design"

Provável: **[Nutlope/inspo](https://github.com/Nutlope/inspo)** (MIT, cerca de 1,2 mil estrelas), site [inspomcp.dev](https://inspomcp.dev). É um acervo de 2.320 páginas de 832 sites reais, com paleta, tipografia e um DESIGN.md de cada um, feito para agentes de código.

- **Bom:** referência de produto real, não de conceito.
- **Aproveitado:** o formato de DESIGN.md com papéis de cor, escala e estrutura; a comparação entre página genérica e página com direção.
- **Evitar:** o exemplo "com Inspo" do próprio README é papel creme com tipografia editorial, um dos clichês que queremos fugir. As capturas pertencem aos autores dos sites.
- **Limite:** li a página e o README. Não instalei o servidor MCP nem consultei o acervo.

Há ambiguidade: outros projetos têm nome parecido, como [Insposite](https://github.com/prasanjit-dey-ux/Insposite) (sem licença declarada) e [Inspo AI Studio](https://github.com/inspoai-studio/inspoai-studio) (licença não padrão). Se o dono pensava em outro, basta o link.

### "Horizonx"

Provável: **[HorizonX](https://horizonx.so)**, biblioteca comercial de componentes React/Tailwind, texturas e efeitos. No GitHub: [horizonx-agent-plugin](https://github.com/Mdx2025/horizonx-agent-plugin) (MIT, exige assinatura ativa) e [horizonx-drops](https://github.com/Mdx2025/horizonx-drops) (licença própria "HorizonX Drops 1.0", uso livre em produto final, sem redistribuir como biblioteca; um item é MIT).

- **Bom:** efeitos que pausam fora da tela e respeitam movimento reduzido.
- **Aproveitado:** só essas duas regras de comportamento.
- **Evitar:** os itens gratuitos são orbe de plasma, sol em chamas e laço de vidro em WebGL. Pedem React 19 e não têm relação com comida ou consulta.
- Não confundir com [Horizon UI](https://github.com/horizon-ui/horizon-tailwind-react) (MIT), painel administrativo em React, nem com os vários repositórios "HorizonXI", de um jogo.

## Repositórios e sites

| Referência | Licença | O que é bom | O que aproveitamos | O que evitar |
|---|---|---|---|---|
| [NHS digital service manual](https://github.com/nhsuk/nhsuk-service-manual) e [design system](https://service-manual.nhs.uk/design-system) | MIT | Interface de saúde pública com foco em clareza e acesso | Uma decisão por vez, erro com resumo no topo, situação em palavras | A aparência institucional azul |
| [GOV.UK Design System](https://github.com/alphagov/govuk-design-system) | MIT | Padrões de formulário documentados | Rótulo visível, "(opcional)" escrito, foco de alto contraste | Copiar o visual ou a marca |
| [Cal.diy](https://github.com/calcom/cal.diy) (edição aberta do Cal.com) | MIT | Agendamento com dia, hora e resumo na mesma tela | A ordem dia, horário, resumo; horários antes do cadastro | Excesso de opções de fuso e integração |
| [Easy!Appointments](https://github.com/alextselegidis/easyappointments) | GPL-3.0, só observar | Agenda própria para serviço local | Fluxo tipo, horário, dados, confirmação | Assistente em telas separadas, que esconde a escolha anterior |
| [Mealie](https://github.com/mealie-recipes/mealie) | AGPL-3.0, só observar | Planejamento de refeições com comida no centro | Refeição como unidade do plano | Grade de cards com foto por receita |
| [wger](https://github.com/wger-project/wger) | AGPL-3.0, só observar | Plano nutricional e registro de medidas | Histórico em tabela por data | Peso e macros como protagonistas |
| [NutriPlan](https://github.com/matheuskroska/NutriPlan) | Não declarada, só observar | Projeto brasileiro com agenda, paciente e plano | Confirma que as três partes convivem num só produto | Painel dominado por macronutrientes |
| [Tabler](https://github.com/tabler/tabler) | MIT | Densidade boa para tela de trabalho | Alturas de linha e hierarquia do painel | Fileira de cartões de número com minigráfico |
| [Phosphor Icons](https://github.com/phosphor-icons/core) | MIT | Família ampla, com panela, tigela e talheres | 61 ícones no sprite; base da grade dos utensílios | Misturar pesos ou outra família |
| [Londrina](https://github.com/marcelommp/Londrina-Typeface) | OFL 1.1 | Letra brasileira de rua, com acentos completos | Títulos do site público | Texto pequeno, painel, número clínico |
| [Asap](https://github.com/Omnibus-Type/Asap) | OFL 1.1 | Legível na tela, algarismos tabulares | Toda a interface | Usar itálico para destaque |
| [linear() no MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/easing-function/linear) | documentação | Mola em CSS puro | `--mola-botao` e `--mola-aba` | Biblioteca de animação para isso |

As pesquisas públicas de alimentação usam medida caseira como linguagem corrente (concha, escumadeira, colher), por exemplo o [Guia Alimentar de bolso](https://www.fsp.usp.br/lcsoabcpaulista/wp-content/uploads/2021/08/guiadebolso2018.pdf) e a [lista da UFG](https://arquivos.sistemas.ufg.br/arquivos/202323520705d426578949a3badfbf988/Medidas_caseiras_atualizada.pdf). Vi esses documentos em resultados de busca, sem ler por inteiro; não tirei deles nenhuma equivalência em gramas. Daí saiu a assinatura do site.

## Fotos

Todas do Wikimedia Commons, baixadas para o projeto. Conferidas no olho, sem pessoas e sem embalagem de alimento. A placa de cartão e as caixas com marca que apareciam na foto do mercado ficaram fora do corte.

| Arquivo | Original e autor | Licença | Alteração |
|---|---|---|---|
| `salada-*.webp` | [Side salad at Sainsbury's Low Hall, top view](https://commons.wikimedia.org/wiki/File:Side_salad_at_Sainsbury%27s_Low_Hall,_Chingford,_London_1_top_view.jpg), Acabashi | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Recorte circular, luz corrigida, prato redesenhado em branco e folhas da própria foto repetidas em camadas para encher o prato |
| `prato-calcada-*.webp` (sem uso desde 27/12) | [Feijoada à brasileira 3](https://commons.wikimedia.org/wiki/File:Feijoada_%C3%A0_brasileira_3.jpg), Wilfredo Rodríguez (Wilfredor) | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | Recorte circular, redução |
| `feira-verduras-*.webp` (sem uso desde 27/12) | [Mercado Municipal (São Paulo) 02](https://commons.wikimedia.org/wiki/File:Mercado_Municipal_(S%C3%A3o_Paulo)_02.jpg), Wilfredo Rodríguez (Wilfredor) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Corte, redução |
| `almoco-prato-vazio-*.webp` | [Arroz feijão salada frango frito e ovo frito](https://commons.wikimedia.org/wiki/File:Arroz_feij%C3%A3o_salada_frango_frito_e_ovo_frito,20221021_121356.jpg), Tet | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | Redução |

Crédito obrigatório na home: "Foto da salada: Acabashi, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), modificada", com o nome ligando ao original. A versão modificada segue a mesma licença. É uma montagem: não apresentar como prato real de paciente.

## Fontes e desenhos

| Arquivo | Origem | Licença |
|---|---|---|
| `fonts/londrina-solid-latin-400.woff2` | pacote `@fontsource/londrina-solid` 6.0.0, sem alteração | OFL 1.1, `fonts/OFL-LondrinaSolid.txt` |
| `fonts/asap-latin-wght.woff2` | pacote `@fontsource-variable/asap` 6.0.1, sem alteração | OFL 1.1, `fonts/OFL-Asap.txt` |
| `icones.svg`, símbolos `i-*` | pacote `@phosphor-icons/core` 2.1.1, regular | MIT, `icones-LICENCA.txt` |
| `icones.svg`, símbolos `m-*` | desenhados para este projeto | do projeto |
| `frutas/*.svg`, `onda.svg` | desenhados para este projeto | do projeto |
| `marca.svg`, `logo.svg`, `favicon.svg` | desenhados para este projeto; letras da Londrina Solid em curvas | do projeto |
