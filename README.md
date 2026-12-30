# Plataforma de nutricionista web

Site para nutricionistas com agendamento online, área do paciente e painel de atendimento. O visitante vê os horários livres antes de criar a conta, marca a consulta e depois acompanha o plano alimentar pelo próprio site.

Veja as páginas em https://3kbsk.github.io/plataforma-nutricionista-web/. É uma versão estática, em preparação: os horários são exemplos, e criar conta e reservar só funcionam no site instalado.

![Página de agendamento, com o tipo de consulta, a faixa de dias e os horários livres e ocupados](docs/imagens/tela-inicial.png)

<br>

## Sobre o projeto

O nome, o CRN, o endereço e os pacientes da demonstração são fictícios. Para usar em um consultório real, os dados são preenchidos no painel, sem mexer em código. Veja [Adaptar para outro consultório](#adaptar-para-outro-consultório).

Funcionalidades:

- Agendamento, remarcação e cancelamento, com horários fixos por tipo de consulta ou calculados a partir da grade da nutricionista
- Área do paciente com pré-consulta, plano alimentar e versão para impressão em A4
- Painel com agenda, ficha do paciente, evolução, editor de plano e configuração do consultório
- Rascunhos salvos sozinhos, com nova tentativa quando a internet volta
- Página de planos de acompanhamento, com preço, desconto no Pix e parcelas calculados a partir do painel
- Layout adaptável de 320 px a 1600 px

<br>

## Decisões técnicas

Conflito de horário: a reserva é conferida e gravada na mesma transação. Um gatilho no banco também recusa consultas sobrepostas.

Prontuário: evolução finalizada e plano publicado não podem ser alterados. Correções entram como adendo ou nova versão.

Login: senhas com scrypt e segundo fator (TOTP) obrigatório para a nutricionista. As sessões ficam no servidor e podem ser encerradas.

Segurança: a Content Security Policy não aceita scripts ou estilos embutidos no HTML. Toda leitura de dado de saúde fica registrada, sem o conteúdo.

Regras da profissão: o site não tem depoimentos nem "antes e depois". Os preços dos planos só podem ser exibidos a partir de 23/01/2027, quando entra em vigor o novo código de ética do CFN.

Acessibilidade: navegação por teclado, erros ligados aos campos e animações desligadas quando o sistema pede menos movimento.

<br>

## Como os horários são calculados

```
horário livre = a consulta cabe na janela de atendimento, e consulta + preparo da sala não cruza outra consulta nem bloqueio
```

Com os valores padrão (primeira consulta de 2 h, segunda de 1 h e 1 h de preparo da sala depois de cada uma), atendendo das 7h às 21h:

- Primeira consulta: começa às 7h, 10h, 13h ou 16h
- Segunda consulta: começa às 7h, 9h, 11h, 13h, 15h ou 17h

Os inícios são editados no painel. Sem eles, o site calcula um horário a cada 15 minutos. Horário já marcado continua à vista, em cinza e sem clique.

Horários com menos de 12 horas de antecedência não aparecem. O paciente pode remarcar ou cancelar pelo site até 24 horas antes.

<br>

## Executar localmente

É preciso ter o [Node.js](https://nodejs.org) 24 ou mais novo. Não há build:

```bash
git clone https://github.com/3KBSK/plataforma-nutricionista-web.git
cd plataforma-nutricionista-web
npm install
npm run demo
npm run demo:abrir
```

Abra http://localhost:3000. O comando `npm run demo` cria os dados fictícios e mostra os acessos no terminal. Para rodar os testes, use `npm test`.

A pasta `demo/` é a versão do GitHub Pages, com os dados de `src/estatico/consultorio.json`. Depois de mudar uma página, um estilo ou um script público, recrie com `npm run demo:github`.

<br>

## Configuração

Os dados do consultório ficam em Painel > Configuração. As variáveis do servidor ficam no arquivo `.env`, a partir do `.env.example`:

- `URL_SITE`: endereço público, com https. Obrigatório em produção.
- `CHAVE_SEGREDOS`: protege o segredo do autenticador. Obrigatória em produção.
- `DB_PATH`: arquivo do banco, em disco persistente (padrão `data/site.db`).
- `BACKUP_DIR`: pasta das cópias feitas por `npm run backup`.
- `CONFIAR_PROXY`: quantidade de proxies na frente do site.
- `TURNSTILE_CHAVE_SITE` e `TURNSTILE_SEGREDO`: verificação contra robô no login e no cadastro (Cloudflare Turnstile).

O passo a passo para publicar está em [docs/instalacao.md](docs/instalacao.md). A hospedagem precisa de HTTPS e disco persistente.

<br>

## Adaptar para outro consultório

1. Conta: crie o acesso da nutricionista com `npm run criar-admin`.
2. Dados: preencha nome, CRN, contato, endereço, privacidade e termos no painel.
3. Agenda: defina os dias, os horários e a duração das consultas.
4. Cores e fontes: ajuste as variáveis em `public/css/tokens.css`.
5. Imagens e textos: troque os arquivos em `public/assets/` e edite as páginas em `views/`.

<br>

## Estrutura

```
views/        páginas e partes reutilizadas
public/       estilos, scripts, imagens e fontes
src/auth/     cadastro, login e sessões
src/db/       esquema, demonstração e backup
src/rotas/    API pública, do paciente e do painel
src/servicos/ agenda, planos, prontuário e validação
src/estatico/ gera a versão do GitHub Pages
demo/         versão do GitHub Pages, gerada
tests/        testes automatizados
docs/         requisitos, instalação e imagens deste README
```

<br>

## Tecnologias

HTML5, CSS3 e JavaScript, sem frameworks no front-end. Node.js 24, Express 5 e SQLite no servidor. Ícones Phosphor e fontes Jost e Nunito Sans, hospedadas no próprio projeto.

<br>

## Créditos e licenças

Desenvolvido por Erik Garcia ([@3KBSK](https://github.com/3KBSK))

As fontes usam a licença SIL OFL 1.1 ([Jost](public/assets/fonts/OFL-Jost.txt) e [Nunito Sans](public/assets/fonts/OFL-NunitoSans.txt)). As demais licenças estão em [docs/referencias.md](docs/referencias.md).
