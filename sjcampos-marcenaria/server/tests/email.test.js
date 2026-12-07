import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createNotificador, linkWhatsAppCliente, montarEmail } from '../src/services/email.js';
import { escaparHtml, limparTexto } from '../src/utils/sanitizar.js';

const pedido = {
  id: 7,
  criadoEm: '2026-12-06T22:00:00.000Z',
  nome: 'Ana',
  telefone: '(12) 99999-0000',
  email: 'ana@exemplo.com',
  ambiente: 'Closet / Dormitório',
  descricao: 'Medidas 2 x 3',
};

describe('e-mail de notificação', () => {
  it('escapa todo dado do cliente no HTML (mesmo que a sanitização falhasse)', () => {
    const { html, subject } = montarEmail({
      ...pedido,
      nome: '<script>alert(1)</script>',
      descricao: '"><img src=x onerror=alert(1)>',
      ambiente: '<b>x</b>',
    });
    assert.ok(!html.includes('<script>alert'));
    assert.ok(!html.includes('<img src=x'));
    assert.ok(!html.includes('<b>x</b>'));
    assert.ok(html.includes('&lt;script&gt;'));
    assert.ok(subject.includes('Novo orçamento #7'));
  });

  it('o assunto nunca contém quebras de linha (anti header injection)', () => {
    const { subject } = montarEmail({ ...pedido, nome: 'Ana\r\nBcc: alguem@x.com' });
    assert.ok(!/[\r\n]/.test(subject));
  });

  it('inclui o link wa.me com o telefone limpo e o prefixo 55', () => {
    assert.equal(linkWhatsAppCliente('(12) 99999-0000'), 'https://wa.me/5512999990000');
    assert.equal(linkWhatsAppCliente('+55 12 3333-4444'), 'https://wa.me/551233334444');
    assert.equal(linkWhatsAppCliente('123'), '');
    assert.ok(montarEmail(pedido).html.includes('href="https://wa.me/5512999990000"'));
  });

  it('chama a API do Resend com o remetente, destino, reply_to e chave corretos', async () => {
    let chamada;
    const notificar = createNotificador(
      { provider: 'resend', resendApiKey: 're_chave', destino: 'marcenaria@x.com', remetente: 'Site <a@b.com>' },
      { fetchImpl: async (url, opcoes) => { chamada = { url, opcoes }; return { ok: true, status: 200 }; } },
    );
    await notificar(pedido);
    assert.equal(chamada.url, 'https://api.resend.com/emails');
    assert.equal(chamada.opcoes.headers.Authorization, 'Bearer re_chave');
    const corpo = JSON.parse(chamada.opcoes.body);
    assert.deepEqual(corpo.to, ['marcenaria@x.com']);
    assert.equal(corpo.reply_to, 'ana@exemplo.com');
  });

  it('rejeita (para o chamador registrar) quando o Resend falha, sem vazar dados', async () => {
    const notificar = createNotificador(
      { provider: 'resend', resendApiKey: 'k', destino: 'a@b.com', remetente: 'x' },
      { fetchImpl: async () => ({ ok: false, status: 422 }) },
    );
    await assert.rejects(notificar(pedido), (erro) => /422/.test(erro.message) && !erro.message.includes('ana@'));
  });
});

describe('sanitização', () => {
  it('limpa vetores clássicos de XSS', () => {
    const vetores = [
      '<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '<svg/onload=alert(1)>',
      '<iframe src="javascript:alert(1)">', 'java\nscript:alert(1)', '<<script>script>alert(1)<</script>/script>',
      '<a href=" javascript:alert(1)">x</a>', '<!-- x --><b onclick=1>', '<script', 'data:text/html,<b>',
    ];
    for (const vetor of vetores) {
      const limpo = limparTexto(vetor).toLowerCase();
      assert.ok(!/<[a-z!\/]/.test(limpo), `tag restante em: ${vetor} -> ${limpo}`);
      assert.ok(!/javascript\s*:|onerror\s*=|onload\s*=|onclick\s*=|data:text\/html/.test(limpo), `vetor restante: ${limpo}`);
    }
  });

  it('remove caracteres de controle e bidi e escapa HTML na saída', () => {
    assert.equal(limparTexto('a\u0000b‮c​d'), 'abcd');
    assert.equal(escaparHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
});
