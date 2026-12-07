import { TURNSTILE_SITE_KEY } from './config.js';

const ESPERA_MAXIMA_MS = 15000;
let avisou = false;

/** O script da Cloudflare é carregado de forma assíncrona (index.html): aguarda até ficar pronto. */
function esperarApi() {
  return new Promise((resolve, reject) => {
    const inicio = Date.now();
    (function verificar() {
      if (window.turnstile?.render) return resolve(window.turnstile);
      if (Date.now() - inicio > ESPERA_MAXIMA_MS) return reject(new Error('Turnstile indisponível'));
      setTimeout(verificar, 100);
    })();
  });
}

/**
 * Liga o Cloudflare Turnstile a um formulário (container [data-turnstile]).
 * O widget só é criado quando o formulário aparece na tela, o que também cobre o formulário
 * do modal: ele fica oculto até ser aberto. O desafio é "interaction-only": o visitante
 * só vê algo se a Cloudflare precisar de uma confirmação.
 */
export function protegerFormulario(form) {
  const container = form.querySelector('[data-turnstile]');
  const semChave = !container || !TURNSTILE_SITE_KEY;

  if (semChave) {
    if (!avisou) {
      avisou = true;
      console.warn('[turnstile] TURNSTILE_SITE_KEY vazia em js/config.js: a verificação anti-robô está desligada.');
    }
    return { ativo: false, token: () => '', falhou: () => false, resetar() {} };
  }

  let widgetId = null;
  let token = '';
  let falhou = false;

  function criarWidget() {
    esperarApi()
      .then((turnstile) => {
        widgetId = turnstile.render(container, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: 'dark',
          size: 'flexible',
          appearance: 'interaction-only',
          language: 'pt-br',
          'refresh-expired': 'auto',
          callback: (valor) => { token = valor; falhou = false; },
          'expired-callback': () => { token = ''; },
          'timeout-callback': () => { token = ''; },
          'error-callback': () => { token = ''; falhou = true; },
        });
      })
      .catch(() => { falhou = true; });
  }

  if ('IntersectionObserver' in window) {
    const observador = new IntersectionObserver((entradas) => {
      if (!entradas.some((entrada) => entrada.isIntersecting)) return;
      observador.disconnect();
      criarWidget();
    }, { rootMargin: '300px 0px' });
    observador.observe(form);
  } else {
    criarWidget();
  }

  return {
    ativo: true,
    token: () => token,
    falhou: () => falhou,
    resetar() {
      token = '';
      if (widgetId !== null) window.turnstile?.reset(widgetId);
    },
  };
}
