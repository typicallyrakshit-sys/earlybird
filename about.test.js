import { describe, expect, test, beforeEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';

const aboutHtml = fs.readFileSync(path.resolve(__dirname, './registration/html/about.html'), 'utf8');
const aboutJs = fs.readFileSync(path.resolve(__dirname, './registration/js/about.js'), 'utf8');
const rootAboutRedirectHtml = fs.readFileSync(path.resolve(__dirname, './about.html'), 'utf8');
const indexHtml = fs.readFileSync(path.resolve(__dirname, './index.html'), 'utf8');
const teamHtml = fs.readFileSync(path.resolve(__dirname, './registration/html/team.html'), 'utf8');

function mountAboutPage({ regOpen = 'true' } = {}) {
  localStorage.clear();
  if (regOpen !== null) {
    localStorage.setItem('nydc_reg_isOpen', regOpen);
  }
  document.documentElement.className = '';
  document.documentElement.innerHTML = aboutHtml;
  globalThis.fetch = vi.fn(() => new Promise(() => {}));
  // Execute companion external script in jsdom
  new Function(aboutJs)();
}

describe('NYDC 2026 Dedicated About Page', () => {
  beforeEach(() => {
    mountAboutPage({ regOpen: 'true' });
  });

  test('renders semantic structure, page title, and external CSS/JS assets', () => {
    expect(document.title).toBe('About — NYDC 2026');
    expect(document.querySelector('nav#main-nav')).not.toBeNull();
    expect(document.querySelector('main.about-main')).not.toBeNull();
    expect(document.querySelector('header.about-hero h1')).not.toBeNull();
    expect(document.querySelector('footer#footer')).not.toBeNull();

    const links = Array.from(document.querySelectorAll('link[rel="stylesheet"]')).map((l) => l.getAttribute('href'));
    expect(links).toContain('../../NYDC-Final-main/css/styles.css');
    expect(links).toContain('../css/about.css');

    const script = document.querySelector('script[src="../js/about.js"]');
    expect(script).not.toBeNull();

    const imgs = Array.from(document.querySelectorAll('img')).map((img) => img.getAttribute('src'));
    expect(imgs).toContain('../../NYDC-Final-main/images/nydc-logo.png');
    expect(imgs).toContain('../../NYDC-Final-main/images/viksit.jpeg');
  });

  test('marks About link as active and includes required site navigation routes', () => {
    const activeLink = document.querySelector('nav .nav-link-item.is-active');
    expect(activeLink).not.toBeNull();
    expect(activeLink.getAttribute('href')).toBe('about.html');
    expect(activeLink.getAttribute('aria-current')).toBe('page');

    const navHrefs = Array.from(document.querySelectorAll('nav a')).map((a) => a.getAttribute('href'));
    expect(navHrefs).toContain('../../index.html');
    expect(navHrefs).toContain('agenda.html');
    expect(navHrefs).toContain('team.html');
    expect(navHrefs).toContain('../registration.html');
  });

  test('toggles mobile navigation drawer on hamburger button click', () => {
    const btn = document.getElementById('hamburger-btn');
    const menu = document.getElementById('mobile-menu');

    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(menu.classList.contains('is-open')).toBe(false);

    btn.dispatchEvent(new Event('click', { bubbles: true }));
    expect(menu.classList.contains('is-open')).toBe(true);
    expect(menu.style.maxHeight).toBe('520px');
    expect(btn.getAttribute('aria-expanded')).toBe('true');

    btn.dispatchEvent(new Event('click', { bubbles: true }));
    expect(menu.classList.contains('is-open')).toBe(false);
    expect(menu.style.maxHeight).toBe('0px');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
  });

  test('switches Four Pillars tabs and panels on click', () => {
    const innovationBtn = document.querySelector('[data-pillar-target="innovation"]');
    const diplomacyBtn = document.querySelector('[data-pillar-target="diplomacy"]');
    const innovationPanel = document.querySelector('[data-pillar-panel="innovation"]');
    const diplomacyPanel = document.querySelector('[data-pillar-panel="diplomacy"]');

    expect(diplomacyBtn.classList.contains('active')).toBe(true);
    expect(diplomacyPanel.hasAttribute('hidden')).toBe(false);
    expect(innovationPanel.hasAttribute('hidden')).toBe(true);

    innovationBtn.dispatchEvent(new Event('click', { bubbles: true }));

    expect(innovationBtn.classList.contains('active')).toBe(true);
    expect(innovationBtn.getAttribute('aria-selected')).toBe('true');
    expect(diplomacyBtn.classList.contains('active')).toBe(false);
    expect(diplomacyBtn.getAttribute('aria-selected')).toBe('false');
    expect(innovationPanel.classList.contains('active')).toBe(true);
    expect(innovationPanel.hasAttribute('hidden')).toBe(false);
    expect(diplomacyPanel.classList.contains('active')).toBe(false);
    expect(diplomacyPanel.hasAttribute('hidden')).toBe(true);
  });

  test('toggles FAQ accordion items open and closed on click', () => {
    const trigger = document.querySelector('.faq-trigger[aria-controls="faq-ans-1"]');
    const item = trigger.closest('.faq-item');
    const answer = document.getElementById('faq-ans-1');

    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(item.classList.contains('is-open')).toBe(false);
    expect(answer.hasAttribute('hidden')).toBe(true);

    trigger.dispatchEvent(new Event('click', { bubbles: true }));
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(item.classList.contains('is-open')).toBe(true);
    expect(answer.hasAttribute('hidden')).toBe(false);

    trigger.dispatchEvent(new Event('click', { bubbles: true }));
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(item.classList.contains('is-open')).toBe(false);
    expect(answer.hasAttribute('hidden')).toBe(true);
  });

  test('handles closed registration state gracefully', () => {
    mountAboutPage({ regOpen: 'false' });
    expect(document.documentElement.classList.contains('reg-closed')).toBe(true);
    const cta = document.getElementById('about-cta-section');
    expect(cta.textContent).toContain('Registrations Closed');
  });

  test('updates main index, team navigation, and root redirect to registration/html/about.html', () => {
    expect(indexHtml).toContain('href="registration/html/about.html"');
    expect(teamHtml).toContain('href="about.html"');
    expect(rootAboutRedirectHtml).toContain('url=registration/html/about.html');
  });
});
