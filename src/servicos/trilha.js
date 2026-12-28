/** Quem, quando, ação, tipo e id. Nunca o conteúdo. */
export function registrar(db, { usuario, agora, acao, tipo, id, paciente_id = null }) {
  db.prepare(`INSERT INTO trilha_acesso (usuario_id, acao, tipo, registro_id, paciente_id, registrado_em)
    VALUES (?, ?, ?, ?, ?, ?)`).run(usuario.id, acao, tipo, id, paciente_id, agora.toISOString());
}
