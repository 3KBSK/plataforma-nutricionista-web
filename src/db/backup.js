// npm run backup            cópia verificada em data/backups/ (BACKUP_DIR troca a pasta)
//
// Restaurar: 1) pare o servidor; 2) guarde o banco atual e apague site.db-wal e site.db-shm;
// 3) copie o arquivo de backup para o lugar de site.db; 4) inicie com a mesma CHAVE_SEGREDOS.
// O backup contém dados de saúde: mantenha em local restrito, e a CHAVE_SEGREDOS em outro lugar.
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync, backup } from 'node:sqlite';

/** Copia com o site no ar, confere a cópia e devolve o caminho. Cópia com defeito é descartada. */
export async function fazerBackup({ origem, pasta, agora = new Date() }) {
  if (!existsSync(origem)) throw new Error(`Banco não encontrado: ${origem}`);
  mkdirSync(pasta, { recursive: true });
  const destino = join(pasta, `site-${agora.toISOString().replace(/[:.]/g, '-')}.db`);
  const parcial = `${destino}.parcial`;
  const banco = new DatabaseSync(origem);
  try {
    await backup(banco, parcial);
    const copia = new DatabaseSync(parcial);
    try {
      copia.exec('PRAGMA journal_mode = DELETE'); // deixa o backup em um arquivo só
      const { integrity_check: integridade } = copia.prepare('PRAGMA integrity_check').get();
      const orfaos = copia.prepare('PRAGMA foreign_key_check').all().length;
      if (integridade !== 'ok' || orfaos) throw new Error(`Backup reprovado: integridade "${integridade}", ${orfaos} referência(s) quebrada(s).`);
    } finally {
      copia.close();
    }
    renameSync(parcial, destino);
    return destino;
  } finally {
    banco.close();
    rmSync(parcial, { force: true });
  }
}

if (import.meta.main) {
  try {
    const destino = await fazerBackup({ origem: process.env.DB_PATH || 'data/site.db', pasta: process.env.BACKUP_DIR || 'data/backups' });
    console.log(`Backup conferido: ${destino}`);
  } catch (erro) {
    console.error(`Backup não concluído: ${erro.message}`);
    process.exitCode = 1;
  }
}
