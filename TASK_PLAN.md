# TASK PLAN: NYDC 2.0 Social Media Portal & Content Calendar

## 1. Current Objective
Build a credential-gated Social Media department portal (`registration/html/social-media.html`) featuring the interactive NYDC 2.0 Content Calendar based on the reference calendar (`NYDC 2.0 content calendar.html`). Only authorized Social Media department credentials can access it, and only the **Social Media Department Head** and **Founder** (plus site admin) can edit the calendar, change key dates, add/remove posts, and assign work to the team.

## 2. Files Read / Referenced
- `c:\Users\Deepa Tiwari\Downloads\NYDC 2.0 content calendar.html` (reference calendar layout, schedule rules, holidays, interactions)
- `registration/js/firebase.js` (shared Firebase Auth & Firestore config)
- `registration/html/hr.html`, `registration/css/hr.css` (internal portal visual & auth conventions)
- `registration/html/admin.html`, `registration/js/admin.js` (admin cross-navigation & `settings/admins` pattern)
- `registration/html/food.html`, `registration/js/food.js` (multi-role portal auth pattern)
- `registration/html/team.html` (Founder, Social Media Dept. Head, and SM team names)
- `registration/css/registration.css` (shared dark crimson design tokens and shell classes)
- `robots.txt` (disallow internal pages from search indexing)
- `about.test.js`, `index.test.js`, `package.json` (Vitest + jsdom test conventions)

## 3. Files to Create / Modify
- **Create** `registration/js/social-calendar-data.js`: Pure calendar schedule generator, 2027 holidays, date utilities, CSV serializer, and role/permission helpers (zero CDN dependencies).
- **Create** `registration/js/social-media-ui.js`: Interactive calendar UI controller (login/loading/dashboard views, key dates, filters, month grid, item edit/assign modal, member read-only/status-update mode, team access modal, CSV export).
- **Create** `registration/js/social-media.js`: Firebase Auth + Firestore adapter (`settings/social_media`, `settings/admins`, `content_calendar_config/dates`, `content_calendar_items`).
- **Create** `registration/css/social-media.css`: Responsive dark crimson styling blending NYDC's internal portal aesthetic with the reference calendar's bold Reel/Post/Story grid.
- **Create** `registration/html/social-media.html`: Semantic portal markup with login gate, loading state, dashboard, item dialog, and team access dialog.
- **Modify** `registration/html/admin.html`: Add navigation link to `social-media.html` beside HR Panel and Food Portal.
- **Modify** `robots.txt`: Add `Disallow: /registration/html/social-media.html`.
- **Create** `social-media.test.js`: Vitest + jsdom test suite covering calendar generation, date validation, RBAC role resolution, UI flows for Founder/SM Head vs Team Member vs unauthorized user, filtering, and asset integrity.

## 4. Implementation Sequence
- [x] Step 1: Create `registration/js/social-calendar-data.js` with exact reference schedule logic, holidays, team roster defaults, and RBAC permission helpers.
- [x] Step 2: Create `registration/css/social-media.css` and `registration/html/social-media.html`.
- [x] Step 3: Create `registration/js/social-media-ui.js` and `registration/js/social-media.js` with live Firestore sync and role-based editing controls.
- [x] Step 4: Update `registration/html/admin.html` and `robots.txt`.
- [x] Step 5: Write `social-media.test.js` and run verification checks (all passed via Node + jsdom; `vitest` native binding in `node_modules` is non-Windows and needs `npm install` to run Vitest locally on Windows).

## 5. Vitest Test Strategy
- Load `registration/html/social-media.html` into `jsdom` via `fs.readFileSync`.
- Verify semantic structure, relative asset paths, and login gate default visibility.
- Test `social-calendar-data.js`: base item generation for Jan–Aug 2027, dynamic milestone shifts (reveal/reg/venue/event), holiday items, merge/override/delete behavior, date order validation, countdown math, CSV export, and RBAC permission matrix (`founder`, `sm_head`, `sm_member`, `admin`, unauthorized).
- Test `social-media-ui.js` with a mocked backend adapter:
  - Unauthorized login is denied and signed out.
  - Team member sees read-only key dates, no `+` add button, no delete button, and can only update status/notes on items assigned to them.
  - Social Media Head / Founder can edit key dates, add custom items, edit titles/types/dates, assign work to team members, update statuses, delete items, and manage team access emails.
  - Search, type, status, assignee, "My Tasks", and month switcher update the DOM grid correctly.
