# Pavitra Pitara — Bhakti ka Sahi Saathi

Production-ready e-commerce web application for **Pavitra Pitara** (Indian puja samagri kits), built with **Node.js 22, Express, PostgreSQL**, and vanilla HTML/CSS/JS with zero front-end build step.

## Features
- **Launch Kits (MRP, INR):**
  - Daily Puja, 30 days (`PP-DAILY`) — ₹399
  - Shiv Puja (`PP-SHIV`) — ₹549
  - Satyanarayan Katha (`PP-SAT`) — ₹899
  - Navratri (`PP-NAV`) — ₹999
- **11 Coming Soon Kits** with bilingual (English + Hindi) item lists and a "Tell me when it is ready" enquiry form (`PP-GAN`, `PP-LAK`, `PP-DUR`, `PP-SUND`, `PP-DIW`, `PP-KAR`, `PP-HAV`, `PP-GRI`, `PP-VAS`, `PP-VIV`, `PP-HAMP`).
- **Delivery & Payment:** ₹60 delivery fee on orders under ₹699; free delivery on ₹699+. Prepaid only at launch (UPI instructions shown after confirmation).
- **Festival Cut-off Dates:** Displays upcoming festival with 8-day outstation and 2-day local order-by dates.
- **Order Tracking:** Lookup by order number + mobile number (`POST /api/track`).
- **Admin Console (`/admin.html`):** Secure bcrypt + PostgreSQL session login, order status & payment status updates, automatic stock restoration on cancellation, enquiry inbox, price/stock/visibility editor, and formula-injection-safe CSV export.

## Local Setup

1. **Install dependencies** (Node.js 22+):
   ```bash
   npm install
   ```

2. **Create `.env` from `.env.example`**:
   ```bash
   cp .env.example .env
   ```
   Generate a bcrypt hash for `ADMIN_PASSWORD_HASH`:
   ```bash
   node -e "console.log(require('bcrypt').hashSync('your-strong-password', 12))"
   ```

3. **Run PostgreSQL migrations and seed**:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
   `db:seed` uses `ON CONFLICT (sku) DO NOTHING`, so admin edits to price, stock, or visibility are never overwritten.

4. **Start the server**:
   ```bash
   npm start
   ```

5. **Run automated API tests**:
   ```bash
   npm test
   ```

## Environment Variables

| Variable | Description | Example |
|---|---|---|
| `PORT` | HTTP port | `3000` |
| `NODE_ENV` | `development` or `production` | `production` |
| `APP_ORIGIN` | Allowed origin(s) for CSRF/origin checks | `https://pavitrapitara.onrender.com` |
| `TRUST_PROXY` | Set to `1` behind Render's reverse proxy | `1` |
| `DATABASE_URL` | PostgreSQL connection string | `postgres://...` |
| `PGSSL` | Set to `true` for managed PostgreSQL | `true` |
| `ADMIN_USERNAME` | Admin login username | `admin` |
| `ADMIN_PASSWORD_HASH` | Bcrypt hash of admin password | `$2b$12$...` |
| `UPI_ID` | Merchant UPI ID shown after confirmation | `pavitrapitara@upi` |
| `UPI_PAYEE_NAME` | Payee name shown with UPI ID | `Pavitra Pitara` |

## Deploying to Render (Web Service + Managed PostgreSQL)

1. Push this `pavitra-pitara` directory to a GitHub/GitLab repository.
2. In Render, choose **New -> Blueprint** and select the repo (`render.yaml` is included).
3. Render provisions:
   - A **Web Service** (`pavitra-pitara`) running `npm ci` and `npm run db:migrate && npm run db:seed && npm start`.
   - A **Managed PostgreSQL** database (`pavitra-pitara-db`).
4. In the Render Web Service **Environment** tab, set:
   - `APP_ORIGIN` = your `https://<service>.onrender.com` (or custom domain)
   - `ADMIN_PASSWORD_HASH` = your bcrypt hash
   - `UPI_ID` = your verified business UPI ID
5. **Backups:** Enable automated daily PostgreSQL backups in the Render PostgreSQL dashboard, and regularly export orders via `/admin.html` -> **Export CSV**.
6. **Go-Live Checklist:**
   - Verify HTTPS is active and `NODE_ENV=production` (`Secure` cookies enabled).
   - Confirm `UPI_ID` with a ₹1 test transfer.
   - Place a test order, verify tracking, then cancel it in `/admin.html` to confirm stock returns.
   - Add Razorpay only after business KYC is approved, verifying payment signatures and webhooks on the server.
