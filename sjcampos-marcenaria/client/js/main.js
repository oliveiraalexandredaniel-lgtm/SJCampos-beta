import { aquecerApi } from './api.js';
import { initCarousel } from './carousel.js';
import { initCompany } from './company.js';
import { initForms } from './form.js';
import { initModal } from './modal.js';
import { initNavbar } from './navbar.js';
import { initParallax } from './parallax.js';
import { initReveal } from './reveal.js';
import { initServices } from './services.js';
import { initWhatsApp } from './whatsapp.js';

// Cada módulo é isolado: uma falha em um deles não derruba os demais.
for (const init of [initForms, initModal, initNavbar, initReveal, initParallax, initCarousel, initServices, initCompany, initWhatsApp, aquecerApi]) {
  try {
    init();
  } catch (error) {
    console.error(`[${init.name}]`, error);
  }
}
