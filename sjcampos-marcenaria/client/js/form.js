import { enviarOrcamento } from './api.js';
import { icone } from './dom.js';
import { protegerFormulario } from './turnstile.js';
import { mascararTelefone, validarCampo } from './validation.js';
import { linkWhatsApp, mensagemDoPedido } from './whatsapp.js';

/** Cria uma instância do formulário (a partir do <template>) em cada espaço marcado. */
export function initForms() {
  const template = document.querySelector('#form-template');

  document.querySelectorAll('[data-form-slot]').forEach((slot) => {
    const fragment = template.content.cloneNode(true);
    // IDs únicos por instância.
    fragment.querySelectorAll('[id], [for], [aria-describedby]').forEach((element) => {
      for (const attribute of ['id', 'for', 'aria-describedby']) {
        const value = element.getAttribute(attribute);
        if (value) element.setAttribute(attribute, value.replace('__ID__', slot.dataset.formSlot));
      }
    });
    slot.append(fragment);
    bindForm(slot.querySelector('form'));
  });
}

/** Valor usado na validação: caixas de seleção viram 'sim' (marcada) ou '' (desmarcada). */
const valorDoCampo = (campo) => (campo.type === 'checkbox' ? (campo.checked ? 'sim' : '') : campo.value);

function showError(field, message) {
  field.setAttribute('aria-invalid', String(Boolean(message)));
  field.closest('.field').querySelector('.field__error').textContent = message;
}

function bindForm(form) {
  // O honeypot (name="website") é invisível: não é validado nem recebe mensagens de erro.
  const fields = [...form.querySelectorAll('input:not([data-honeypot]), select, textarea')];
  const button = form.querySelector('[type="submit"]');
  const label = button.querySelector('[data-label]');
  const status = form.querySelector('.form__status');
  const captcha = protegerFormulario(form); // Cloudflare Turnstile

  // Botão "Agilizar pelo WhatsApp", criado só quando o número da empresa está configurado.
  let whatsapp = null;
  function mostrarWhatsApp(href) {
    if (!href) return;
    if (!whatsapp) {
      whatsapp = document.createElement('a');
      whatsapp.className = 'btn btn--outline form__wa';
      whatsapp.target = '_blank';
      whatsapp.rel = 'noopener noreferrer';
      whatsapp.append(icone('message-circle'), document.createTextNode('Agilizar pelo WhatsApp'));
      status.after(whatsapp);
    }
    whatsapp.href = href;
    whatsapp.hidden = false;
  }

  function setStatus(message, type = '') {
    status.textContent = message;
    status.dataset.type = type;
    if (whatsapp) whatsapp.hidden = true;
  }

  form.addEventListener('input', ({ target }) => {
    if (target.name === 'telefone') target.value = mascararTelefone(target.value);
    if (target.getAttribute('aria-invalid') === 'true') {
      showError(target, validarCampo(target.name, valorDoCampo(target)));
    }
    setStatus('');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled) return;

    let firstInvalid = null;
    for (const field of fields) {
      const message = validarCampo(field.name, valorDoCampo(field));
      showError(field, message);
      if (message) firstInvalid ??= field;
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const data = Object.fromEntries(new FormData(form));
    data.aceite_privacidade = form.elements.namedItem('aceite_privacidade').checked; // booleano, como o servidor exige

    if (captcha.ativo) {
      const token = captcha.token();
      if (!token) {
        setStatus(
          captcha.falhou()
            ? 'Não foi possível carregar a verificação de segurança. Recarregue a página ou fale conosco pelo WhatsApp.'
            : 'Estamos concluindo a verificação de segurança. Tente novamente em alguns segundos.',
          'error',
        );
        return;
      }
      data['cf-turnstile-response'] = token;
    }

    button.disabled = true;
    form.classList.add('is-loading');
    label.textContent = 'Enviando…';
    setStatus('');

    try {
      const response = await enviarOrcamento(data);
      form.reset();
      // textContent: nenhum texto vindo da rede é interpretado como HTML.
      setStatus(`${response.mensagem}${response.id ? ` Protocolo nº ${response.id}.` : ''}`, 'ok');
      mostrarWhatsApp(linkWhatsApp(mensagemDoPedido(data, response.id)));
    } catch (error) {
      for (const [name, message] of Object.entries(error.campos ?? {})) {
        const field = form.elements.namedItem(name);
        if (field) showError(field, message);
      }
      setStatus(error.message, 'error');
    } finally {
      captcha.resetar(); // o token vale para um único envio
      button.disabled = false;
      form.classList.remove('is-loading');
      label.textContent = 'Enviar pedido';
    }
  });
}
