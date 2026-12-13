# TASK PLAN: Implement Dedicated About Page for NYDC 2026 Web App

## Current Objective
Create a standalone, dedicated **About** page (`about.html`) with companion external CSS (`about.css`) and external JS (`about.js`) that matches the NYDC 2026 design system (dark theme `#000`/`#0a0505`, crimson `#8b1a1a` accents, Cormorant Garamond + Outfit typography, neo-brutalist cards, inset frame, grainy borders), includes rich placeholder content and interactive features (mobile nav, pillar tabs/cards, FAQ accordion, registration status check), integrates into site navigation, and passes Vitest DOM interaction tests.

## Dependency Map & Files to Read/Analyze
- [x] `/Users/sd/zuzu/earlybird/index.html` — Main landing page, nav bar, hero, about/vision/viksit sections, footer, registration status script
- [x] `/Users/sd/zuzu/earlybird/NYDC-Final-main/css/styles.css` — Tailwind v4 design utilities & Google Fonts
- [x] `/Users/sd/zuzu/earlybird/registration/css/registration.css` — CSS variables, `.bg-ambience`, `.border-frame`, `.grainy-border-left/right`, `.top-banner`
- [x] `/Users/sd/zuzu/earlybird/registration/html/team.html` & `/Users/sd/zuzu/earlybird/registration/css/team.css` — Standalone subpage conventions
- [x] `/Users/sd/zuzu/earlybird/package.json` & `/Users/sd/zuzu/earlybird/index.test.js` — Vitest + jsdom configuration

## Files to Create/Modify
1. **`/Users/sd/zuzu/earlybird/TASK_PLAN.md`** — Planning & progress checklist
2. **`/Users/sd/zuzu/earlybird/about.css`** (New) — External stylesheet matching design system + interactive states
3. **`/Users/sd/zuzu/earlybird/about.js`** (New) — External JS for mobile menu toggle, pillar/roadmap tabs, FAQ accordion, fade-up animations, and registration status sync
4. **`/Users/sd/zuzu/earlybird/about.html`** (New) — Dedicated standalone About page HTML
5. **`/Users/sd/zuzu/earlybird/index.html`** (Modify) — Update desktop & mobile "About" navigation items to link to `about.html`
6. **`/Users/sd/zuzu/earlybird/registration/html/team.html`** (Modify) — Update desktop & mobile "About" navigation items to link to `../../about.html`
7. **`/Users/sd/zuzu/earlybird/sitemap.xml`** (Modify) — Add `https://nydc.co.in/about.html` entry
8. **`/Users/sd/zuzu/earlybird/about.test.js`** (New) — Vitest + jsdom automated verification tests

## Step-by-Step Implementation Sequence
- [x] **Step 1:** Draft and save `TASK_PLAN.md` at project root
- [x] **Step 2:** Create external stylesheet `/Users/sd/zuzu/earlybird/about.css`
- [x] **Step 3:** Create external script `/Users/sd/zuzu/earlybird/about.js`
- [x] **Step 4:** Create standalone `/Users/sd/zuzu/earlybird/about.html`
- [x] **Step 5:** Update navigation links in `index.html`, `registration/html/team.html`, and add entry in `sitemap.xml`
- [x] **Step 6:** Write comprehensive Vitest + jsdom tests in `/Users/sd/zuzu/earlybird/about.test.js`
- [x] **Step 7:** Run `npm test`, verify all tests pass, and mark all checklist items complete

## Expected Test Strategy (Vitest + jsdom)
1. Load `about.html` into `jsdom` via `fs.readFileSync` and verify semantic structure (`<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`), title, and external CSS/JS links.
2. Verify navigation links (Home, About active state, Portfolios, Team, Register) and mobile hamburger menu toggle behavior (`#hamburger-btn` click updates `#mobile-menu` state and `aria-expanded`).
3. Verify interactive Four Pillars / Timeline tabs switch active panels and classes properly when clicked.
4. Verify interactive FAQ accordion buttons toggle `aria-expanded`, `.is-open` class, and answer visibility (`hidden` / `max-height`) on click.
5. Verify registration status element (`[data-reg-element]` and `#about-cta-section`) exists and responds cleanly to registration-closed state.
6. Verify `index.html` navigation points to `about.html`.
