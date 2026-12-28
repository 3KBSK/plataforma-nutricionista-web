import { createHash, randomBytes } from 'node:crypto';

export const resumo = (texto) => createHash('sha256').update(texto).digest('hex');
export const novoToken = () => randomBytes(32).toString('base64url');

const HORA = 3_600_000;
const PRAZOS = {
  admin: { inatividade: 2 * HORA, absoluto: 12 * HORA },
  paciente: { inatividade: 24 * HORA, absoluto: 7 * 24 * HORA },
};
const PRAZO_TOTP = 5 * 60_000;

export function criarSessoes(db, { agora, producao }) {
  // __Host- impede que um subdomínio plante o cookie; exige Secure, por isso só em produção.
  const nomeCookie = producao ? '__Host-sessao' : 'sessao';
  const opcoesCookie = { httpOnly: true, sameSite: 'lax', secure: producao, path: '/' };

  const inserir = db.prepare('INSERT INTO sessoes (token_hash, usuario_id, tipo, criada_em, ultimo_uso_em, expira_em) VALUES (?, ?, ?, ?, ?, ?)');
  const buscar = db.prepare(`SELECT s.token_hash, s.tipo, s.ultimo_uso_em, u.id, u.nome, u.email, u.papel
    FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
    WHERE s.token_hash = ? AND s.expira_em > ? AND u.situacao = 'ativa'`);
  const tocar = db.prepare('UPDATE sessoes SET ultimo_uso_em = ? WHERE token_hash = ?');
  const apagar = db.prepare('DELETE FROM sessoes WHERE token_hash = ?');
  const apagarTodas = db.prepare('DELETE FROM sessoes WHERE usuario_id = ?');
  const limpar = db.prepare('DELETE FROM sessoes WHERE expira_em <= ?');

  const hashDoPedido = (req) => {
    const token = lerCookie(req, nomeCookie);
    return token ? resumo(token) : null;
  };

  return {
    /** Sempre token novo (rotação): a sessão que veio no pedido é apagada. */
    abrir(req, res, usuario, tipo = 'completa') {
      const token = novoToken();
      const instante = agora();
      const duracao = tipo === 'completa' ? PRAZOS[usuario.papel].absoluto : PRAZO_TOTP;
      limpar.run(instante.toISOString());
      apagar.run(hashDoPedido(req) ?? '');
      inserir.run(resumo(token), usuario.id, tipo, instante.toISOString(), instante.toISOString(), new Date(+instante + duracao).toISOString());
      res.cookie(nomeCookie, token, { ...opcoesCookie, maxAge: duracao });
    },
    /** Devolve { id, nome, email, papel } da sessão do tipo pedido, ou null. */
    ler(req, tipo = 'completa') {
      const hash = hashDoPedido(req);
      const instante = agora();
      const linha = hash && buscar.get(hash, instante.toISOString());
      if (!linha || linha.tipo !== tipo) return null;
      const parada = instante - new Date(linha.ultimo_uso_em);
      if (parada > PRAZOS[linha.papel].inatividade) {
        apagar.run(hash);
        return null;
      }
      if (parada > 60_000) tocar.run(instante.toISOString(), hash); // no máximo uma escrita por minuto
      return { id: linha.id, nome: linha.nome, email: linha.email, papel: linha.papel };
    },
    encerrar(req, res) {
      apagar.run(hashDoPedido(req) ?? '');
      res.clearCookie(nomeCookie, opcoesCookie);
    },
    encerrarTodas: (usuarioId) => apagarTodas.run(usuarioId),
  };
}

export function lerCookie(req, nome) {
  for (const parte of (req.headers.cookie ?? '').split(';')) {
    const corte = parte.indexOf('=');
    if (corte > 0 && parte.slice(0, corte).trim() === nome) return parte.slice(corte + 1).trim();
  }
  return null;
}
