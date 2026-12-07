# Grain Stock Manager

## Overview
A mobile-first web app for tracking grain purchases, sales, expenses, and profits. Built with vanilla JavaScript, Supabase backend, and GitHub Pages hosting.

## Features
- Supabase email/password login and session handling (local changes; not yet deployed)
- Database schema with RLS policies and audit triggers
- Calculation helpers for stock, cost, profit, and pending payments
- Markup for dashboard, lots, sales, expenses, crops, payments, and history

Screen workflows, the dashboard chart, CSV export, receipt uploads, and service
worker registration are still in progress. The manifest and service-worker file
exist, but the app does not register the service worker yet.

## Folder Structure
```
Grain Stock Manager/
|-- index.html
|-- style.css
|-- app.js
|-- screen-map.js
|-- screens.js
|-- supabase.js
|-- config.js
|-- calculations.js
|-- db.js
|-- auth.js
|-- manifest.json
|-- pwa-sw.js
|-- screens/
|   |-- login.html
|   |-- dashboard.html
|   |-- lots.html
|   |-- lots.js
|   |-- sales.html
|   |-- sales.js
|   |-- expenses.html
|   |-- expenses.js
|   |-- crops.html
|   |-- crops.js
|   |-- payments.html
|   |-- history.html
|   `-- screen-utils.js
|-- supabase/setup.sql
|-- docs/CODE-WALKTHROUGH.md
`-- .github/workflows/keep-alive.yml
```
## Current Status

The current local checkout contains work that has not been pushed to GitHub. The
login form is bound after its screen markup loads, and authentication errors now
distinguish an unconfirmed email from invalid credentials. A real sign-in attempt
is still needed to verify the account itself. Local modules now cover crops,
lots, sales, and expenses. Dashboard, payments, history, receipt upload, CSV
export, and service-worker registration are still pending.

## Stage 2: Supabase Setup Checklist

1. In Supabase Storage, open the existing `receipts` bucket. Keep **Public bucket** off. You can set a 5 MB file limit and allow `image/jpeg` uploads.
2. Open **SQL Editor** and run the updated `supabase/setup.sql` from this repository. It adds four Storage object policies for authenticated reads, uploads, replacements, and deletes; it does not recreate the bucket.
3. Return to Storage and confirm the `receipts` bucket shows four policies.
4. In **Authentication > Users**, confirm the shared family account exists and its email is confirmed. Login testing can happen separately.

## Local Screen Work

The crop, purchase, sale, and expense modules are present in the local checkout.
They have not yet been verified in a browser against the live Supabase project.
Changes remain local until they are committed and pushed.
