// NYDC 2026 — Dedicated About Page Interactions

function initMobileMenu() {
  const hamburger = document.getElementById('hamburger-btn');
  const mobileMenu = document.getElementById('mobile-menu');
  if (!hamburger || !mobileMenu) return;

  hamburger.addEventListener('click', () => {
    const isOpen = mobileMenu.classList.toggle('is-open');
    mobileMenu.style.maxHeight = isOpen ? '520px' : '0px';
    hamburger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  });
}

function initPillarTabs() {
  const buttons = document.querySelectorAll('.pillar-tab-btn');
  const panels = document.querySelectorAll('.pillar-panel');
  if (!buttons.length || !panels.length) return;

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-pillar-target');

      buttons.forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');

      panels.forEach((panel) => {
        const match = panel.getAttribute('data-pillar-panel') === target;
        panel.classList.toggle('active', match);
        if (match) {
          panel.removeAttribute('hidden');
        } else {
          panel.setAttribute('hidden', '');
        }
      });
    });
  });
}

function initFaqAccordion() {
  const triggers = document.querySelectorAll('.faq-trigger');
  if (!triggers.length) return;

  triggers.forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const item = trigger.closest('.faq-item');
      const answerId = trigger.getAttribute('aria-controls');
      const answer = answerId ? document.getElementById(answerId) : null;
      if (!item || !answer) return;

      const willOpen = trigger.getAttribute('aria-expanded') !== 'true';
      trigger.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      item.classList.toggle('is-open', willOpen);

      if (willOpen) {
        answer.removeAttribute('hidden');
      } else {
        answer.setAttribute('hidden', '');
      }
    });
  });
}

function applyClosedAboutCta() {
  const cta = document.getElementById('about-cta-section');
  if (!cta || cta.dataset.closedApplied) return;
  cta.dataset.closedApplied = 'true';
  cta.innerHTML =
    '<div style="display:inline-flex;align-items:center;gap:10px;background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.3);border-radius:12px;padding:12px 24px;margin-bottom:20px;">' +
    '<span style="font-family:\'Outfit\',sans-serif;font-size:0.85rem;font-weight:600;color:#ef4444;letter-spacing:0.1em;text-transform:uppercase;">Registrations Closed</span>' +
    '</div>' +
    '<p class="font-body text-gray-400 text-lg tracking-wider" style="max-width:560px;margin:0 auto;">Registrations for NYDC 2026 are now closed. Follow us on Instagram for updates.</p>';
}

function syncRegistrationStatus() {
  try {
    const cached = typeof localStorage !== 'undefined' ? localStorage.getItem('nydc_reg_isOpen') : null;
    if (cached === 'false' || cached === null) {
      document.documentElement.classList.add('reg-closed');
      applyClosedAboutCta();
    }

    if (typeof fetch === 'function') {
      fetch('https://firestore.googleapis.com/v1/projects/nydc-72b34/databases/(default)/documents/settings/registration')
        .then((r) => r.json())
        .then((d) => {
          const isOpen = d && d.fields && d.fields.isOpen ? d.fields.isOpen.booleanValue !== false : true;
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem('nydc_reg_isOpen', isOpen ? 'true' : 'false');
          }
          if (isOpen) {
            document.documentElement.classList.remove('reg-closed');
            document.querySelectorAll('[data-reg-element]').forEach((el) => {
              el.style.removeProperty('display');
            });
          } else {
            document.documentElement.classList.add('reg-closed');
            document.querySelectorAll('[data-reg-element]').forEach((el) => {
              el.style.display = 'none';
            });
            applyClosedAboutCta();
          }
        })
        .catch(() => {});
    }
  } catch {
    // Safe fallback for non-browser environments
  }
}

function initAboutPage() {
  initMobileMenu();
  initPillarTabs();
  initFaqAccordion();
  syncRegistrationStatus();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initAboutPage);
} else {
  initAboutPage();
}
