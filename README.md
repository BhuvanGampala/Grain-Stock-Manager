# Grain Stock Manager

A mobile-first web app for tracking grain lots from purchase to sale with profit after expenses. Built for a family grain trading business — Dad, Bhuvan, and his brother share one login.

## What It Does

- **Lots (Purchases):** Record every grain purchase with crop, date, seller, bags, kg/bag, rate/quintal. Auto-calculates total quantity (quintals) and cost.
- **Sales:** Record sales against a lot. Auto-calculates profit = revenue − (qty sold × cost/quintal) − godown rent paid on that sale.
- **Expenses:** Track transport, labour, bags, and other costs. Can link to a specific lot or leave as general expense.
- **Crops:** Add any crop type (maize, paddy, jowar, etc.). Used in dropdowns everywhere.
- **Payments:** Record money received from buyers (against sales) and money paid to farmers (against lots). Shows pending status: Paid / Part paid / Pending.
- **Dashboard:** Stock on hand, money invested, profit so far, net profit (profit − general expenses), pending from buyers, owed to farmers. Chart of purchases/sales/profit over time. Per-crop breakdown table.
- **History:** Every edit and delete is logged with old values — nothing is ever lost.
- **CSV Export:** Download all six tables (crops, lots, sales, expenses, payments, history) with one click.
- **Receipt Photos:** Attach godown bill photos to sales. Resized to ~1600px, compressed to JPEG, stored in Supabase Storage.
- **PWA:** Installable on phone home screen. Works offline after first load.

## Tech Stack

| Layer | Choice | Why |
|-------|--------|-----|
| Frontend | Vanilla HTML/CSS/JS (ES modules) | Pure static files → GitHub Pages, no build step |
| Backend | Supabase (Postgres + Auth + Storage) | Free tier, Row Level Security, email/password login |
| Hosting | GitHub Pages | Free, auto-deploy on push to `main` |
| Charts | Chart.js (CDN) | Zero config, works in static files |
| PWA | manifest.json + service worker | Installable, offline-capable |

## Project Structure

```
Grain Stock Manager/
├── index.html              # App shell: header, main, nav, all 8 screen sections
├── style.css               # All CSS — mobile-first, big touch targets
├── app.js                  # Screen router + global wiring
├── supabase.js             # Supabase client (URL + anon key from config)
├── config.js               # Runtime config: SUPABASE_URL, SUPABASE_ANON_KEY
├── calculations.js         # ALL calculation logic in ONE file
├── db.js                   # All Supabase CRUD (single access point)
├── auth.js                 # Login/session handling
├── payments.js             # Payment pending-state logic
├── export.js               # CSV export
├── upload.js               # Photo resize + compress + Supabase Storage upload
├── pwa-sw.js               # Service worker (PWA)
├── manifest.json           # PWA manifest
├── screens/
│   ├── login.html          # Login screen markup
│   ├── dashboard.html      # Dashboard markup
│   ├── lots.html           # Lots list + add-purchase form
│   ├── sales.html          # Sales list + record-sale form
│   ├── expenses.html       # Expenses list + add-expense form
│   ├── crops.html          # Crops list + add/rename crop
│   ├── payments.html       # Payments list + add-payment form
│   └── history.html        # History list newest first
├── supabase/
│   └── setup.sql           # Six tables + RLS + triggers for history
├── docs/
│   └── CODE-WALKTHROUGH.md # Per-file walkthrough (extended each stage)
├── .github/
│   └── workflows/
│       └── keep-alive.yml  # Scheduled read every 3 days (prevents Supabase pause)
└── README.md               # This file
```

## Data Flow

```
User fills form
    ↓
Screen JS validates
    ↓
db.js function called (e.g., createLot, createSale)
    ↓
Supabase REST API (with anon key + user's JWT)
    ↓
Postgres (RLS checks user is logged in)
    ↓
Success → screen refreshes → calculations.js computes display values
```

All calculation logic lives in `calculations.js`. Screens never do math themselves.

## Setup Checklist (Do These in Order)

> **For Bhuvan:** Follow this numbered list exactly. Each step depends on the previous one.

### 1. Create GitHub Repository
1. Go to https://github.com/new
2. Repository name: `Grain-Stock-Manager`
3. **Public** (required for free GitHub Pages)
4. Uncheck "Add a README file" (we have our own)
5. Click **Create repository**

### 2. Push This Project to GitHub
```bash
cd Grain-Stock-Manager
git init
git add .
git commit -m "Initial commit: Grain Stock Manager scaffold"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/Grain-Stock-Manager.git
git push -u origin main
```
*(Replace `YOUR_USERNAME` with your GitHub username)*

### 3. Enable GitHub Pages
1. In your repo, go to **Settings** → **Pages** (left sidebar)
2. Source: **Deploy from a branch**
3. Branch: **main** / **/(root)**
4. Click **Save**
5. Wait ~1 minute. Your site will be at: `https://YOUR_USERNAME.github.io/Grain-Stock-Manager/`

### 4. Create Supabase Project
1. Go to https://supabase.com/dashboard
2. Click **New Project**
3. Organization: your account
4. Name: `grain-stock-manager`
5. Database password: (save this somewhere safe)
6. Region: closest to you (e.g., Singapore for India)
7. Click **Create new project** — wait ~2 minutes

### 5. Get Supabase Credentials
1. In Supabase dashboard, go to **Settings** → **API**
2. Copy **Project URL** → paste into `config.js` as `SUPABASE_URL`
3. Copy **anon public** key → paste into `config.js` as `SUPABASE_ANON_KEY`

### 6. Run Database Setup
1. In Supabase dashboard, go to **SQL Editor**
2. Click **New query**
3. Copy **entire contents** of `supabase/setup.sql`
4. Paste and click **Run** (or press Ctrl+Enter)
5. All 6 tables + RLS + triggers created

### 7. Create Storage Bucket for Receipts
1. In Supabase dashboard, go to **Storage**
2. Click **New bucket**
3. Name: `receipts`
4. **Public: OFF** (private — only logged-in users can see photos via signed URLs)
5. Click **Create bucket**

### 8. Create Shared Login Account
1. In Supabase dashboard, go to **Authentication** → **Users**
2. Click **Add user** → **Create new user**
3. Email: your family email (e.g., `family-grain@example.com`)
4. Password: a strong password you'll share with Dad and brother
5. **Auto Confirm User: ON** (no email verification needed)
6. Click **Create user**

### 9. Add GitHub Secrets for Keep-Alive
1. In your GitHub repo, go to **Settings** → **Secrets and variables** → **Actions**
2. Click **New repository secret** (do this twice):
   - Name: `SUPABASE_URL` → Value: your Supabase Project URL
   - Name: `SUPABASE_ANON_KEY` → Value: your anon public key
3. These are used by the scheduled workflow to ping Supabase every 3 days.

### 10. Test the App
1. Open `https://YOUR_USERNAME.github.io/Grain-Stock-Manager/`
2. Log in with the email/password from step 8
3. You should see the Dashboard
4. Add a crop (Crops screen), then a lot (Lots screen), then a sale (Sales screen)
5. Check Dashboard — stats and chart should update

### 11. Install as PWA (on Phone)
1. Open the site in Chrome (Android) or Safari (iOS)
2. Android: Menu → **Install app** / **Add to Home screen**
3. iOS: Share button → **Add to Home Screen**
4. Opens full-screen like a native app

## Running Locally

Because the app uses ES modules and Supabase, you need a local server (browsers block ES modules from `file://`):

```bash
# Option 1: Python (if installed)
python -m http.server 8000

# Option 2: Node.js (if installed)
npx serve

# Option 3: VS Code Live Server extension
# Right-click index.html → "Open with Live Server"
```

Then open `http://localhost:8000` in your browser.

## Key Files to Understand

| File | Purpose |
|------|---------|
| `calculations.js` | **All business rules** — remaining stock, cost/quintal, profit, pending amounts, status labels |
| `db.js` | **All database calls** — one place for every SELECT/INSERT/UPDATE/DELETE |
| `supabase/setup.sql` | Schema + RLS policies + history triggers |
| `app.js` | Screen router (show/hide sections) + global wiring |
| `auth.js` | Login, logout, session check |
| `upload.js` | Photo resize → compress → Supabase Storage |
| `payments.js` | Pending payment logic (reused by Payments screen) |
| `export.js` | CSV generation + browser download |

## Formatting Rules (Indian Context)

| Type | Format | Example |
|------|--------|---------|
| Money | Indian grouping | ₹1,25,000 (1 lakh 25 thousand) |
| Date display | DD-MM-YYYY | 07-12-2026 |
| Date storage | YYYY-MM-DD | 2026-12-07 (ISO, for sorting) |
| Quantity | Quintals (100 kg) | 50.25 qtl |

## Security Notes

- **Only** `SUPABASE_URL` and `SUPABASE_ANON_KEY` are in the code (`config.js`). These are **public** by design.
- **Never** put the `service_role` key or database password in front-end code.
- Row Level Security (RLS) on **every table** ensures only logged-in users can read/write.
- The shared login is the only auth — no per-user data isolation needed.

## Contributing / Changes

Bhuvan reviews every file. To change something:
1. Edit the file(s)
2. Test locally
3. Commit and push to `main`
4. GitHub Pages auto-deploys (~1 minute)
5. The keep-alive workflow runs every 3 days automatically

## License

Family use only. Not for redistribution.