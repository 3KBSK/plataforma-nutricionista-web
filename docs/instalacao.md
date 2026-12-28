# Instalação e publicação

Site público, agendamento, área do paciente e painel. Precisa só do [Node.js](https://nodejs.org) 24 ou mais novo.
Os comandos abaixo são digitados em um terminal aberto na pasta do projeto.

## Ver a demonstração

```
npm install
npm run demo
npm run demo:abrir
```

Abra http://localhost:3000. O `npm run demo` mostra os e-mails, a senha e a chave do aplicativo autenticador (Google Authenticator, por exemplo) usados para entrar. As pessoas são fictícias. Rodar de novo recria só os dados da demonstração; pare o site antes, com Ctrl+C. Para ver o site com os dados reais do consultório só neste computador, crie `data/consultorio.json` com as chaves da configuração (a pasta `data/` fica fora do git).

## Usar de verdade

1. Copie `.env.example` para `.env`.
2. Gere a chave de proteção e cole em `CHAVE_SEGREDOS`. Guarde uma cópia fora do computador:
   `node -e "console.log(crypto.randomBytes(32).toString('hex'))"`
3. Crie a conta da nutricionista: `npm run criar-admin`. Senha, chave do autenticador e códigos de recuperação aparecem **uma única vez**. Guarde na hora.
4. Rode `npm start`, entre em http://localhost:3000/entrar e preencha **Painel > Configuração**. Defina também os horários de atendimento.

Perdeu o celular e os códigos? `npm run criar-admin -- --email SEU-EMAIL --redefinir`.

## Antes de publicar

O site não abre em produção enquanto faltar:

- nome, região e número do CRN, e-mail de contato, responsável pela privacidade, política de privacidade e termos de uso (no painel);
- `NODE_ENV=production`, `URL_SITE` (com `https://`) e `CHAVE_SEGREDOS` (no `.env` ou nas variáveis da hospedagem).

Também é preciso, e o site não tem como conferir sozinho:

- ligar a verificação contra robô: crie um widget em dash.cloudflare.com > Turnstile com o domínio do site e preencha `TURNSTILE_CHAVE_SITE` e `TURNSTILE_SEGREDO` (sem elas o site abre, com um aviso no terminal). Cite a Cloudflare no texto de privacidade;
- revisar de fato os textos de privacidade e termos (ele só confere que não estão vazios);
- valores da consulta só podem aparecer a partir de 23/01/2027; antes disso o painel recusa.

**Primeira vez na hospedagem:** crie a conta (passo 3) no servidor e inicie com `MODO_CONFIGURACAO=true`. Só o login e o painel abrem; quem visita vê "Site em preparação". Preencha a configuração, apague essa variável e inicie de novo.

## Hospedagem

- Precisa de **disco persistente**: tudo fica em um arquivo (`DB_PATH`). Serve um servidor próprio (VPS) ou uma plataforma com volume. **Vercel e similares não servem**: apagam o arquivo.
- Precisa de **HTTPS**. Sem ele o login não funciona em produção.
- Rode uma única cópia do site por vez.
- Atrás de proxy (quase toda plataforma): `CONFIAR_PROXY=1`. Sem isso, o limite de tentativas de login trata todos os visitantes como uma pessoa só.

## Backup

`npm run backup` copia e confere o banco com o site no ar, em `data/backups`. Agende todo dia e leve as cópias para outro lugar: elas contêm dados de saúde, então guarde com acesso restrito e longe da `CHAVE_SEGREDOS`. Para restaurar, siga os passos no início de `src/db/backup.js`.

## Para quem programa

`npm run dev` reinicia ao salvar; `npm test` roda os testes. Regras em [requisitos.md](requisitos.md), rotas e pastas em [contrato.md](contrato.md).
