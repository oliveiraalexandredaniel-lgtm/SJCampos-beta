import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const cliente = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client');
const arquivosJs = fs.readdirSync(path.join(cliente, 'js')).filter((f) => f.endsWith('.js'));

describe('front-end', () => {
  it('nunca usa APIs que interpretam texto como HTML ou código', () => {
    const proibidos = /\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval|new Function)\b/;
    for (const arquivo of arquivosJs) {
      const codigo = fs.readFileSync(path.join(cliente, 'js', arquivo), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      assert.ok(!proibidos.test(codigo), `${arquivo} usa uma API proibida`);
    }
  });

  it('o _headers contém os cabeçalhos exigidos e o robots.txt bloqueia /api/', () => {
    const headers = fs.readFileSync(path.join(cliente, '_headers'), 'utf8');
    for (const linha of ['X-Frame-Options: DENY', 'X-Content-Type-Options: nosniff', 'Referrer-Policy: strict-origin-when-cross-origin']) {
      assert.ok(headers.includes(linha), linha);
    }
    assert.match(fs.readFileSync(path.join(cliente, 'robots.txt'), 'utf8'), /Disallow: \/api\//);
  });

  it('o formulário tem o consentimento obrigatório, o Turnstile e o link de privacidade no rodapé', () => {
    const html = fs.readFileSync(path.join(cliente, 'index.html'), 'utf8');
    assert.match(html, /<input type="checkbox"[^>]*name="aceite_privacidade"[^>]*required/);
    assert.match(html, /Li e concordo com a <a href="privacidade\.html" target="_blank" rel="noopener">Política de Privacidade<\/a> e autorizo o contato para orçamento\./);
    assert.match(html, /data-turnstile/);
    assert.match(html, /challenges\.cloudflare\.com\/turnstile\/v0\/api\.js/);
    const rodape = html.slice(html.indexOf('<footer'), html.indexOf('</footer>'));
    assert.match(rodape, /href="privacidade\.html"/);
  });

  it('a página de privacidade existe e cobre os pontos exigidos', () => {
    const html = fs.readFileSync(path.join(cliente, 'privacidade.html'), 'utf8');
    for (const trecho of ['Nome', 'WhatsApp', 'E-mail', 'até 12 meses', 'exclusão', 'acesso', 'correção', 'LGPD']) {
      assert.ok(html.includes(trecho), `falta: ${trecho}`);
    }
  });

  it('o CSP do _headers libera o Turnstile somente em script-src e frame-src', () => {
    const csp = fs.readFileSync(path.join(cliente, '_headers'), 'utf8').match(/Content-Security-Policy: (.*)/)[1];
    assert.match(csp, /script-src [^;]*https:\/\/challenges\.cloudflare\.com/);
    assert.match(csp, /frame-src https:\/\/challenges\.cloudflare\.com/);
    assert.ok(!/script-src [^;]*unsafe-inline/.test(csp));
  });

  it('o formulário tem o honeypot invisível', () => {
    const html = fs.readFileSync(path.join(cliente, 'index.html'), 'utf8');
    assert.match(html, /name="website"/);
    assert.match(html, /tabindex="-1"/);
  });
});
