# TASK PLAN: Dedicated About Page & Asset Restructuring (NYDC 2026)

## Current Objective
Implement a standalone dedicated **About** page organized under `registration/html/about.html`, `registration/css/about.css`, and `registration/js/about.js`, matching the NYDC 2026 design system, with a root `about.html` redirect (matching `team.html`), updated site navigation, sitemap, and Vitest verification.

## Files Created / Modified
1. **`/Users/sd/zuzu/earlybird/registration/html/about.html`** — Standalone About page with updated relative paths (`../css/about.css`, `../js/about.js`, `../../NYDC-Final-main/...`)
2. **`/Users/sd/zuzu/earlybird/registration/css/about.css`** — Companion external stylesheet
3. **`/Users/sd/zuzu/earlybird/registration/js/about.js`** — Companion external JavaScript
4. **`/Users/sd/zuzu/earlybird/about.html`** — Root redirect to `registration/html/about.html` (matches `team.html`)
5. **`/Users/sd/zuzu/earlybird/index.html`** — Desktop & mobile nav updated to `registration/html/about.html`
6. **`/Users/sd/zuzu/earlybird/registration/html/team.html`** — Desktop & mobile nav updated to `about.html`
7. **`/Users/sd/zuzu/earlybird/sitemap.xml`** — Updated URL to `https://nydc.co.in/registration/html/about.html`
8. **`/Users/sd/zuzu/earlybird/about.test.js`** — Vitest + jsdom test suite

## Checklist
- [x] **Step 1:** Draft and save `TASK_PLAN.md`
- [x] **Step 2:** Create `about.css`, `about.js`, and `about.html`
- [x] **Step 3:** Move assets to `registration/css/about.css`, `registration/js/about.js`, and `registration/html/about.html`
- [x] **Step 4:** Update relative paths in `registration/html/about.html`
- [x] **Step 5:** Add root `about.html` redirect and update `index.html`, `registration/html/team.html`, and `sitemap.xml`
- [x] **Step 6:** Update `about.test.js` and verify `npm test` passes
