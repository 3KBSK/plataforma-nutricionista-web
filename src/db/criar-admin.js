// npm run criar-admin -- --nome "Nome Completo" --email conta@dominio [--redefinir]
// --redefinir troca senha, segredo TOTP e códigos da conta existente (celular perdido, por exemplo).
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { gerarHash } from '../auth/senha.js';
import { resumo } from '../auth/sessao.js';
import { base32, cifrar, gerarSegredo, lerChave } from '../auth/totp.js';
import { abrirBanco, transacao } from './index.js';

/** Cria a conta da nutricionista e devolve as credenciais em claro, que não são guardadas. */
export async function criarAdmin(db, { nome, email, senha = randomBytes(15).toString('base64url'), redefinir = false }) {
  const chave = lerChave();
  const emailLimpo = email.trim().toLowerCase();
  const segredo = gerarSegredo();
  const codigos = Array.from({ length: 10 }, () => base32(randomBytes(10)).match(/.{4}/g).join('-'));
  const hash = await gerarHash(senha);

  transacao(db, () => {
    const existente = db.prepare("SELECT id, email FROM usuarios WHERE papel = 'admin'").get();
    let id;
    if (redefinir) {
      if (existente?.email !== emailLimpo) throw new Error('Não há conta de administração com esse e-mail.');
      id = existente.id;
      db.prepare("UPDATE usuarios SET senha_hash = ?, totp_segredo = ?, totp_ultimo_passo = 0, situacao = 'ativa' WHERE id = ?")
        .run(hash, cifrar(segredo, chave), id);
      db.prepare('DELETE FROM sessoes WHERE usuario_id = ?').run(id);
      db.prepare('DELETE FROM codigos_recuperacao WHERE usuario_id = ?').run(id);
    } else {
      if (existente) throw new Error('Já existe uma conta de administração. Para trocar senha e segundo fator, use --redefinir.');
      ({ id } = db.prepare("INSERT INTO usuarios (papel, nome, email, senha_hash, totp_segredo) VALUES ('admin', ?, ?, ?, ?) RETURNING id")
        .get(nome.trim(), emailLimpo, hash, cifrar(segredo, chave)));
    }
    const inserir = db.prepare('INSERT INTO codigos_recuperacao (codigo_hash, usuario_id) VALUES (?, ?)');
    for (const codigo of codigos) inserir.run(resumo(codigo.replaceAll('-', '')), id);
  });
  return { email: emailLimpo, senha, segredo, codigos };
}

export function imprimirCredenciais({ email, senha, segredo, codigos }) {
  console.log(`
E-mail: ${email}
Senha:  ${senha}
Segredo TOTP (digite no aplicativo autenticador, "inserir chave de configuração", baseado em tempo):
  ${segredo}
  otpauth://totp/Consultorio:${encodeURIComponent(email)}?secret=${segredo}&issuer=Consultorio
Códigos de recuperação (cada um vale uma vez, no lugar do código do aplicativo):
  ${codigos.join('\n  ')}
`);
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({ options: { nome: { type: 'string' }, email: { type: 'string' }, redefinir: { type: 'boolean' } } });
    if (!values.email || (!values.nome && !values.redefinir)) {
      const terminal = createInterface({ input: process.stdin, output: process.stdout });
      if (!values.redefinir) values.nome ??= await terminal.question('Nome completo: ');
      values.email ??= await terminal.question('E-mail: ');
      terminal.close();
    }
    const db = abrirBanco();
    try {
      imprimirCredenciais(await criarAdmin(db, values));
    } finally {
      db.close();
    }
    console.log('Guarde estes dados agora: eles não serão mostrados de novo.');
    if (!process.env.CHAVE_SEGREDOS) console.warn('Aviso: sem CHAVE_SEGREDOS, esta conta só funciona em desenvolvimento.');
  } catch (erro) {
    console.error(`Não foi possível criar a conta: ${erro.message}`);
    process.exitCode = 1;
  }
}
