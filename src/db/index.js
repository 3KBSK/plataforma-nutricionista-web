import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const VERSAO_SCHEMA = 1;
// Chaves criadas depois do primeiro banco: entram vazias em quem já existe, e o painel preenche.
const CHAVES_NOVAS = ['inicios_primeira', 'inicios_retorno', 'taxa_cancelamento', 'preco_basico', 'preco_intermediario', 'preco_avancado'];

/** Abre o banco e, se estiver vazio, aplica o schema. `:memory:` é aceito. */
export function abrirBanco(caminho = process.env.DB_PATH || 'data/site.db') {
  if (caminho !== ':memory:') mkdirSync(dirname(resolve(caminho)), { recursive: true });
  const db = new DatabaseSync(caminho);
  try {
    // recursive_triggers: sem ele, INSERT OR REPLACE apagaria linha imutável sem disparar o trigger de DELETE.
    db.exec(`PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL; PRAGMA recursive_triggers = ON; PRAGMA trusted_schema = OFF;`);
    transacao(db, () => {
      const { user_version: versao } = db.prepare('PRAGMA user_version').get();
      if (versao === 0) db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
      else if (versao !== VERSAO_SCHEMA) {
        throw new Error(`Banco na versão ${versao}, mas o código espera a versão ${VERSAO_SCHEMA}.`);
      }
      const incluir = db.prepare("INSERT OR IGNORE INTO configuracao (chave, valor) VALUES (?, '')");
      for (const chave of CHAVES_NOVAS) incluir.run(chave);
    });
    return db;
  } catch (erro) {
    db.close();
    throw erro;
  }
}

/**
 * Executa `fn` (síncrona) em BEGIN IMMEDIATE, com rollback se ela lançar.
 * Chamada dentro de outra transação, participa da externa: não capture o erro no meio.
 */
export function transacao(db, fn) {
  if (db.isTransaction) return fn(db);
  db.exec('BEGIN IMMEDIATE');
  try {
    const resultado = fn(db);
    if (typeof resultado?.then === 'function') throw new TypeError('transacao() exige função síncrona.');
    db.exec('COMMIT');
    return resultado;
  } catch (erro) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw erro;
  }
}
