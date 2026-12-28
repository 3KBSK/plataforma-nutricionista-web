# Design

Escopo em `docs/requisitos.md`, rotas e dados em `docs/contrato.md`, valores em `public/css/tokens.css`. Em conflito de texto ou regra legal, vale `requisitos.md`. Em conflito visual, vale este arquivo.

## 1. Direção

- **Produto:** consulta de nutrição clínica, presencial e online, com o plano guardado na área do paciente.
- **Caráter:** direto, caloroso, bem servido.
- **Mundo:** horta e cozinha de casa: couve, broto, louça branca, goiaba madura, letra de feira.
- **Momentos:** o prato cheio de salada que gira sobre a couve; as quatro frutas que se abrem; a refeição escrita em utensílios.
- **Assinatura:** a **medida caseira**. Quantidade de comida sempre aparece com o desenho do utensílio (concha, escumadeira, colher, copo americano), com o conteúdo pintado de goiaba.

Verde por pedido do dono, com nome e peso de folha de couve. Fica fora: folhinha como logo, verde-menta, creme com serifa, trio de cards iguais, gradiente, brilho, emoji, selo, rótulo em caixa alta, frase com uma palavra colorida, seta no fim de botão, fita métrica, balança e corpo.

Regra de dose: o site público é cartaz; a área do paciente é louça; o painel é ferramenta. A cor e a letra de cartaz diminuem nessa ordem.

| | Público | Paciente | Painel |
|---|---|---|---|
| Londrina Solid | h1 e h2 | só o título da página | não usa |
| Fundo couve | cabeçalho, hero, frutas e fechamento | não usa | não usa |
| Foto | duas | não usa | não usa |
| Utensílios | 56px | 48px | 24px |
| Molas | sim | aba e dia do calendário | não usa |

## 2. Tokens

### Cor

| Token | Valor | Papel |
|---|---|---|
| `--couve` | `#175c3d` | primária: campo, ação, link |
| `--couve-escuro` | `#0f452d` | hover, pressionado |
| `--couve-claro` | `#dfeee1` | fundo de ação discreta; texto secundário sobre couve |
| `--broto` | `#cde58c` | **onde você está**: seleção, água do horário |
| `--broto-claro` | `#ecf6d2` | linha selecionada, consulta em andamento |
| `--goiaba` | `#f6a88f` | secundária: conteúdo dos utensílios, sublinhado, marcador |
| `--goiaba-claro` / `--goiaba-texto` | `#fde6dd` / `#9c3a20` | etiqueta "Exemplo" |
| `--louca-0`, `-50`, `-100`, `-200` | `#ffffff`, `#f5f8f4`, `#e9efe8`, `#dbe4da` | folha, página, rebaixo, divisória |
| `--louca-300`, `-500` | `#c4d0c5`, `#76887b` | texto 2 sobre escuro, contorno de campo |
| `--louca-600`, `-700`, `-900` | `#5a6c60`, `#44574b`, `#13251b` | metadado, texto 2, texto |
| `--sucesso` / fundo | `#0b6270` / `#dff1f4` | confirmado: azul-petróleo, para não parecer botão |
| `--aviso` / fundo | `#744a00` / `#fcefcf` | pendente, prazo |
| `--erro` / fundo | `#b3202c` / `#fce8e8` | falha, conflito, exclusão |
| `--info` / fundo | `#3a4f8c` / `#e9edf8` | orientação neutra |

**Couve se clica. Broto é onde você está. Goiaba é comida.** A goiaba é sempre detalhe e nunca vira botão, fundo de seção ou erro. Sucesso e couve têm luminosidade parecida: sucesso sempre leva ícone e palavra.

**Contexto verde.** Sobre couve, a seção recebe a classe `.campo-verde` (em `tokens.css`): os mesmos nomes (`--texto`, `--acao`, `--foco`…) passam para a versão clara, e o botão principal fica branco com texto couve. `.folha` e `.dialogo` dentro dela voltam ao claro sozinhas. Não escrever cor fixa para isso.

**Nomes antigos.** `--maracuja` aponta para broto e `--roxinho` para couve, só para nada quebrar. O front troca: fundo de hero, cabeçalho, faixa de título e fechamento por `.campo-verde`; `fill` de utensílio por `--goiaba`; sublinhado do menu por `--goiaba`; o resto por `--selecao` ou `--acao`. Trocar também `theme-color` para `#175c3d` e os `rgb(34 26 28 / …)` e `rgb(123 30 58 / …)` por `rgb(19 37 27 / …)`.

Contraste calculado (WCAG 2.x, texto sobre fundo):

| Par | Razão | Par | Razão |
|---|---|---|---|
| texto / branco | 16,05 | branco / couve | 7,97 |
| texto / fundo | 15,00 | branco / couve-escuro | 11,00 |
| texto / louça-100 | 13,74 | couve / fundo | 7,45 |
| texto / broto | 11,61 | couve / louça-100 | 6,82 |
| texto / broto-claro | 14,28 | couve / couve-claro | 6,62 |
| texto / goiaba | 8,34 | couve / broto | 5,76 |
| texto-2 / branco | 7,75 | branco / cartão do menu | 5,59 |
| texto-2 / fundo | 7,24 | couve-claro / couve | 6,62 |
| texto-2 / louça-100 | 6,63 | sucesso / seu fundo | 6,02 |
| texto-2 / broto-claro | 6,89 | aviso / seu fundo | 6,75 |
| texto-3 / branco | 5,60 | erro / seu fundo | 5,65 |
| texto-3 / fundo | 5,23 | info / seu fundo | 6,70 |
| texto-3 / louça-100 | 4,80 | goiaba-texto / goiaba-claro | 5,77 |

Não textual: contorno de campo 3,76 sobre branco e 3,52 sobre fundo; foco 16,05 no claro e 7,97 no verde; goiaba sobre couve 4,14. Broto (1,38) e goiaba (1,92) sobre branco **não** bastam sozinhos: sempre com contorno `--texto` de 2px, traço escuro ou palavra.

### Tipografia

- **Londrina Solid 400**, do brasileiro Marcelo Magalhães, inspirada em letreiros de rua de São Paulo. Só para títulos a partir de 28px. Nunca em botão, rótulo, parágrafo ou número clínico.
- **Asap variável**, da Omnibus-Type. Todo o resto. Pesos 400, 500 e 600. Tabelas, horas e medidas com `font-variant-numeric: tabular-nums`.

| Token | Tamanho | Altura | Uso |
|---|---|---|---|
| `--t-cartaz-1` | 48 a 96px | 0,98 | h1 da home |
| `--t-cartaz-2` | 36 a 56px | 0,98 | h2 público, h1 das outras páginas públicas |
| `--t-cartaz-3` | 28 a 36px | 0,98 | h1 da área do paciente, h3 público |
| `--t-30` | 30px, 600 | 1,2 | h1 do painel |
| `--t-24` | 24px, 600 | 1,2 | nome da refeição |
| `--t-20` | 20px, 600 | 1,2 | título de bloco; apoio do hero em 400 / 1,6 |
| `--t-18` | 18px | 1,6 | texto público, medida em 600 |
| `--t-16` | 16px | 1,6 | padrão e todos os campos |
| `--t-14` | 14px | 1,35 | metadado, célula do painel |
| `--t-12` | 12px | 1,35 | só eixo e nota de impressão |

Títulos com `text-wrap: balance`, sem espaçamento negativo. Parágrafo até `--largura-texto` (608px). Tudo alinhado à esquerda.

### Espaço, raio, sombra

- Base 4px: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128 (`--e-1` a `--e-32`).
- Seção pública: `--secao` (64 a 128px). Dentro de um grupo 8 a 12; entre grupos 24 a 32.
- Raio: 4 marcação pequena, 8 controle, 14 folha e diálogo. Círculo só para prato, avatar e ponto de situação.
- Sombra só no que flutua (menu, diálogo, aviso) e no prato do hero. Folha usa contorno `--linha`, sem sombra.

## 3. Componentes

Todo alvo tem pelo menos 44px. No painel, com `(pointer: fine)`, ações de linha podem ter 36px.

### Botão

| Tipo | Aparência | Hover | Pressionado |
|---|---|---|---|
| Principal | `--acao`, texto `--texto-inverso` 600, raio 8, altura 44 (52 no hero), lados 20 (28) | `--acao-hover` | `--acao-hover` e escala 0,98 |
| Secundário | sem fundo, contorno interno 1,5px `--texto` | `rgb(19 37 27 / .08)`; no verde, `--acao-fundo` | escala 0,98 |
| Discreto | `--acao` 600, ícone 20px, sem contorno | `--acao-fundo` | escala 0,98 |
| Perigo | texto e contorno `--erro` | `--erro-fundo` | escala 0,98 |

- Uma ação principal por tela. O botão diz o que acontece: "Confirmar consulta", "Publicar plano".
- Não desabilitar "Enviar" por campo faltando: deixar enviar e mostrar os erros. Desabilitado real usa louça-100, texto-3 e motivo escrito ao lado.

### Campo

Rótulo acima (600, 16px), ajuda abaixo do rótulo (14px, texto-2), campo de 44px, fundo branco, contorno 1px `--borda-campo`, raio 8, lados 12. Distância rótulo–campo 8, entre campos 24. Rótulo nunca some nem vira placeholder. Opcional é escrito "(opcional)"; obrigatório não leva asterisco. Unidade (kg, cm) fica fixa à direita, dentro do contorno.

**Erro:** contorno 2px `--erro`, ícone e frase abaixo do campo, ligada por `aria-describedby`, com `aria-invalid="true"`. Formulário longo ganha resumo no topo com links para os campos, e o foco vai para ele. A frase diz como resolver: "Digite o e-mail com @, como nome@exemplo.com". Rádio e caixa: 24px, marcados em couve, linha inteira clicável.

### Folha (o card daqui)

Fundo branco, contorno `--linha`, raio 14, cabeçalho com lados 24 (16 no celular). Agrupa **uma coisa real**: uma refeição, uma consulta, um dia. Não existe folha dentro de folha nem grade de folhas iguais. Listas dentro dela usam divisória, não caixinhas.

### Linha de medida (assinatura)

Grade `56px 1fr auto`, intervalo 20 (14 no celular), respiro vertical 16.

```html
<li class="medida">
  <svg class="utensilio" aria-hidden="true"><use href="/assets/icones.svg#m-concha"></use></svg>
  <div><strong>1 concha média</strong><span>feijão-preto, com caldo</span></div>
</li>
```
```css
.utensilio { width: 56px; height: 56px; color: var(--texto); fill: var(--goiaba); }
.icone     { width: 20px; height: 20px; color: inherit; }
```

A medida vem antes do alimento. Gramas, se existirem, vão no fim, em texto-3. O campo é texto livre, então o JS escolhe o desenho pela primeira palavra conhecida, sem acento e em minúsculas:

| Contém | Ícone |
|---|---|
| concha | `m-concha` |
| escumadeira | `m-escumadeira` |
| colher de chá, colher de café, colher de sobremesa | `m-colher-cha` |
| outra colher | `m-colher-sopa` |
| copo | `m-copo` |
| xícara, caneca | `m-xicara` |
| pegador | `m-pegador` |
| fatia | `m-fatia` |
| prato, pires | `m-prato` |
| unidade | `m-unidade` |
| nenhum | `i-talheres`, sem preenchimento |

O desenho nunca substitui o texto.

### Navegação

- **Pública:** 72px, `.campo-verde`, sempre fixa no topo (seção 5). À esquerda, marca de 44px, nome em Londrina 22 e "Nutricionista, CRN-…" em 13px. À direita, links 500, "Entrar" como link e o botão "Agendar". Página atual: cartão suave atrás do item e sublinhado de 3px em goiaba, com `aria-current="page"`.
- **Celular, abaixo de 860px:** marca, nome, botão de menu de 44px. O nome fica em até duas linhas; o CRN vai em linha própria e pode ser omitido aqui, porque está no rodapé. "Agendar consulta" já está no hero.
- **Paciente:** barra branca com Início, Meu plano, Pré-consulta, Conta. No celular, as mesmas quatro no rodapé fixo, ícone 24 e texto 12, com `env(safe-area-inset-bottom)`.
- **Painel:** lateral de 240px, fundo `--superficie-2`, linhas de 40px, ícone 20: Agenda, Pacientes, Disponibilidade, Pedidos, Configuração. Ativa: fundo branco e barra de 3px em couve à esquerda, com `aria-current="page"`. Abaixo de 1024px vira o menu do botão.

### Tabela

Cabeçalho em frase normal, 14px 600 texto-2. Linha 56px (44 em listas longas), divisória `--linha`, sem zebra. Números à direita, alinhados. Hover louça-100; selecionada broto-claro com `aria-selected`; foco com o anel. No celular, cada linha vira bloco: nome e hora na primeira linha, resto abaixo; nunca rolagem lateral para ler um nome.

### Calendário e horários

- Semana em faixa de dias: dia curto, número 20px 600, e quantos horários há ("7 livres", "cheio", "fechado"). Selecionado: broto com contorno 2px `--texto`, que desliza (seção 5). Hoje: a palavra "hoje" no lugar do dia da semana. Dia sem vaga continua visível, texto-3 e `aria-disabled`.
- Horários em grade de 3 colunas (4 a partir de 1024px), 44px, separados em Manhã e Tarde. Livre: branco com contorno. Selecionado: broto com contorno interno 2px `--texto`, enchendo como água (seção 5). Ocupado não aparece.
- São rádios de verdade (`fieldset`, `legend`, `input type="radio"`): setas andam entre eles, espaço seleciona.
- Datas por extenso na confirmação: "Terça, 12 de janeiro de 2027, às 10:15".

### Estados

| Situação | Texto e ação |
|---|---|
| Sem horário na semana | "Não há horários livres nesta semana." Ação: "Ver a próxima semana com vaga" (`proximo_dia_livre`) |
| Horário tomado | "Esse horário acabou de ser ocupado. Escolha outro:" e os mais próximos |
| Paciente sem plano | "Seu plano aparece aqui depois da consulta." Mostra a próxima consulta, ou "Agendar consulta" |
| Sem consulta marcada | "Você não tem consulta marcada." Ação: "Agendar consulta" |
| Agenda do dia vazia | "Nenhuma consulta neste dia." Ação: "Marcar consulta" |
| Busca sem resultado | "Nenhum paciente com “{termo}”." Ação: "Cadastrar paciente" |
| Sem conexão | "Não foi possível carregar. Verifique a conexão." Ação: "Tentar de novo". O que foi digitado permanece |
| 404 | "Esta página não existe." Utensílio `m-prato` 96px sem preenchimento, link para o início |

Vazio usa no máximo um utensílio **sem** preenchimento. Situação sempre em ícone e palavra, sem pílula colorida: `i-ok` "Pré-consulta enviada" (sucesso), `i-relogio` "Falta pré-consulta" (aviso), `i-calendario-x` "Cancelada" (texto-2).

### Foco, diálogo, aviso

- `:focus-visible { outline: 3px solid transparent; box-shadow: var(--foco); }`; em fundo escuro, `--foco-escuro`. O outline transparente aparece no modo de alto contraste.
- Diálogo: `<dialog>` nativo, 480px, raio 14; no celular ocupa a base da tela. Só para decisões que não se desfazem (cancelar, publicar, finalizar evolução).
- Aviso passageiro: `role="status"`, no rodapé à esquerda, some em 6 s, pausa com foco ou ponteiro. Erro nunca é passageiro.

## 4. Composição

Larguras: 360 a 599 celular, 600 a 1023 intermediário, 1024 ou mais desktop. Conteúdo público até 1280px.

### Home

```
┌ couve (cabeçalho fixo) ───────────────────────┐
│ ◎ [Nome] CRN      Sobre … Contato Entrar [Agendar]
│ Seu plano começa                    ╭───────
│ no prato que                     ╭──╯ salada,
│ você já come                     │  sangra à
│ [Agendar consulta] [Como funciona]  ╰─ direita
├ louça ────────────────────────────────────────┤
│ É assim que seu plano     │Exemplo│ Um almoço │
│ vai ser escrito           │ 1 concha média    │
├───────────────────────────────────────────────┤
│ Para quem  /  Como funciona: 1 ─ 2 ─ 3 ─ 4    │
├ couve: frutas ────────────────────────────────┤
│ Abra uma fruta   (laranja)(banana)(melancia)( )│
├───────────────────────────────────────────────┤
│ Presencial | Online                           │
│ foto do almoço  |  Sobre [Conhecer meu trabalho]
├ couve: próximos horários ─────────────────────┤
├ escuro: rodapé ───────────────────────────────┤
```

1. **Hero.** `.campo-verde`, imagem `salada`. Grade `1.05fr 1fr`, altura mínima 660px, até `100svh`. Título: "Seu plano começa no prato que você já come". Apoio: "Consulta de nutrição em [Cidade] e online. O plano parte da sua comida, dos seus horários e dos seus exames." Prato com `min(860px, 64vw)`, topo pelo menos 24px abaixo do botão "Agendar", cortado pela borda direita e pela base. Sombra no invólucro: `drop-shadow(0 22px 26px rgb(34 26 28 / .34))`. **Celular:** título, apoio, dois botões de largura total, prato com 118vw saindo à direita e embaixo. Usar `minmax(0, 1fr)`: com `1fr` puro o prato alarga a página (testado).
2. **Medida, com cara de exemplo.** O dono não entendeu que era amostra. Três sinais, todos antes da lista:
   - Título à esquerda diz a relação: **"É assim que seu plano vai ser escrito"**. Apoio: "Ao lado, um almoço de exemplo. Em vez de gramas, ele usa a concha, a colher e o copo da sua cozinha. Toque em Trocar para ver uma substituição." No celular, "Abaixo" no lugar de "Ao lado".
   - A folha ganha uma **aba de fichário** presa na borda superior esquerda, por fora: "Exemplo", 14px 600, `--goiaba-texto` sobre `--goiaba-claro`, 32px de altura, raio 8 só em cima. Só uma palavra, em caixa normal.
   - O título da folha é **"Um almoço, no plano de uma paciente fictícia"**, 20px 600. "Almoço" sozinho parecia seção do site.
   - No pé da folha: "As quantidades do seu plano são definidas na consulta." (14px, texto-3).
   - Ordem de leitura e do HTML: título, apoio, aba, folha. Continua a interação "Trocar".
3. **Para quem.** Lista de texto em 24px, duas colunas, divisórias. Sem ícone por item. Só itens que a dona confirmar.
4. **Como funciona.** Quatro passos numerados, porque são sequência: linha horizontal única no desktop, vertical no celular. Textos dos requisitos.
5. **Frutas.** `.campo-verde`, de ponta a ponta, respiro 64 a 96px. Título "Abra uma fruta" e apoio "Clique para ver o que tem dentro: vitaminas, fibras, proteína e mais." À esquerda (4 colunas) o texto, à direita (8) as quatro frutas em linha. Cada uma é um `<button>`: prato branco redondo (`clamp(120px, 15vw, 200px)`) com a fruta fechada em 78% do prato, nome embaixo em Londrina 28. O prato branco é obrigatório: melancia some sobre couve. Abaixo de 860px, texto em cima e frutas em 2 × 2. Sem JS, os nomes e dados aparecem em `<details>`.
6. **Presencial ou online.** Tabela com linhas "Medidas", "Onde", "O que preparar". No celular, dois blocos empilhados. Coluna online some se `teleconsulta_ativa` for vazio.
7. **Sobre.** Foto `almoco-prato-vazio` 5 colunas, texto 7, ligação para `/sobre`. Quando houver foto real da nutricionista, ela substitui esta.
8. **Próximos horários.** `.campo-verde`, faixa de dias e horários reais, levando a `/agendar` com a escolha feita. Sem JS: só o botão "Ver horários".
9. **Rodapé.** Fundo `--superficie-escura`, nome e CRN, endereço, contato, Privacidade, Termos.

Preço, depoimento, nota e contagem não têm lugar reservado.

### Outras públicas

- **Sobre, Atendimento, Dúvidas, Contato:** faixa `.campo-verde` curta (h1 em `--t-cartaz-2`, respiro 64), corpo em uma coluna de 608px alinhada à esquerda da grade. Dúvidas em `<details>`.
- **Agendar:** fundo louça. Desktop: escolhas à esquerda (7), resumo à direita (5, preso no topo). Celular: resumo vira barra na base com dia, hora e a ação. Passos na mesma página; o anterior continua editável.
- **Entrar, criar conta:** uma coluna de 440px, sem foto.
- **Privacidade, Termos:** coluna de texto, índice, data da versão.

### Paciente

- **Início:** primeiro a próxima consulta em folha larga (dia por extenso, hora, modalidade, "Remarcar", "Cancelar"). Depois o plano atual com a refeição do horário mais próximo já aberta. Por fim a pendência, se houver. Desktop 7 + 5; celular em ordem.
- **Plano:** h1 com o título, data e versão. Refeições em sequência única, hora à esquerda numa coluna de 88px, linhas de medida à direita. Substituições por item em `<details>` com `i-trocar`. Celular: hora acima do nome. Ações no topo: "Imprimir", "Recebi o plano".
- **Impressão A4:** sem navegação nem cor de fundo, utensílios só em traço, `break-inside: avoid` por refeição, substituições abertas, rodapé com nome, CRN, contato, data e código.
- **Pré-consulta:** uma seção por vez, índice com as 8 seções e situação. "Salvo às 14:32" em texto, só após resposta do servidor.
- **Evolução para o paciente:** na v1, só consultas e planos anteriores em lista por data. Medida corporal não aparece em destaque.

### Painel

- **Agenda:** dia em lista (hora, paciente, tipo, modalidade, pré-consulta, ações). Semana em grade de horas a partir de 1024px; abaixo disso, lista por dia. Consulta em andamento com fundo broto-claro.
- **Pacientes:** busca sempre visível no topo, tabela.
- **Paciente:** cabeçalho com nome, idade, contato, alergias em destaque de aviso. Abas: Consultas, Pré-consulta, Planos, Evolução.
- **Evolução:** lista por data. Medidas em tabela, uma coluna por consulta, com origem (aferida ou autorreferida). Se um dia houver gráfico: uma linha em couve, demais em louça-500, valores escritos, sem cor de "bom" ou "ruim" e sem meta desenhada.
- **Editor de plano:** refeições à esquerda, prévia do paciente à direita (1280px ou mais). O utensílio aparece ao digitar a medida. Situação "Rascunho" ou "Publicado em …" ao lado do botão.

## 5. Interações

Princípio: a interação mostra comida, posição ou resposta do sistema. Nada se mexe sozinho em laço. Só `transform` e `opacity`. Tudo funciona e aparece sem JS: o estado inicial escondido só pode ser aplicado por uma classe que o próprio JS coloca. Estilo dinâmico via `element.style`, nunca `style=""` no HTML.

### Curvas e tempos

| Token | Valor | Uso |
|---|---|---|
| `--curva` | `cubic-bezier(.22, 1, .36, 1)` | padrão |
| `--mola-botao` | `linear(…)`, amortecimento 0,55, passa 12% | soltar botão público |
| `--mola-aba` | `linear(…)`, amortecimento 0,78, passa 2% | aba deslizante |
| `--rapido` | 140ms | hover, pressionar |
| `--medio` | 220ms | menu, revelar, troca de texto |
| `--aba` | 320ms | aba |
| `--mola` | 420ms | retorno do botão, utensílio |
| `--prato` | 900ms | prato assentando |
| `--agua` | 700ms | horário enchendo |
| `--casca` | 620ms | cada peça da fruta |

Com `prefers-reduced-motion: reduce` os tempos caem para 1ms. O JS também precisa consultar a preferência antes de inércia, atraso escalonado ou `element.animate`.

### Cardápio do dono

| # | Ideia | Decisão | Motivo |
|---|---|---|---|
| 1 | Botão elástico | **Usar**, público | Resposta ao toque com jeito de borracha de panela, sem custo |
| 2 | Botão ímã | **Usar** em dois botões | Pedido do dono. A área de clique fica parada, então não foge de ninguém |
| 3 | Aba deslizante | **Usar** | Mostra de onde para onde a escolha foi: presencial/online, dia/semana |
| 4 | Carregar e revelar | **Usar**, só nos horários | A espera é real e a grade pode reservar o lugar |
| 5 | Botão vira progresso | **Usar**, só em confirmar consulta | Evita toque duplo e responde "deu certo?" no lugar em que a pessoa olha |
| 6 | Menu que nasce no botão | **Usar** | Liga o menu ao que o abriu, no celular e nas linhas do painel |
| 7 | Busca que abre | Descartar | No painel a busca é a tarefa principal e fica sempre visível; o site público não tem o que buscar |
| 8 | Balão com peso | Descartar | Balão de hover não existe no toque e esconderia informação; a ideia de peso foi para o prato |

### Botão elástico

- **Onde:** botões principais e secundários do site público, inclusive agendamento. Área logada usa só a escala 0,98 da seção 3.
- **Estados:** repouso; hover só muda cor em 140ms; pressionado `scale(1.02, .94)` em 140ms com `--curva`; solto volta a 1 em 420ms com `--mola-botao`.
- A ação dispara no `click`, sem esperar a mola. Toque: igual, sem hover (`@media (hover: hover)`). Teclado: `:active` cobre espaço; Enter segue o link direto. Reduzido: só cor.

### Aba deslizante

- **Onde:** Presencial/Online em `/agendar`, Dia/Semana no painel, abas do paciente no painel (sem mola: `--curva`, 220ms).
- **Forma:** trilho louça-100, raio 8, recuo 4; indicador broto com contorno 2px `--texto`, raio 4, atrás do texto. Texto sempre `--texto`, 600 na ativa.
- **Movimento:** o indicador vai com `translateX` e `scaleX` em 320ms, `--mola-aba`. Opções de mesma largura dispensam `scaleX`, que deforma o raio: preferir isso.
- **Conteúdo:** troca na hora; o movimento não segura nada.
- **Teclado:** escolha de modalidade são rádios. Abas de conteúdo seguem o padrão `tablist`: setas, Home, End, `aria-selected`. Sem JS: rádios ou links comuns, com fundo broto na ativa. Reduzido: salta.

### Carregar e revelar

- **Onde:** grade de horários ao trocar de dia, tipo ou modalidade.
- **Estados:** até 200ms, nada muda; depois, blocos louça-100 parados na grade, com `aria-busy="true"` e "Buscando horários" em `role="status"`. Sem brilho passando.
- **Revelar:** opacidade 0 a 1 e `translateY(8px)` a 0, 220ms, `--curva`, 30ms entre itens, no máximo seis atrasos. Os horários já são clicáveis no primeiro quadro.
- Falha mostra o erro com "Tentar de novo". Resposta velha é ignorada se a pessoa já trocou de dia. Reduzido: aparece direto. Seções da página **não** usam entrada ao rolar.

### Botão vira progresso

- **Onde:** só "Confirmar consulta" (e "Confirmar novo horário").
- **Estados, presos à resposta do servidor:**
  1. "Confirmar consulta".
  2. Pedido enviado: `aria-disabled="true"`, novo clique ignorado, texto "Confirmando" e uma concha (`m-concha`) balançando ±8° em 900ms, enquanto durar. Sem barra e sem porcentagem, porque o servidor não informa andamento.
  3. 201: fundo `--sucesso`, `i-ok` e "Consulta confirmada", troca de texto em 220ms. O resumo com data, hora e próximos passos surge abaixo e recebe o foco.
  4. 409 ou falha: volta ao estado 1 e o erro aparece acima do botão, com `role="alert"`. Sem tremor.
- Largura do botão fixa, para nada pular. Não prender a tela para exibir a animação: se a resposta vier em 50ms, pular direto ao resultado. Reduzido: concha parada. Sem JS: `<noscript>` orienta o contato.
- Outros botões que salvam mudam só o texto ("Salvando", "Salvo às 14:32").

### Menu que nasce no botão

- **Onde:** menu do celular (origem `top right`, a partir do botão) e `i-mais-opcoes` nas linhas do painel.
- **Movimento:** abre de `scale(.92)` e opacidade 0 em 220ms com `--curva`, `transform-origin` no canto do botão. Fecha em 140ms, só opacidade.
- **Celular público:** painel `--texto` (branco, dentro de `.campo-verde`) com links em Londrina 36, texto `--texto-inverso`, "Agendar consulta" e "Entrar" no fim. Ícone troca de `i-menu` para `i-fechar` no mesmo lugar.
- **Teclado:** `aria-expanded` e `aria-controls`, foco no primeiro item, Esc fecha e devolve o foco, clique fora fecha. É lista de links, não `role="menu"`. Sem JS: os links ficam visíveis abaixo do cabeçalho.

### Botão ímã

- **Onde:** "Conhecer meu trabalho" (home) e "Agendar" (cabeçalho). Mais nenhum: com muitos, a página parece escorregadia.
- **Estrutura:** `<a>` parado, que é a área de clique, foco e medida; dentro, `<span class="ima">` com o visual do botão, que é o que se move. O alvo nunca muda de lugar.
- **Campo:** começa a 48px da borda do `<a>` (32px no cabeçalho, para não disputar com "Entrar").
- **Deslocamento:** `d = 0,28 × (ponteiro − centro)`, limitado a **10px** na horizontal e **6px** na vertical (6 e 4 no cabeçalho). O texto interno anda mais 25% no mesmo sentido.
- **Movimento:** a cada quadro, `pos += (alvo − pos) × 0,2`; ao sair do campo, volta a 0 em 420ms com `--mola-botao`. O laço só roda com o ponteiro no campo. Pressionar mantém o elástico.
- Só com `(hover: hover) and (pointer: fine)` e sem movimento reduzido. Toque e teclado: botão normal, com foco no `<a>`.

### Cabeçalho fixo e cartão que desliza

- `position: sticky; top: 0`, `z-index: var(--z-topo)`, altura constante de 72px, `.campo-verde`. Fora do topo ganha só a linha `--linha` embaixo. Não encolhe nem some. `scroll-padding-top: calc(var(--h-topo) + 1rem)` no `html`, para âncora e foco não ficarem escondidos. A faixa de demonstração rola e vai embora.
- **Cartão:** um só elemento atrás dos links, `--acao-fundo`, raio 8, 44px de altura. Em repouso fica no item atual (na home, sem item atual, opacidade 0). Com hover ou foco vai até o item em 320ms, `--mola-aba`; ao sair da lista, volta em 320ms, `--curva`.
- Mover com `translateX`. Larguras diferentes: animar com `clip-path: inset(0 X round 8px)` num cartão da largura da lista, o que não deforma o raio. "Agendar" não entra no trilho.
- **Entre 860 e 1100px:** recuo dos links cai de 12 para 8px e o CRN quebra em linha própria. Se ainda assim não couber, usar o menu já em 1000px. Nunca duas linhas de links.
- Celular: o cartão não existe; menu do botão. Reduzido: o cartão salta. Sem JS: fundo no `[aria-current]`.

### Dia que desliza

- **Onde:** toda faixa de dias (home, `/agendar`, remarcar).
- Um indicador único atrás dos dias, broto com contorno 2px `--texto`, raio 8. Colunas iguais: basta `translateX(calc(var(--i) * (100% + var(--e-1))))`, 320ms, `--mola-aba`. O texto fica parado por cima.
- Trocar de semana: o indicador some em 140ms e reaparece no lugar novo; não atravessa a tela. Setas do teclado deslizam igual; segurar a tecla só atualiza o destino. Reduzido: salta. Sem JS: fundo por `:has(:checked)`.

### Horário que enche

- **Onde:** todo botão de horário. O rádio marca no ato; o contorno 2px `--texto` e o peso 600 aparecem no primeiro quadro. A água é só acabamento e nunca atrasa o resumo ou o botão seguinte.
- **Camadas no `<span>`** (`overflow: hidden`, raio 8, `isolation: isolate`): `.agua` atrás, texto na frente. `.agua` tem o corpo broto e uma crista de 8px no topo com `mask-image: url("/assets/onda.svg")`, `mask-repeat: repeat-x`, `mask-size: 48px 8px`, largura 100% + 48px.
- **Tempo:**
  1. 0 a 160ms: um fio de 4px em broto desce do topo, no centro (`scaleY` 0 a 1, origem no topo).
  2. 80 a 700ms (`--agua`): `.agua` sobe de `translateY(100%)` a 0 com `cubic-bezier(.3, 0, .3, 1)`; a crista anda `translateX(-48px)` nesse tempo, uma vez só.
  3. 560 a 700ms: o fio some; a crista sai pelo topo, porque o corpo sobe 8px além da caixa. Termina liso e parado.
- **Testado:** o contorno de 2px tem que ficar num `::after` por cima da água, senão ela o cobre; e o corpo precisa invadir 1px da crista, senão aparece um risco claro entre os dois.
- **Leitura:** o texto é sempre `--texto`: 16,05 sobre branco e 11,61 sobre broto, então serve em qualquer nível.
- **Desmarcar:** desce em 220ms com `--curva`. Trocar rápido: a anterior esvazia enquanto a nova enche; cliques em série partem da posição atual.
- Hover não enche nada. Reduzido, ou sem JS: fundo broto direto.

### Próprias deste site

**1. Trocar na cozinha** (home, seção Medida). Mostra como as substituições do plano funcionam.

- Cada linha tem "Trocar", que abre opções logo abaixo. Escolher atualiza utensílio, medida e alimento na linha.
- **Movimento:** o utensílio atual sai com `rotate(-12deg) translateY(6px)` e opacidade 0 em 140ms; o novo entra de `rotate(12deg)` a 0 em 420ms com `--mola-botao`. Texto cruza em 220ms.
- **Dados de exemplo, fixos no HTML e a revisar pela nutricionista:** feijão-preto para feijão-carioca ou lentilha (concha); couve para repolho refogado (pegador); laranja, 1 unidade, para mamão, 1 fatia (muda o utensílio). Arroz e água não têm troca.
- Sem caloria, total, nota, comparação de "melhor" ou "pior" nem recomendação. A legenda de exemplo fica sempre visível. Nada é salvo ou enviado.
- **Toque e teclado:** `<details>` com botões de 44px; ao escolher, fecha, foco volta ao "Trocar" e `role="status"` diz "Trocado por mamão, 1 fatia". Sem JS: o `<details>` mostra as opções em texto. Reduzido: troca direta.
- No plano real do paciente as substituições são só leitura, em `<details>`, sem essa animação.

**2. Prato que gira** (hero). O gesto de girar a travessa na mesa.

- **Entrada, uma vez:** a imagem vai de `rotate(-14deg)` a 0 em 900ms com `--curva`, por `@keyframes` em CSS, sem mexer em opacidade (é a maior imagem da tela).
- **Arrastar:** segue o ângulo do ponteiro em torno do centro. Ao soltar, gira por inércia: velocidade limitada a 540°/s e multiplicada por `exp(-dt / 325ms)` a cada quadro; para abaixo de 4°/s. Fica onde parou.
- Girar **só a imagem**; a sombra fica no invólucro, para a luz não rodar. `touch-action: pan-y`, para não prender a rolagem; `draggable="false"`; cursor `grab`. O laço de quadros só existe durante o gesto e a inércia, e para com a aba oculta.
- É enfeite: fora da ordem de foco, sem instrução na tela e sem informação escondida. Reduzido: sem entrada nem inércia; arrastar move direto.

**3. Frutas que se abrem** (faixa couve da home).

- **Arquivos:** `/assets/frutas/{laranja,banana,melancia,papaia}.svg`. Mesma estrutura nas quatro, para um componente só:

| Marca no SVG | Sentido |
|---|---|
| `viewBox="0 0 400 400"` | quadro da fruta aberta; usar `overflow: visible` |
| `data-caixa-fechada` (raiz) | `viewBox` que enquadra só a fruta fechada, para o botão |
| `data-pivo="x y"` | `transform-origin` em px, com `transform-box: view-box` |
| `data-abre="dx dy graus ex ey"` | estado aberto: `translate() rotate() scale()`, nessa ordem |
| `data-ordem` | atraso de 90ms × ordem |
| `data-avesso` | lado de dentro da casca: opacidade 0 a 1 quando a peça passa da metade |
| `data-some` | some em 140ms no começo (contorno, cabo, folha) |

| Fruta | Peças (pivô) | Como abre |
|---|---|---|
| Laranja | `laranja-casca-1` a `-4` (200 260); `laranja-folha` (200 74) | gomos de casca caem para os lados, a folha voa |
| Banana | `banana-casca-1` (161 228), `-2` (186 226), `-3` (210 225) | a tira da frente dobra e as laterais descem |
| Melancia | `melancia-casca-1` e `-2` (200 263); `melancia-fatia` (200 160) | parte ao meio e a fatia desce |
| Papaia | `papaia-metade` (200 180); `papaia-casca-1` (270 180) | abre como livro e mostra as sementes |

  Fixos: `<fruta>-interior`, `<fruta>-casca`; na laranja também `laranja-polpa` e `laranja-gomo-1` a `-10`. Se a mesma fruta aparecer inline duas vezes na página, renomear os ids da cópia.
- **Popup:** `<dialog>` com `showModal()`, 760px, raio 14, duas colunas: fruta 320px sobre broto-claro, dados à direita. Título em Londrina 36, porção de referência logo abaixo, tabela com nome, valor e unidade (algarismos tabulares), fonte no fim. Dados só de `docs/frutas.json`; campo sem valor não aparece. Sem "bom para emagrecer", cura ou nota.
- **Abrir:** o prato clicado é a origem. A fruta vai do lugar do botão até o quadro (medir os dois retângulos, `translate` + `scale`) em 420ms com `--curva`, enquanto o popup surge em 220ms e o fundo escurece com `rgb(19 37 27 / .55)`. A abertura começa aos 260ms: cada peça leva `--casca` (620ms), `--curva`. Fruta aberta em até 970ms. **Os dados já estão legíveis assim que o popup surge.**
- **Fechar:** botão com `i-fechar` (44px), Esc e clique no fundo. As peças voltam em 220ms e o popup some junto, sem esperar. Interromper no meio parte da posição atual.
- **Foco:** vai para o botão de fechar, fica preso no diálogo e volta à fruta clicada. `aria-labelledby` no título; o SVG é `aria-hidden`. Cada botão se chama "Abrir laranja: ver nutrientes".
- **Celular, até 599px:** folha inferior, largura total, até 90svh, raio 14 só em cima, sobe com `translateY(100%)` a 0 em 320ms. Fruta com 200px no topo, dados rolam, botão de fechar fixo. Sem gesto de arrastar.
- **Hover** (só mouse): a fruta inclina 4° em 220ms. Nada se mexe sozinho.
- **Reduzido:** o popup aparece já com a fruta aberta.

### Onde não há nada disso

Prontuário, pré-consulta, evolução, editor de plano, entrar, pedidos de dados e páginas legais: só cor, foco, menu e aba, em `--curva`. Situação clínica nunca é comemorada nem animada.

## 6. Arquivos

| Arquivo | Uso |
|---|---|
| `/assets/marca.svg` | concha sobre couve com aro branco, 44px, ao lado do nome em HTML |
| `/assets/logo.svg` | provisório neutro, "Nutrição clínica" em curvas |
| `/assets/favicon.svg` | aba do navegador |
| `/assets/icones.svg` | 61 ícones `i-*` (Phosphor, MIT) e 10 utensílios `m-*` |
| `/assets/img/salada-{1400,800}.webp` | hero, fundo transparente, 1:1 |
| `/assets/frutas/*.svg` | quatro frutas em camadas |
| `/assets/onda.svg` | crista da água, 48×8, para `mask-image` |
| `prato-calcada-*`, `feira-verduras-*` | **sem uso** depois que o front trocar |
| `/assets/img/almoco-prato-vazio-{1600,800}.webp` | seção Sobre, 1600×1073 e 800×537 |

- Hero: `srcset`, `width="1400" height="1400"`, `fetchpriority="high"`, sem `loading="lazy"`. Alt: "Prato branco cheio de salada, visto de cima, com folhas verdes e roxas, pepino e tomate-cereja". As outras fotos levam `loading="lazy"` e dimensões.
- Alt do almoço: "Mesa de almoço com arroz, feijão, carne com ovo, salada e um prato vazio à espera".
- Pré-carregar as duas fontes com `crossorigin`.
- A foto da salada é CC BY-SA 4.0: o crédito visível é obrigatório. Fica no rodapé da home, 12px, para não disputar com o hero: "Foto da salada: Acabashi, CC BY-SA 4.0, modificada", com links. Autoria e links em `docs/referencias.md`.
- Só os ícones do sprite. Faltou um, usar outro do Phosphor regular, nunca outra família.
