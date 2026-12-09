# Code Walkthrough — Grain Stock Manager

This document explains every file in plain language. Updated after each build stage.

---

## Local Implementation Walkthrough (Stages 2-8)

### Root Files

| File | What It Does |
|------|--------------|
| `index.html` | **App shell.** Contains the header, bottom navigation, and empty `<section>` containers for each of the 8 screens. Screen HTML is fetched dynamically from `screens/*.html`. Also has the loading overlay, toast container, and image modal. Loads Chart.js from CDN and `app.js` as the entry point. |
| `style.css` | **All styles.** Mobile-first with CSS custom properties for colors, spacing, touch targets. Supports light/dark mode automatically. Big buttons (48px min), readable text (16px base), numeric keypads on number inputs. Components: forms, cards, tables, badges, modals, nav bar, stats grid, charts, empty states, photo preview. |
| `app.js` | **Main router + global wiring.** Connects the Supabase client to `db.js`, starts auth-state listening, checks for an existing session, routes to Dashboard or Login, and registers the service worker on secure origins. `showScreen()` fetches screen markup, binds auth controls after the login form has been inserted, and updates navigation. |
| `supabase.js` | **Creates the Supabase client.** Imports `SUPABASE_URL` and `SUPABASE_ANON_KEY` from `config.js`. Creates one client instance with `persistSession: true` so login survives page reloads. Exports `supabase` for all other files to import. |
| `config.js` | **Runtime config.** Exports `SUPABASE_URL` and `SUPABASE_ANON_KEY` — both filled in with the project's values. No secrets here; the anon key is public by design. |
| `auth.js` | **Login/logout/session.** `initAuth()` listens for Supabase session changes. `bindAuthControls()` attaches the login form and logout button after their elements exist. `handleLogin()` calls `supabase.auth.signInWithPassword()` and shows distinct messages for an unconfirmed email and invalid credentials. |
| `db.js` | **Database CRUD layer.** Single module for all Supabase operations. Exports `setSupabase(client)` to receive the client from `app.js`. Exports objects: `crops`, `lots`, `sales`, `expenses`, `payments`, `helpers`. Each provides `create*`, `get*`, `update*`, `delete*` methods. `helpers` includes `remainingStock()` and `totalProfit()`. |
| `calculations.js` | **All business logic in one file.** Pure functions include `purchaseQuantity`, `purchaseCost`, `remainingStock`, `costPerQuintal`, `saleCalculation`, `lotCalculation`, `ledgerCalculations`, payment helpers, and display formatters. |
| `screens.js` | **Dynamic screen loader.** Fetches screen HTML from `screens/*.html` via `fetch()`, caches it in a `Map`, injects into the corresponding `<section>`. Maintains a `screenModules` map of init functions (registered by each screen module). Exports `loadScreen(name)`, `initScreen(name)`, `registerScreenModule(name, fn)`, `getScreenElement(name)`. |
| `screen-map.js` | Maps each screen name to its section ID. Both the router and screen loader use this shared map. |
| `manifest.json` | **PWA manifest.** Tells the browser the app name, 192px and 512px PNG icons, theme color, display mode (standalone), and start URL. |
| `pwa-sw.js` | **Service worker.** Caches the app shell and screen assets for offline loading; Supabase data requests remain online-only. Cache versions replace older cached assets after deployment. |
| `README.md` | **Project overview.** What the app does, tech stack, folder structure, setup checklist, formatting rules, security notes. |
| `docs/CODE-WALKTHROUGH.md` | **This file.** Per-file explanations. Extended after each stage. |

### Screens Folder

| File | What It Does |
|------|--------------|
| `screens/login.html` | Login form markup with email/password inputs. |
| `screens/dashboard.html` | Dashboard with summary cards, crop filters, monthly chart container, and per-crop breakdown. |
| `screens/dashboard.js` | Loads dashboard data, filters totals and chart by crop, and renders monthly purchase/sales/profit bars with loading errors and retry handling. |
| `screens/lots.html` | Lots list + add/edit purchase form (crop, date, seller, bags, kg/bag, rate, notes). |
| `screens/sales.html` | Sales list + record/edit sale form. |
| `screens/expenses.html` | Expenses list + add/edit expense form. |
| `screens/crops.html` | Crops list + add/edit crop form. |
| `screens/payments.html` | Money view with buyer/farmer balances, payment form, payment history, and expense overview. |
| `screens/history.html` | History list, empty state, and retry state for audit records. |
| `screens/lots.js` | **Lots screen module.** Handles purchase creation/editing, crop filtering, remaining-stock and lot result display, seller suggestions, and adding a crop from the purchase form. Uses the signed-in email for audit fields and leaves generated quantity/cost columns to the database. |
| `screens/sales.js` | **Sales screen module.** Handles sale listing, crop filtering, lot selection, stock validation, sale editing/deletion, receipt storage, and displays revenue, cost per quintal, and profit/loss/break-even after rent from the shared calculation module. |
| `screens/receipt-image.js` | Resizes selected JPEG receipts to a maximum 1920px edge and 5 MB before upload. |
| `screens/expenses.js` | **Expenses screen module.** Handles general and lot-linked expense create/edit/delete, lot selection, and crop filtering. |
| `screens/crops.js` | **Crops screen module.** Handles crop creation, renaming, and deletion when no lots reference the crop. |
| `screens/screen-utils.js` | Shared helpers for escaping user text in generated HTML and getting the signed-in email for audit fields. |
| `screens/more.js` | Loads the family account label and exports all six database tables to CSV in ordered pages. |
| `assets/grain-stock-192.png`, `assets/grain-stock-512.png` | PWA install and home-screen icons, also used by the browser tab and iOS home-screen link. |

### Supabase Folder

| File | What It Does |
|------|--------------|
| `supabase/setup.sql` | Six tables + RLS policies + history triggers + helper views + four authenticated policies for the private `receipts` bucket. Idempotent: uses `DROP POLICY IF EXISTS` before each `CREATE POLICY`. `qty_quintals` and `cost_total` are `GENERATED ALWAYS` columns (computed by DB). |

### GitHub Workflows

| File | What It Does |
|------|--------------|
| `.github/workflows/keep-alive.yml` | Scheduled job (every 3 days) that pings Supabase REST API to prevent project pause. Uses GitHub secrets `SUPABASE_URL` and `SUPABASE_ANON_KEY`. |

---

## How the App Starts Up

1. Browser loads `index.html`
2. `app.js` runs (type="module")
3. `initApp()` in `app.js`:
   - Calls `setSupabase(supabase)` to wire client into `db.js`
   - Calls `initAuth()` from `auth.js` to listen for login/logout state changes
   - Checks `supabase.auth.getSession()` and sets logout visibility from the result
   - If session exists → `showScreen("dashboard")`
   - If no session → `showScreen("login")`
   - Sets up bottom nav click handlers
4. `showScreen()` dynamically loads the screen HTML via `loadScreen()` from `screens.js`, injects it, binds auth controls if the login form was loaded, then calls `initScreen()` for any registered screen module.
5. User sees Login or Dashboard

---

## Screen Router (`showScreen` in `app.js`)

- All 8 screens are empty `<section>` elements in `index.html` with IDs like `login-screen`, `lots-screen`, etc.
- Only one screen is visible at a time (others have `.hidden` class)
- `showScreen("lots")`:
  1. Adds `.hidden` to all screen sections
  2. Calls `loadScreen("lots")` — fetches `screens/lots.html`, caches, injects into section
  3. Removes `.hidden` from `lots-screen`
  4. Updates bottom nav active button
  5. Calls `initScreen("lots")` — runs `initLotsScreen()` (registered by `screens/lots.js`)
  6. Fires `screen:show` event on the screen element

---

## Dynamic Screen Loading (`screens.js`)

- **Cache:** Screen HTML is cached in a `Map` after first fetch so subsequent navigations are instant.
- **Module registration:** Each screen module (e.g., `screens/lots.js`) calls `registerScreenModule("lots", initLotsScreen)` at the bottom. `screens.js` maintains a `screenModules` Map.
- **Init is idempotent:** `loadScreen()` checks `section.dataset.loaded` before fetching. `initScreen()` only runs if a module is registered.
- **Lazy module loading:** `initScreen()` imports the matching screen behavior module the first time a user opens a screen. Each module registers its initializer with `screens.js`.
- **Stages 5-8:** Shared calculations power purchase, sale, lot, and dashboard results. Stage 7 adds payment tracking and management, profit/loss result badges, and readable audit history. Stage 8 adds resized receipt uploads, six-table CSV export, and service-worker registration for the app shell and screens.
- **No build step:** Uses native `fetch()` and ES modules. Works on GitHub Pages.

---

## Database Layer (`db.js`)

- **Client injection:** `setSupabase(client)` is called once from `app.js`. All CRUD functions use this shared client.
- **Pattern:** Each table exports an object with `create*`, `get*`, `update*`, `delete*` methods.
- **Generated columns:** `lots.qty_quintals` and `lots.cost_total` are `GENERATED ALWAYS` in the DB. The app strips these fields before insert/update (see `screens/lots.js`).
- **Audit fields:** `created_by` and `updated_by` are set to the shared login email (`SHARED_USER_EMAIL`) in screen modules.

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

## Supabase Schema (`supabase/setup.sql`)

### Tables
| Table | Purpose |
|-------|---------|
| `crops` | Master list of crop types (name unique, case-insensitive) |
| `lots` | Purchase lots (crop, date, seller, bags, kg/bag, rate; qty & cost are generated) |
| `sales` | Sales against lots (buyer, date, qty, rate, godown rent, receipt path) |
| `expenses` | Transport, labour, bags, other costs (linked to lot or general) |
| `payments` | Money received from buyers or paid to farmers |
| `history` | Audit log (auto-populated by triggers; read-only for users) |

### RLS Policies
- All tables have RLS enabled.
- Authenticated users can SELECT/INSERT/UPDATE/DELETE (permissive for shared login).
- `history` has no INSERT/UPDATE/DELETE policies — only triggers can write.

### History Triggers
- Generic `log_history()` function attached to all 5 data tables.
- Captures `old_values` and `new_values` as JSONB.
- `changed_by` extracted from JWT email claim.

### Helper Views
- `v_lots`: lots joined with crop name
- `v_sales`: sales joined with lot + crop info
- `v_expenses`: expenses joined with crop name (via lot)
- `v_payments`: payments joined with linked record info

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
10. **Generated columns** — `qty_quintals` and `cost_total` are computed by the DB, not sent by the app

---

## File Dependency Graph (Simplified)

```
index.html
  └── app.js (entry point)
        ├── supabase.js
        │     └── config.js
        ├── auth.js
        │     └── supabase.js
        ├── db.js
        │     └── supabase.js (injected via setSupabase)
        ├── screen-map.js
        └── screens.js
              └── screen-map.js
        └── screens/*.js (screen modules)
              ├── registerScreenModule() from screens.js
              ├── db.js
              ├── calculations.js
              ├── supabase.js
              ├── app.js (showLoading, showToast, etc.)
              └── screens.js (screen element and registration helpers)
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
| Dynamic screen loading | Smaller initial page load; screens fetched on demand |
| Generated DB columns | DB computes qty/cost; app only sends raw inputs |

---

## Remaining Build Work

| PDF Stage | Work remaining | Current state |
|-----------|---------------|---------------|
| 3 | Login with the shared Supabase account | User confirmed login works |
| 4 | Crop, purchase, sale, and expense flows | User confirmed all four flows work |
| 5 | Stock, cost per quintal, and profit calculations | Implemented, unit-tested locally, and pushed |
| 6 | Dashboard totals, crop breakdown, filter, and chart | Implemented and pushed |
| 7 | Payments, result status, and history screen | Implemented locally; user walkthrough pending |
| 8 | Receipt resizing, CSV export, and service-worker registration | Implemented locally; user walkthrough pending |
| 9 | Verify keep-alive workflow and GitHub secrets | Workflow exists; Actions run not verified |

### Stage 5 Calculation Flow

- `purchaseQuantity()` calculates quintals from bags and kilograms per bag.
- `purchaseCost()` reads the database-generated purchase total, with a form-data fallback.
- `remainingStock()` subtracts all sales for a lot from its purchased quantity.
- `costPerQuintal()` includes that lot's direct expenses and excludes sale-specific godown rent.
- `saleCalculation()` returns sale revenue, cost per quintal, cost of goods, rent, and profit after rent.
- `lotCalculation()` and `ledgerCalculations()` provide per-lot, overall, and per-crop figures. General expenses stay separate and are not assigned arbitrarily to a crop.
- The purchase form, lot list, sale preview/list, and dashboard consume these shared calculations rather than reimplementing the formulas in screen code.

### Stage 7 Payment and History Flow

- `paymentProgress()` totals the linked sale or purchase amount and payments recorded against it. `pendingBuyer()` and `pendingFarmer()` use that shared result to show paid, part-paid, or pending status.
- `screens/payments.js` filters buyer/farmer records by crop, optionally hides settled balances, and renders each payment with its date, mode, and reference. Add/edit submissions validate a positive amount with two decimal places and reject amounts above the outstanding balance. Deletion requires confirmation.
- Payment writes use the existing `payments` CRUD methods in `db.js`. The audit triggers already defined in `supabase/setup.sql` capture payment inserts, edits, and deletes; no schema change is needed for these app changes.
- `screens/lots.js` and `screens/sales.js` show profit, loss, break-even, or not-sold status using shared calculations.
- `screens/history.js` reads the newest audit rows and shows changed fields with before/after values. If the read fails, it replaces stale content with a retry action.

### Stage 8 Receipt, Export, and PWA Flow

- `screens/receipt-image.js` decodes the selected JPEG in the browser, scales its longest edge to at most 1920 pixels, and compresses it until it fits the 5 MB app upload limit. The Sales screen uploads the resized JPEG to the private `receipts` bucket.
- When a sale's receipt is replaced or the sale is deleted, `screens/sales.js` removes the previous object. A failed cleanup is reported separately from the successful database change so the user knows a file may remain in Storage.
- The More screen's CSV export includes `crops`, `lots` (named purchases in the file), `sales`, `expenses`, `payments`, and `history`. It fetches ordered pages to avoid a single-response row cap, quotes cell values, and neutralizes spreadsheet formula prefixes. Receipt image paths are included in sales rows; image bytes are not.
- `registerServiceWorker()` in `app.js` registers `pwa-sw.js` on HTTPS and localhost. The versioned cache includes the root HTML, styles, app modules, and screen markup/modules. Supabase calls and the remotely loaded Chart.js library are not cached, so live data and charts require connectivity.

---

*Walkthrough reflects local Stage 5-8 work. Stages 7 and 8 have not yet been reviewed by the user; no tests were run for those stages.*
