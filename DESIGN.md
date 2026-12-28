# Design

Escopo em `docs/requisitos.md`, rotas e dados em `docs/contrato.md`, valores em `public/css/tokens.css`. Trocar a identidade visual é trocar `tokens.css`: nenhum outro arquivo escreve cor ou fonte fixa.

## Direção

Moderno, simples e delicado, com pouca informação por tela. Tons terrosos e neutros em todas as páginas; a cor diminui do site público para a área do paciente e o painel.

Fica fora: foto de comida, ilustração, ícone decorativo, gradiente, brilho, selo e efeito que segue o cursor.

## Cor

| Token | Papel |
|---|---|
| `--terra` | ação: botão principal e link |
| `--areia` | onde você está: item do menu, dia escolhido, rodapé |
| `--argila`, `--argila-forte` | contorno do escolhido, borda dos planos |
| `--agua` | só o horário escolhido |
| `--ocupado*` | horário ou dia sem vaga, sempre com a palavra "Ocupado" no horário |
| `--oliva` | marca de item incluído no plano |
| `--sucesso`, `--aviso`, `--erro`, `--info` | estados, sempre com ícone e palavra |

## Letra

Jost 300 nos títulos do site e 400 nos subtítulos. Nunito Sans em todo o resto. O painel não usa Jost em título de página. Só o título da página inicial tem tamanho próprio, menor que o das outras.

## Componentes

- **Botão:** pílula. Principal cheio; secundário com contorno de 1px. No máximo um principal por bloco.
- **Cabeçalho:** cor do papel, linha de 1px, fixo no topo. Até 959px vira o botão "Menu".
- **Cartão deslizante** (`deslizante.js`): menu, abas e dias da agenda.
- **Agenda** (`comum/horarios.js`): faixa de dias que rola para o lado, só com dias de atendimento; abaixo, os horários do dia. Usada no agendamento, na remarcação e no painel.
- **Planos:** três cartões com borda de 2px. Sem preço liberado, a página pede para falar com a nutricionista.
- **Listas** (`.tabela-linhas`): termo e explicação separados por linhas de 1px.

## Regras

- Texto com contraste mínimo de 4,5:1; alvo de toque de 44px; foco sempre visível.
- Sem rolagem horizontal da página de 320px a 1600px. Só a faixa de dias rola.
- Animações desligadas com `prefers-reduced-motion`.
- Nada de estilo ou script embutido no HTML: a CSP recusa.
