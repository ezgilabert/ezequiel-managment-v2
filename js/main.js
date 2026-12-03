import { initTheme } from './modules/theme.js';
import { initNavigation } from './modules/navigation.js';
import { initScrollAnimations } from './modules/scrollAnimations.js';
import { initServices } from './modules/services.js';
import { RetroTv } from './modules/retroTv.js';
import { initHeroCarousel } from './modules/heroCarousel.js';
import { initLoader } from './loader.js';

/**
 * Initialize core UI elements as soon as the DOM is parsed.
 * This ensures immediate interactivity for the user.
 */
function initImmediateUI() {
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  initLoader();
  initTheme();
  initNavigation();
  initScrollAnimations();
  initHeroCarousel();
  new RetroTv('tvCanvas');
}

function initDeferredAssets() {
  initServices();
}

function initApp() {
  initImmediateUI();
  if (document.readyState === 'complete') {
    initDeferredAssets();
  } else {
    window.addEventListener('load', initDeferredAssets, { once: true });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp, { once: true });
} else {
  initApp();
}