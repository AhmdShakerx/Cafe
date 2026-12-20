# Digital Café Loyalty & Interactive Menu — Full-Stack React Client

API-driven React 18 + Vite + React Router + Tailwind CSS + Framer Motion + Recharts frontend connected to a Laravel Sanctum REST API via `VITE_API_URL`.

## Environment Configuration

Copy `.env.example` to `.env`:

```env
VITE_API_URL=http://localhost:8000/api/v1
```

## Routes

- `/login` — Owner & Barista login (`POST /api/v1/auth/login`), stores Sanctum Bearer token in session storage and routes by role (`owner` → `/admin`, `barista` → `/barista`).
- `/admin` (`Protected: owner`) —
  - `/admin` — Overview KPIs & Recharts charts (`GET /api/v1/admin/dashboard`).
  - `/admin/customers` — Customers & QR Manager (`GET/POST /api/v1/admin/customers`, `PATCH /api/v1/admin/customers/:id`), `qrcode.react` modal encoding `${window.location.origin}/card/${cardCode}`, PNG download, WhatsApp share/copy, and direct link to `/card/:cardCode`.
  - `/admin/customers/inactive` — Win-Back tab (`GET /api/v1/admin/customers/inactive`, single `POST /api/v1/admin/customers/:id/winback`, bulk `POST /api/v1/admin/customers/inactive/winback`).
  - `/admin/menu` — Categories & Menu Items CRUD (`GET/POST/PUT/DELETE /api/v1/admin/categories`, `GET/POST/DELETE /api/v1/admin/menu-items`, multipart image upload, `PATCH /api/v1/admin/menu-items/:id/availability`).
  - `/admin/settings` — Promotional Offers CRUD (`/api/v1/admin/offers`) & Café Settings (`GET/PUT /api/v1/admin/settings`: 10+1 rule, inactivity threshold days, Google Wallet Issuer & Class IDs).
- `/barista` (`Protected: barista | owner`) —
  - Live camera QR scanner (`html5-qrcode`) + manual `card_code` lookup (`GET /api/v1/barista/cards/:cardCode`).
  - Displays customer profile, favorite drink, animated 10-stamp grid, and last 5 transactions.
  - `+1 Stamp` (`POST /api/v1/barista/cards/:cardCode/stamp`, disabled & alerted at `10/10`) and `Redeem 11th Free` (`POST /api/v1/barista/cards/:cardCode/redeem`, enabled only at `10/10`).
- `/card/:cardCode` (`Public standalone mobile-first RTL view`) —
  - 10-stamp + 11th-free loyalty card (`GET /api/v1/cards/:cardCode`), scannable QR modal, Google Wallet pass button, active offers, interactive menu with category filters & drink customization drawer, and persistent ❤️ Favorite toggle (`PATCH /api/v1/cards/:cardCode/favorite`).

## Commands

```bash
npm install
npm run dev
npm run build
```
