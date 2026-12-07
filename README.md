# Grain Stock Manager

## Overview
A mobile-first web app for tracking grain purchases, sales, expenses, and profits. Built with vanilla JavaScript, Supabase backend, and GitHub Pages hosting.

## Features
- Track grain lots from purchase to sale
- Calculate profit after expenses
- View dashboard with charts
- CSV export of all data
- PWA installable on mobile
- RLS-protected data with audit history

## Folder Structure
```
/Grain Stock Manager/
├── index.html                  # App shell
├── style.css                   # Mobile-first CSS
├── app.js                      # Screen router
├── supabase.js                 # Supabase client
├── config.js                   # Runtime config (URL + anon key)
├── calculations.js             # All business logic
├── db.js                       # CRUD operations
├── auth.js                     # Login/session
├── payments.js                 # Payment states
├── export.js                   # CSV export
├── upload.js                   # Photo upload/resize
├── pwa-sw.js                   # Service worker
├── manifest.json               # PWA manifest
├── screens/                    # Screen modules
│   ├── login.html              # Login screen
│   ├── dashboard.html          # Dashboard
│   ├── lots.html               # Lots list + add
│   ├── sales.html              # Sales list + record
│   ├── expenses.html           # Expenses list + add
│   ├── crops.html              # Crops list + manage
│   ├── payments.html           # Payments list
│   └── history.html            # History
├── supabase/                   # SQL schema
│   └── setup.sql
├── docs/
│   └── CODE-WALKTHROUGH.md
├── .github/
│   └── workflows/
│       └── keep-alive.yml
└── README.md