import { enviarOrcamento } from './api.js';
import { mascararTelefone, validarCampo } from './validation.js';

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

function showError(field, message) {
  field.setAttribute('aria-invalid', String(Boolean(message)));
  field.closest('.field').querySelector('.field__error').textContent = message;
}

function bindForm(form) {
  const fields = [...form.querySelectorAll('input, select, textarea')];
  const button = form.querySelector('[type="submit"]');
  const label = button.querySelector('[data-label]');
  const status = form.querySelector('.form__status');

  function setStatus(message, type = '') {
    status.textContent = message;
    status.dataset.type = type;
  }

  form.addEventListener('input', ({ target }) => {
    if (target.name === 'telefone') target.value = mascararTelefone(target.value);
    if (target.getAttribute('aria-invalid') === 'true') {
      showError(target, validarCampo(target.name, target.value));
    }
    setStatus('');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled) return;

    let firstInvalid = null;
    for (const field of fields) {
      const message = validarCampo(field.name, field.value);
      showError(field, message);
      if (message) firstInvalid ??= field;
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const data = Object.fromEntries(new FormData(form));
    button.disabled = true;
    form.classList.add('is-loading');
    label.textContent = 'Enviando…';
    setStatus('');

    try {
      const response = await enviarOrcamento(data);
      form.reset();
      // textContent: nenhum texto vindo da rede é interpretado como HTML.
      setStatus(`${response.mensagem} Protocolo nº ${response.id}.`, 'ok');
    } catch (error) {
      for (const [name, message] of Object.entries(error.campos ?? {})) {
        const field = form.elements.namedItem(name);
        if (field) showError(field, message);
      }
      setStatus(error.message, 'error');
    } finally {
      button.disabled = false;
      form.classList.remove('is-loading');
      label.textContent = 'Enviar pedido';
    }
  });
}
