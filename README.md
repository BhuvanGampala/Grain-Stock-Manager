# Grain Stock Manager

## Overview
A mobile-first web app for tracking grain purchases, sales, expenses, and profits. Built with vanilla JavaScript, Supabase backend, and GitHub Pages hosting.

## Features
- Supabase email/password login and persistent session handling
- Database schema with RLS policies and audit triggers
- Calculation helpers for stock, cost, profit, and pending payments
- Responsive dashboard with crop filters and a six-month trading chart
- Purchase, sale, expense, crop, and buyer/farmer payment workflows
- Change history, private receipt photo uploads, and CSV ledger export
- Installable app manifest; service worker registration is still pending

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
|   |-- dashboard.js
|   |-- lots.html
|   |-- lots.js
|   |-- sales.html
|   |-- sales.js
|   |-- expenses.html
|   |-- expenses.js
|   |-- crops.html
|   |-- crops.js
|   |-- payments.html
|   |-- payments.js
|   |-- history.html
|   |-- history.js
|   |-- more.html
|   |-- more.js
|   `-- screen-utils.js
|-- supabase/setup.sql
|-- docs/CODE-WALKTHROUGH.md
`-- .github/workflows/keep-alive.yml
```
## Current Status

The current local checkout contains work that has not been pushed to GitHub.
Screen layouts and interactions follow the linked Figma design. Authentication
and the database-backed flows have not been verified against the live Supabase
project in this pass. Service worker registration remains pending.

## Stage 2: Supabase Setup Checklist

1. In Supabase Storage, open the existing `receipts` bucket. Keep **Public bucket** off. You can set a 5 MB file limit and allow `image/jpeg` uploads.
2. Open **SQL Editor** and run the updated `supabase/setup.sql` from this repository. It adds four Storage object policies for authenticated reads, uploads, replacements, and deletes; it does not recreate the bucket.
3. Return to Storage and confirm the `receipts` bucket shows four policies.
4. In **Authentication > Users**, confirm the shared family account exists and its email is confirmed. Login testing can happen separately.

## Local Screen Work

Run a static server from this folder to preview the app. Changes remain local
until they are committed and pushed.

## Unit Tests

Run the calculation tests with Node.js:

```sh
node --test tests/calculations.test.mjs
```
