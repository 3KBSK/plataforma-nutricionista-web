import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derivar = promisify(scrypt);
// OWASP: N=2^15, r=8, p=3 equivale a 2^17/p=1 gastando 32 MB por cálculo em vez de 128 MB.
const PADRAO = { N: 2 ** 15, r: 8, p: 3 };
const MAXMEM = 64 * 1024 * 1024;

export async function gerarHash(senha) {
  const sal = randomBytes(16);
  const chave = await derivar(senha.normalize('NFKC'), sal, 32, { ...PADRAO, maxmem: MAXMEM });
  return ['scrypt', PADRAO.N, PADRAO.r, PADRAO.p, sal.toString('base64'), chave.toString('base64')].join('$');
}

// Conta inexistente ou sem senha gasta o mesmo cálculo de uma conta real.
const HASH_FICTICIO = ['scrypt', PADRAO.N, PADRAO.r, PADRAO.p, randomBytes(16).toString('base64'), randomBytes(32).toString('base64')].join('$');

export async function conferirSenha(senha, hash) {
  const [, N, r, p, sal, esperado] = (hash ?? HASH_FICTICIO).split('$');
  const chave = Buffer.from(esperado, 'base64');
  const obtida = await derivar(senha.normalize('NFKC'), Buffer.from(sal, 'base64'), chave.length, { N: +N, r: +r, p: +p, maxmem: MAXMEM });
  return timingSafeEqual(obtida, chave) && Boolean(hash);
}

/** Devolve a mensagem de erro ou null. */
export function problemaNaSenha(senha) {
  if (typeof senha !== 'string' || senha.length < 12) return 'Use pelo menos 12 caracteres.';
  if (senha.length > 128) return 'Use no máximo 128 caracteres.';
  if (new Set(senha).size < 5) return 'Essa senha é repetitiva demais. Tente uma frase curta.';
  return null;
}
