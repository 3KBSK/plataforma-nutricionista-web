// Em todas as páginas: item atual do menu, menu do celular, sair e atalho de quem já entrou.
import { $, $$ } from './dom.js';
import { api, sessao } from './api.js';
import { deslizante } from './deslizante.js';
import './ima.js';
import { podeSair } from './rascunho.js';
import { falhou, ligarMenu, ocupar } from './ui.js';

const aqui = location.pathname.replace(/(.)\/$/, '$1');
const RAIZES = ['/', '/painel', '/minha-area'];
for (const link of $$('[data-nav] a[href^="/"]')) {
  const destino = link.getAttribute('href');
  const { tambem } = link.dataset;
  if (aqui === destino || (!RAIZES.includes(destino) && aqui.startsWith(`${destino}/`)) || (tambem && aqui.startsWith(tambem))) {
    link.setAttribute('aria-current', 'page');
  }
}

// Cartão do menu: segue ponteiro e foco, e volta para a página atual.
const menu = $('.navegacao ul');
if (menu) {
  let visitado = null;
  const deslizar = deslizante(menu, () => visitado ?? $('a[aria-current]:not(.botao)', menu)?.parentElement);
  const visitar = (e) => { visitado = e.target.closest?.('li:not(:has(.botao))') ?? null; deslizar(); };
  const voltar = () => { visitado = null; deslizar(); };
  menu.addEventListener('pointerover', visitar);
  menu.addEventListener('focusin', visitar);
  menu.addEventListener('pointerleave', voltar);
  menu.addEventListener('focusout', voltar);
}
const topo = $('.topo');
if (topo) {
  const sombra = () => topo.toggleAttribute('data-rolou', scrollY > topo.offsetTop && scrollY > 8);
  addEventListener('scroll', sombra, { passive: true });
  sombra();
}

const botaoMenu = $('[data-menu]');
if (botaoMenu) ligarMenu(botaoMenu, document.getElementById(botaoMenu.getAttribute('aria-controls')));

for (const botao of $$('[data-sair]')) {
  botao.addEventListener('click', () => ocupar(botao, 'Saindo…', async () => {
    try {
      if (!await podeSair()) return;
      await api.post('/auth/sair');
      sessionStorage.clear();
      location.assign('/');
    } catch (erro) { falhou(erro); }
  }));
}

sessao.then((usuario) => {
  if (!usuario) return;
  for (const link of $$('[data-entrar]')) {
    link.href = usuario.papel === 'admin' ? '/painel' : '/minha-area';
    link.firstElementChild.textContent = usuario.papel === 'admin' ? 'Painel' : 'Minha área';
  }
});
