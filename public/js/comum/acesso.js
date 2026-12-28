// Partes comuns às telas de entrar, criar conta e definir senha.
import { $, $$, desenho } from './dom.js';
import { lerEscolha } from './horarios.js';
import { quando } from './formato.js';
import { alerta } from './ui.js';

/** Só caminho interno: nada de "//outro.site" nem "/\outro.site". */
export function destino(papel) {
  const volta = new URLSearchParams(location.search).get('volta');
  if (volta && /^\/(?![/\\])[^\\\s]*$/.test(volta) && volta.startsWith('/painel') === (papel === 'admin')) return volta;
  return papel === 'admin' ? '/painel' : '/minha-area';
}

for (const botao of $$('[data-ver-senha]')) {
  const campo = document.getElementById(botao.dataset.verSenha);
  botao.addEventListener('click', () => {
    const ver = campo.type === 'password';
    campo.type = ver ? 'text' : 'password';
    botao.setAttribute('aria-pressed', String(ver));
    botao.replaceChildren(desenho(ver ? 'i-ocultar' : 'i-ver'));
  });
}

// Quem veio do agendamento vê que o horário continua escolhido e não perde o caminho ao trocar de tela.
const { inicio } = lerEscolha();
const busca = new URLSearchParams(location.search);
if (inicio && busca.get('volta') === '/agendar') {
  $('#contexto')?.append(alerta('info', `Horário escolhido: ${quando(inicio).toLowerCase()}. Ele só fica reservado depois que você confirmar.`));
}
if (busca.has('volta')) {
  for (const link of $$('a[href="/criar-conta"], a[data-manter-volta]')) link.search = new URLSearchParams({ volta: busca.get('volta') });
}
