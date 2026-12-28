// Roda antes do corpo: o CSS só recolhe o menu quando há JS para abri-lo.
document.documentElement.classList.add('js');
addEventListener('error', (e) => {
  if (e.target instanceof HTMLScriptElement) document.documentElement.classList.remove('js');
}, true);
