import express from 'express';
import { configuracaoPublica, lerConfiguracao } from '../servicos/configuracao.js';
import { horariosLivres } from '../servicos/agenda.js';
import { diaLocal } from '../servicos/horarios.js';
import { verificarCodigo } from '../servicos/planos.js';
import { dia, inteiroDaQuery, opcao, texto, validar } from '../servicos/validar.js';

export function rotasPublicas({ db, agora }) {
  const rotas = express.Router();

  rotas.get('/config', (req, res) => res.json(configuracaoPublica(lerConfiguracao(db), agora())));

  rotas.get('/horarios', (req, res) => {
    const q = validar(req.query, {
      tipo: opcao('primeira', 'retorno').obrigatorio,
      modalidade: opcao('presencial', 'online').obrigatorio,
      de: dia, dias: inteiroDaQuery(1, 28, 7),
    });
    const quando = agora();
    res.json(horariosLivres(db, lerConfiguracao(db), { ...q, de: q.de ?? diaLocal(quando), agora: quando }));
  });

  rotas.get('/verificar', (req, res) => {
    res.json(verificarCodigo(db, validar(req.query, { codigo: texto(40).obrigatorio }).codigo));
  });

  return rotas;
}
