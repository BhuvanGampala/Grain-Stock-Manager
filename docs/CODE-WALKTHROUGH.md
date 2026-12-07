# Code Walkthrough — Grain Stock Manager

This document explains every file in plain language. Updated after each build stage.

---

## Stage 1: Project Scaffold (Current)

### Root Files

| File | What It Does |
|------|--------------|
| `index.html` | **App shell.** Contains the header, bottom navigation, and one `<section>` for each of the 8 screens (Login, Dashboard, Lots, Sales, Expenses, Crops, Payments, History). Also has the loading overlay, toast container, and image modal. Loads Chart.js from CDN and `app.js` as the entry point. |
| `style.css` | **All styles.** Mobile-first with CSS custom properties for colors, spacing, touch targets. Supports light/dark mode automatically. Big buttons (48px min), readable text (16px base), numeric keypads on number inputs. Components: forms, cards, tables, badges, modals, nav bar, stats grid, charts, empty states, photo preview. |
| `app.js` | **Main router + global wiring.** Exports `showScreen(name)` to switch between screens by hiding/showing `<section>` elements. Sets up bottom nav click handlers. Checks Supabase session on load and routes to Dashboard (if logged in) or Login (if not). Exports `showLoading()`, `hideLoading()`, `showToast()` for global UI feedback. |
| `supabase.js` | **Creates the Supabase client.** Imports `SUPABASE_URL` and `SUPABASE_ANON_KEY` from `config.js`. Creates one client instance with `persistSession: true` so login survives page reloads. Exports `supabase` for all other files to import. |
| `config.js` | **Runtime config.** Exports `SUPABASE_URL` and `SUPABASE_ANON_KEY` as empty strings — **Bhuvan fills these in after creating the Supabase project**. No secrets here; the anon key is public by design. |
| `auth.js` | **Login/logout/session.** `initAuth()` wires up the login form and logout button. `handleLogin()` calls `supabase.auth.signInWithPassword()`. `handleLogout()` calls `supabase.auth.signOut()`. Listens for `onAuthStateChange` to auto-redirect on login/logout. Exports `getCurrentUserEmail()` and `isLoggedIn()` for other screens. |
| `manifest.json` | **PWA manifest.** Tells the browser the app name, icons, theme color, display mode (standalone), and start URL. Required for "Add to Home Screen". |
| `pwa-sw.js` | **Service worker.** Caches static assets so the app works offline after first visit. Updates cache on new deployments. |
| `README.md` | **Project overview.** What the app does, tech stack, folder structure, setup checklist (11 steps), formatting rules, security notes. |
| `docs/CODE-WALKTHROUGH.md` | **This file.** Per-file explanations. Extended after each stage. |

### Screens Folder (Empty placeholders for now)

| File | Will Contain |
|------|--------------|
| `screens/login.html` | Login form markup (moved from index.html later) |
| `screens/dashboard.html` | Dashboard markup |
| `screens/lots.html` | Lots list + add/edit purchase form |
| `screens/sales.html` | Sales list + record/edit sale form |
| `screens/expenses.html` | Expenses list + add/edit expense form |
| `screens/crops.html` | Crops list + add/edit crop form |
| `screens/payments.html` | Payments list + add/edit payment form |
| `screens/history.html` | History list |

### Supabase Folder

| File | Will Contain |
|------|--------------|
| `supabase/setup.sql` | Six tables + RLS policies + triggers for history log |

### GitHub Workflows

| File | Will Contain |
|------|--------------|
| `.github/workflows/keep-alive.yml` | Scheduled job (every 3 days) that pings Supabase to prevent project pause |

---

## How the App Starts Up

1. Browser loads `index.html`
2. `app.js` runs (type="module")
3. `initApp()` in `app.js`:
   - Calls `initAuth()` from `auth.js` — sets up login form + auth state listener
   - Checks `supabase.auth.getSession()`
   - If session exists → `showScreen("dashboard")`
   - If no session → `showScreen("login")`
   - Sets up bottom nav click handlers
4. User sees Login or Dashboard

---

## Screen Router (`showScreen` in `app.js`)

- All 8 screens are `<section>` elements in `index.html` with IDs like `screen-dashboard`, `screen-lots`, etc.
- Only one screen is visible at a time (others have `.hidden` class)
- `showScreen("dashboard")`:
  1. Adds `.hidden` to all screen sections
  2. Removes `.hidden` from `screen-dashboard`
  3. Updates bottom nav active button
  4. Fires `screen:show` event on the screen element (screens listen for this to refresh data)

---

## Supabase Client (`supabase.js`)

```javascript
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,        // remembers login in localStorage
    autoRefreshToken: true,      // refreshes JWT before expiry
    detectSessionInUrl: true     // handles OAuth redirects (not used here)
  }
});
```

- **ES module import from CDN** — no build step, works in browser directly
- **Anon key only** — public key, safe to expose. RLS policies protect data.
- **Single instance** — all files import this same `supabase` object

---

## Auth Flow (`auth.js`)

### Login
1. User submits email/password form
2. `handleLogin()` calls `supabase.auth.signInWithPassword({ email, password })`
3. On success: Supabase stores session in localStorage, fires `SIGNED_IN` event
4. `onAuthStateChange` listener calls `showScreen("dashboard")`

### Logout
1. User taps logout button in header
2. `handleLogout()` calls `supabase.auth.signOut()`
3. Supabase clears localStorage, fires `SIGNED_OUT` event
4. `onAuthStateChange` listener calls `showScreen("login")`

### Session Check (on app load)
- `supabase.auth.getSession()` returns current session if valid
- `app.js` uses this to decide initial screen

---

## Styling Approach (`style.css`)

### Design Tokens (CSS Custom Properties)
```css
:root {
  --color-bg: #f8f9fa;
  --color-surface: #ffffff;
  --color-text: #1a1a2e;
  --color-primary: #2563eb;
  --touch-target: 48px;       /* minimum tap size */
  --touch-target-lg: 56px;    /* comfortable tap size */
  --space-md: 16px;           /* base spacing unit */
  --text-base: 16px;          /* readable base font */
  --radius-md: 8px;           /* rounded corners */
}
```

### Mobile-First
- Base styles target phones (320px+)
- No media queries needed for mobile — it's the default
- Dark mode via `@media (prefers-color-scheme: dark)`

### Key Components
| Component | Class | Notes |
|-----------|-------|-------|
| Buttons | `.btn`, `.btn-primary`, `.btn-secondary`, `.btn-danger`, `.btn-ghost` | Min 48px height, touch feedback |
| Inputs | `.form-input`, `.form-select`, `.form-textarea` | 56px height, focus ring |
| Cards | `.card` | White surface, subtle shadow |
| Badges | `.badge`, `.badge-success`, `.badge-danger`, etc. | Rounded pills for status |
| Tables | `.table-container` + `table` | Horizontal scroll on mobile |
| Stats | `.stats-grid` + `.stat-card` | 2-column grid |
| Empty state | `.empty-state` | Icon + title + text |
| Toast | `#toast-container` + `.toast` | Slides up from bottom |
| Loading | `#loading-overlay` + `.loading-spinner` | Full-screen overlay |

---

## Next Stages (Planned)

| Stage | Files to Create | What They Add |
|-------|-----------------|---------------|
| 2 | `supabase/setup.sql` | Database schema: 6 tables + RLS + history triggers |
| 3 | `screens/login.html` (extracted), `db.js` | Login screen separated, database CRUD layer |
| 4 | `screens/crops.html`, `screens/lots.html`, `screens/sales.html`, `screens/expenses.html`, `db.js` (extended) | Crops, Lots, Sales, Expenses screens with forms + crop picker |
| 5 | `calculations.js` | **All business logic in one file** |
| 6 | `screens/dashboard.html`, chart code in app/dashboard module | Dashboard stats, per-crop breakdown, Chart.js chart |
| 7 | `payments.js`, `screens/payments.html`, `screens/history.html` | Payments pending logic, History screen |
| 8 | `upload.js`, `export.js`, `manifest.json`, `pwa-sw.js` | Photo upload, CSV export, PWA |
| 9 | `.github/workflows/keep-alive.yml` | Supabase keep-alive workflow |

---

## Conventions for Bhuvan (Non-Coder Reviewer)

1. **Every file has a header comment** explaining its purpose in plain language
2. **Every function has a JSDoc comment** with `@param` and `@returns`
3. **Calculation logic is ONLY in `calculations.js`** — search there for "how is profit calculated?"
4. **Database calls are ONLY in `db.js`** — search there for "how do we save a lot?"
5. **UI logic is in screen files / `app.js`** — no math, no DB calls directly
6. **No secrets in code** — only `config.js` with URL + anon key (public)
7. **Indian formatting** — `formatINR()` and `formatDate()` used everywhere for display
8. **Big touch targets** — all interactive elements ≥ 48px
9. **Accessible** — labels on inputs, ARIA on modals, semantic HTML

---

## File Dependency Graph (Simplified)

```
index.html
  └── app.js (entry point)
        ├── supabase.js
        │     └── config.js
        ├── auth.js
        │     └── supabase.js
        ├── style.css (loaded via <link>)
        ├── Chart.js (CDN)
        └── [screen modules loaded later]
              ├── calculations.js (pure functions)
              ├── db.js
              │     └── supabase.js
              ├── payments.js
              │     └── calculations.js, db.js
              ├── upload.js
              │     └── supabase.js
              └── export.js
                    └── db.js
```

---

## Key Design Decisions (From PDF)

| Decision | Rationale |
|----------|-----------|
| Vanilla JS, no framework | Static files → GitHub Pages, Bhuvan reads every file |
| One shared login | Family use case, no per-user isolation needed |
| RLS on all tables | Anon key is public; RLS is the only protection |
| All calculations in one file | Easy to verify, audit, change business rules |
| Indian rupee grouping (₹1,25,000) | Dad's expectation, standard in India |
| DD-MM-YYYY display | Familiar format; stored as YYYY-MM-DD for sorting |
| PWA with service worker | Installable on phone, works offline |
| Chart.js from CDN | Zero config, no build step |
| Photo resize in browser | Saves bandwidth, fits Supabase free tier |
| Keep-alive workflow | Free Supabase pauses after ~1 week of inactivity |

---

*End of Stage 1 walkthrough. This file will grow with each stage.*