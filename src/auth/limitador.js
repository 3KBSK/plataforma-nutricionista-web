import { transacao } from '../db/index.js';

/**
 * Janela fixa por chave, gravada no banco (sobrevive a reinício). A janela não se estende com novas
 * tentativas, então nenhum bloqueio passa da duração dela.
 */
export function criarLimitador(db, agora) {
  const ler = db.prepare('SELECT falhas, expira_em FROM tentativas WHERE chave = ?');
  const somar = db.prepare(`INSERT INTO tentativas (chave, falhas, expira_em) VALUES (?, 1, ?)
    ON CONFLICT (chave) DO UPDATE SET falhas = falhas + 1`);
  const limpar = db.prepare('DELETE FROM tentativas WHERE expira_em <= ?');
  const apagar = db.prepare('DELETE FROM tentativas WHERE chave = ?');
  const diminuir = db.prepare('UPDATE tentativas SET falhas = falhas - 1 WHERE chave = ? AND falhas > 1');

  return {
    /**
     * Conta a tentativa ANTES de conferir a senha, para pedidos simultâneos não passarem juntos.
     * regras: [{ chave, limite, minutos }]. Devolve 0 se liberado, ou os segundos de espera.
     */
    consumir(regras) {
      return transacao(db, () => {
        const instante = agora();
        limpar.run(instante.toISOString());
        const espera = Math.max(0, ...regras.map(({ chave, limite }) => {
          const linha = ler.get(chave);
          return linha && linha.falhas >= limite ? Math.ceil((new Date(linha.expira_em) - instante) / 1000) : 0;
        }));
        if (espera === 0) {
          for (const { chave, minutos } of regras) somar.run(chave, new Date(+instante + minutos * 60_000).toISOString());
        }
        return espera;
      });
    },
    /** Deu certo: zera as chaves da conta e devolve só esta tentativa ao IP. */
    acertou(regras) {
      transacao(db, () => {
        for (const { chave, compartilhada } of regras) {
          if (!compartilhada || diminuir.run(chave).changes === 0) apagar.run(chave);
        }
      });
    },
  };
}
