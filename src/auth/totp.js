import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PASSO_MS = 30_000;

export function base32(bytes) {
  const bits = [...bytes].map((b) => b.toString(2).padStart(8, '0')).join('');
  return bits.match(/.{1,5}/g).map((g) => ALFABETO[parseInt(g.padEnd(5, '0'), 2)]).join('');
}

function deBase32(texto) {
  const bits = [...texto].map((c) => ALFABETO.indexOf(c).toString(2).padStart(5, '0')).join('');
  return Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
}

export const gerarSegredo = () => base32(randomBytes(20));

function codigoDoPasso(segredo, passo) {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(passo));
  const mac = createHmac('sha1', deBase32(segredo)).update(contador).digest();
  const valor = mac.readUInt32BE(mac[19] & 15) & 0x7fffffff;
  return String(valor % 1_000_000).padStart(6, '0');
}

/** Código de seis dígitos do instante `agora` (RFC 6238, SHA-1, 30 s). */
export const codigoTotp = (segredo, agora = new Date()) => codigoDoPasso(segredo, Math.floor(agora / PASSO_MS));

/** Devolve o passo aceito (tolera um passo de atraso ou adiantamento) ou null. O passo precisa ser maior que o último usado. */
export function conferirTotp(segredo, codigo, agora, ultimoPasso) {
  const atual = Math.floor(agora / PASSO_MS);
  let aceito = null;
  for (const passo of [atual - 1, atual, atual + 1]) {
    const igual = timingSafeEqual(Buffer.from(codigoDoPasso(segredo, passo)), Buffer.from(codigo));
    if (igual && passo > ultimoPasso && aceito === null) aceito = passo;
  }
  return aceito;
}

// ---- segredo cifrado em repouso (AES-256-GCM)
// Formato: <origem>:<iv>.<tag>.<cifra>. Origem "v1" = CHAVE_SEGREDOS; "dev" = chave fixa e pública, só fora de produção.
// Assim um banco criado sem a chave continua abrindo em desenvolvimento depois que ela for definida, e nunca em produção.
const CHAVE_DEV = createHash('sha256').update('chave-de-desenvolvimento-sem-valor').digest();

/** Lê e valida CHAVE_SEGREDOS. Lança em produção se ela faltar; em desenvolvimento usa a chave pública. */
export function lerChave({ producao = process.env.NODE_ENV === 'production', valor = process.env.CHAVE_SEGREDOS } = {}) {
  if (valor) {
    if (!/^[0-9a-f]{64}$/i.test(valor)) {
      throw new Error('CHAVE_SEGREDOS inválida: use 64 caracteres hexadecimais (32 bytes). Gere com: node -e "console.log(crypto.randomBytes(32).toString(\'hex\'))"');
    }
    return { origem: 'v1', bytes: Buffer.from(valor, 'hex'), producao };
  }
  if (producao) {
    throw new Error('CHAVE_SEGREDOS não definida. Em produção ela é obrigatória. Gere com: node -e "console.log(crypto.randomBytes(32).toString(\'hex\'))"');
  }
  return { origem: 'dev', bytes: CHAVE_DEV, producao };
}

export function cifrar(texto, chave) {
  const iv = randomBytes(12);
  const cifra = createCipheriv('aes-256-gcm', chave.bytes, iv);
  const dados = Buffer.concat([cifra.update(texto, 'utf8'), cifra.final()]);
  return `${chave.origem}:${[iv, cifra.getAuthTag(), dados].map((b) => b.toString('base64')).join('.')}`;
}

export function decifrar(guardado, chave) {
  const [origem, corpo] = guardado.split(':');
  if (origem === 'dev' && chave.producao) {
    throw new Error('Conta criada com a chave de desenvolvimento. Rode criar-admin com --redefinir e CHAVE_SEGREDOS definida.');
  }
  if (origem === 'v1' && chave.origem !== 'v1') throw new Error('CHAVE_SEGREDOS não definida, e este banco foi criado com ela.');
  const [iv, tag, dados] = corpo.split('.').map((p) => Buffer.from(p, 'base64'));
  const decifra = createDecipheriv('aes-256-gcm', origem === 'dev' ? CHAVE_DEV : chave.bytes, iv, { authTagLength: 16 });
  decifra.setAuthTag(tag);
  try {
    return Buffer.concat([decifra.update(dados), decifra.final()]).toString('utf8');
  } catch {
    throw new Error('CHAVE_SEGREDOS não corresponde à chave usada para criar esta conta.');
  }
}
