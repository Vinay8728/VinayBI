---
title: "How to Build a Low-Budget ERP in Google Sheets (Step by Step)"
description: A practical guide to running inventory, orders, purchases and approvals in Google Sheets with HTML forms and Apps Script, before investing in full ERP software.
date: 2026-12-18
category: Google Sheets
tags: [Google Sheets ERP, Apps Script, inventory management, small business automation]
cover: /images/blog/google-sheets-erp-small-business.png
cover_alt: Google Sheets ERP with forms and dashboard
---
Full ERP software is not always the right first step. For many small and medium businesses, a well-designed **Google Sheets ERP** gives 80% of the benefit at a fraction of the cost. Here is how such a system is put together.

## 1. Start with masters

Every ERP is built on clean master data. Create one sheet for each:

- **Items**: item code, name, unit, category, reorder level.
- **Customers** and **Vendors**: code, name, GST number, contact, city.
- **Users**: name, role, email.

Rule: every other sheet refers to these codes, never to free text. This single rule prevents most reporting errors.

## 2. Use forms, not raw sheets

Letting the team type into the raw sheet is how data gets broken. Instead, build **HTML forms with Google Apps Script**:

- Dropdowns that read from the masters.
- Required fields and number checks.
- Automatic date, user and serial number.

Your team sees a clean screen on phone or laptop; the sheet stays clean behind it.

## 3. Transactions in their own sheets

Keep one sheet per transaction type: **Purchase**, **Stock In**, **Stock Out**, **Sales Orders**, **Dispatch**. Each row is one event. Never overwrite history; add new rows.

## 4. Approvals with Apps Script

Purchases above a limit, discounts or expenses can go through an approval step:

1. The form saves the request with status "Pending".
2. Apps Script emails the approver with Approve / Reject links.
3. The status updates automatically and the requester is notified.

## 5. Live stock and reports

With formulas like `SUMIFS` and `QUERY`, build a **Stock Summary** sheet: opening + in − out = closing, with reorder alerts. Add sales by customer, purchases by vendor and pending orders.

## 6. A dashboard for the owner

Connect the sheets to **Looker Studio** or build a dashboard tab with charts. Show only what decisions need: today's sales, pending orders, low stock, collections due.

## 7. Protect and back up

- Protect formula columns and master sheets.
- Share with each user only what they need.
- Schedule a daily copy with Apps Script as a backup.

## When to move to full ERP

Move on when you have many users entering data at the same time, very large data, or complex costing. Because your masters and transactions are already structured, moving to a [custom ERP](/services/custom-erp-development/) is straightforward.

**Want a Google Sheets ERP built for your business? [Contact me anytime](/#contact)** or see my [Sheets automation service](/services/google-sheets-automation/).
