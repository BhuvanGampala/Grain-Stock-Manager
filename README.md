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
- Browser-resized receipt photos and an installable app manifest with a service worker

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
|-- assets/
|   |-- grain-stock-192.png
|   `-- grain-stock-512.png
|-- screens/
|   |-- login.html
|   |-- dashboard.html
|   |-- dashboard.js
|   |-- lots.html
|   |-- lots.js
|   |-- sales.html
|   |-- sales.js
|   |-- receipt-image.js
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

The current local checkout contains the Figma-based screens and Stages 5-8.
You confirmed login and the Stage 4 crop, purchase, sale, and expense flows
work. The Stage 5 calculation suite passed 9 local unit tests before Stage 7
work began. Stages 7 and 8 are implemented locally and ready for walkthrough;
they have not been tested or pushed. Stage 8 adds in-browser receipt resizing,
full six-table CSV export, and service-worker registration. Current local
changes are not pushed until committed and published.

### Stage 5: Calculation Walkthrough

The app calculates purchase quantity, remaining stock, cost per quintal
(purchase cost plus expenses linked to that lot), and profit on each sale after
the godown rent for that shipment. The same shared calculations feed overall
and per-crop figures. General expenses stay separate and are not assigned to a
crop.

To check the calculation flow in the app, use an example purchase of 200 bags
at 50 kg each and a purchase rate of ₹2,000 per quintal. That is 100 quintals
and ₹2,00,000 purchase cost. Add ₹5,000 of expenses linked to that lot: its
cost becomes ₹2,050 per quintal. Sell 10 quintals at ₹2,300 per quintal with
₹1,000 godown rent: the sale should show ₹23,000 revenue, ₹20,500 cost of
goods, and ₹1,500 profit after rent, with 90 quintals remaining. The dashboard
and crop breakdown should reflect the same stock, cost, and profit figures.

### Stage 6: Dashboard

The dashboard summarizes available stock, total invested, weighted average
cost per quintal, sale profit, general expenses, net profit, and pending buyer
and farmer balances. The crop chips filter the summary, crop breakdown, and
six-month purchase/sales/profit chart. The crop breakdown reports remaining
stock, invested amount, average cost, quantity sold, and profit for each crop.
The chart marks monthly losses in red and includes the year in month labels.
If dashboard data cannot load, the summary is hidden and a retry action is
shown rather than leaving stale totals on screen.

### Stage 7: Payments, Results, and History

The Money screen shows buyer balances from sales and farmer balances from
purchases. Users can record partial payments, see dated payment entries, and
edit or delete an entry. The app validates payment amounts against the current
remaining balance. Crop and pending-only filters help find balances; the
Expenses view provides a filtered overview and a shortcut to add an expense.
Purchase and sale cards show whether the result is a profit, loss, break-even,
or not sold yet. History lists database-audited inserts, updates, and deletes,
including the changed values, and offers a retry state if it cannot load.

### Stage 8: Receipts, CSV Export, and PWA

Receipt photos are resized in the browser before upload to the private
Supabase `receipts` bucket. The More screen exports crops, purchases, sales,
expenses, payments, and history to a CSV file. Sales rows include receipt
paths, but the photo files are not part of the export. The service worker
caches the app shell and screens for offline loading; live data and Supabase
actions still need a connection.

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
