import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gerar } from '../src/estatico/gerar.js';

const raiz = fileURLToPath(new URL('../', import.meta.url));
const arquivos = (pasta) => readdirSync(pasta, { recursive: true }).filter((n) => statSync(path.join(pasta, n)).isFile()).sort();
const ler = (arquivo) => readFileSync(arquivo, 'latin1').replaceAll('\r\n', '\n');

test('versão do GitHub Pages: em dia com o site, sem link quebrado e sem endereço na raiz', async (t) => {
  const pasta = mkdtempSync(path.join(tmpdir(), 'estatico-'));
  t.after(() => rmSync(pasta, { recursive: true, force: true }));
  await gerar(pasta);

  assert.deepEqual(arquivos(path.join(raiz, 'demo')), arquivos(path.join(pasta, 'demo')), 'rode npm run demo:github');
  for (const nome of arquivos(pasta)) {
    assert.ok(ler(path.join(raiz, nome)) === ler(path.join(pasta, nome)), `${nome} está desatualizado: rode npm run demo:github`);
  }

  const demo = path.join(pasta, 'demo');
  for (const nome of arquivos(demo).filter((n) => n.endsWith('.html'))) {
    const html = readFileSync(path.join(demo, nome), 'utf8');
    assert.ok(!/R\$\s*\d/.test(html), `${nome}: preço só pode aparecer a partir de 23/01/2027`);
    for (const [, alvo] of html.matchAll(/\b(?:href|src)="([^"]*)"/g)) {
      if (/^(#|https?:|mailto:|tel:)/.test(alvo)) continue;
      assert.ok(!alvo.startsWith('/'), `${nome}: ${alvo} sai da pasta do site`);
      const arquivo = path.join(demo, alvo.replace(/[?#].*/, ''));
      assert.ok(existsSync(arquivo) || existsSync(`${arquivo}.html`), `${nome}: ${alvo} não existe`);
    }
  }
});
