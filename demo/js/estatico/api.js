// Versão estática (GitHub Pages): responde no navegador ao pouco que as páginas públicas pedem à API.
// Nada é enviado nem guardado: criar conta e entrar só existem no site instalado.
import { MINUTO, DIA, diaLocal, diaSemana, gradeDoDia, localParaMs, somarDias } from './horarios.js';
import { JANELAS, REGRAS } from './dados.js';

// Horários já tomados, por dia da semana: mostram como fica um horário ocupado.
const TOMADOS = { 1: ['10:00'], 2: ['13:00'], 3: ['07:00', '16:00'], 4: ['10:00'] };

function horarios(busca) {
  const [tipo, modalidade, de] = ['tipo', 'modalidade', 'de'].map((c) => busca.get(c));
  const agora = new Date();
  const regras = REGRAS[tipo];
  const doDia = (dia) => {
    const ocupados = (TOMADOS[diaSemana(dia)] ?? []).map((h) => {
      const inicio = localParaMs(dia, h);
      return { inicio, fim: inicio + (REGRAS.primeira.duracao + REGRAS.primeira.intervalo) * MINUTO };
    });
    return gradeDoDia({ dia, modalidade, janelas: JANELAS, ocupados, agora, regras });
  };
  const dias = Array.from({ length: Number(busca.get('dias')) }, (_, i) => somarDias(de, i)).map((dia) => {
    const { livres, ocupados } = doDia(dia);
    return { dia, horarios: livres, ocupados };
  });
  let proximo = dias.find((d) => d.horarios.length)?.dia ?? null;
  const limite = diaLocal(new Date(agora.getTime() + regras.antecedencia_max_dias * DIA));
  for (let dia = de; !proximo && dia <= limite; dia = somarDias(dia, 1)) if (doDia(dia).livres.length) proximo = dia;
  return { dias, proximo_dia_livre: proximo };
}

const responder = (corpo, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });
const buscarDeVerdade = window.fetch.bind(window);
window.fetch = async (endereco, opcoes) => {
  if (typeof endereco !== 'string' || !endereco.startsWith('/api/')) return buscarDeVerdade(endereco, opcoes);
  const { pathname, searchParams } = new URL(endereco, location.origin);
  if (pathname === '/api/auth/eu') return responder({ usuario: null });
  if (pathname === '/api/horarios') return responder(horarios(searchParams));
  return responder({ erro: { codigo: 'demonstracao', mensagem: 'Esta é só uma demonstração das páginas: contas, reservas e consulta de documentos funcionam no site instalado. Nada do que você digitou foi enviado.' } }, 503);
};
