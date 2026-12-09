# Scan2Dine — Smart Restaurant QR Ordering

A full-stack starter for table-specific QR ordering, distance checks, live kitchen orders and restaurant administration.

## Included
- Responsive React customer menu, search, categories, cart and checkout.
- Table QR verification using a server-signed HMAC token.
- Browser geolocation + server-side geofence distance check.
- Express API, Supabase/Postgres persistence, Socket.IO order updates.
- Admin dashboard: incoming orders, order status updates and per-table QR generation.
- Razorpay order-creation and signature-verification API endpoints (credentials required).
- SQL schema and demo menu seed.

## Requirements
- Node.js 20+
- Supabase project (optional for local in-memory demo)
- Razorpay account/API keys for real online payments

## Run locally


<div align="center">

# 🍽️ Scan2Dine
### Smart Restaurant QR Ordering System

## 📱 Scan to Explore Our Website

Scan this QR code using your mobile camera
to open the Scan2Dine website.

<a href="https://client-alpha-lake-73.vercel.app">
  <img src="scan2dine-website-qr.png"
       width="220"
       alt="Scan2Dine Website QR Code">
</a>

**[🌐 Visit Scan2Dine Website](https://client-alpha-lake-73.vercel.app)**

</div>


```bash
# from project root
npm install
cp server/.env.example server/.env
npm run dev
```

Open http://localhost:5173. API runs on http://localhost:4000.

For a local demo, leave Supabase variables blank. The menu and orders use in-memory demo data. The location check requires real restaurant coordinates in `server/.env`; set `RESTAURANT_LAT`, `RESTAURANT_LNG`, and `GEOFENCE_RADIUS_METERS`. The example coordinates point approximately to central Indore and are placeholders—replace them with the actual restaurant entrance/location.

## Connect Supabase
1. Create a Supabase project.
2. Open SQL Editor and run `supabase/schema.sql`.
3. Copy Project URL and **service_role** key into `server/.env`.
4. Keep the service-role key private. Never put it in `client/.env` or frontend code.
5. Ensure the table number in QR generation exists in `restaurant_tables`; QR generation upserts it.

## QR flow
Admin → Tables & QR → enter a table number → Generate QR → download and print. QR points to the client URL with `table` and a signed `token` query parameter. On scan, customer verifies the signed table token and then checks GPS distance.

For deployment, set `CLIENT_ORIGIN` to the deployed frontend URL and update the client `VITE_API_URL` and `VITE_SOCKET_URL` to the deployed API URL. Use HTTPS: browsers generally require a secure context for geolocation.

## Payments
The UI currently offers Pay at Counter and Online Payment selection. The backend includes Razorpay create-order and signature verification endpoints, but the starter checkout does **not** yet launch the Razorpay checkout modal or persist a completed payment against an order. Add keys only on the server, then implement the client payment handoff and webhook before accepting real payments. Do not mark an order paid based only on a client callback; verify signatures/webhooks server-side.

## Important production hardening
- Add admin authentication/authorization before exposing `/api/admin/*` routes.
- Add customer rate limits, request logging, input validation and abuse controls.
- Do not trust browser GPS as strong proof of physical presence; GPS can be spoofed and indoor accuracy varies. Combine it with signed per-table QR, short-lived session tokens and optionally venue Wi-Fi/BLE verification.
- Move demo orders to Supabase and configure database backups.
- Configure tax rules, menu prices, refund policy, privacy notice and payment webhook according to your business and local requirements.
- Add per-restaurant tenancy and roles before offering this as a SaaS product.

## Project structure
```
scan2dine/
  client/       React + Vite customer/admin interface
  server/       Express + Socket.IO + Supabase API
  supabase/     PostgreSQL schema and seed data
```
