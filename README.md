# KILO. — Electronics Store with AI Shopping Assistant

A full-stack portfolio e-commerce application for electronics, featuring a spec-first catalog, live spec-difference compare tray, JWT authentication, persistent per-user cart, Razorpay test-mode checkout with server-side HMAC verification, a catalog-grounded shopping assistant (LangChain + Gemini + Qdrant Cloud), an admin dashboard, reviews, and wishlist.

## Live Demo

- **Frontend (Vercel):** https://ecommerce-store-gamma-snowy.vercel.app
- **Backend API health check (Render):** https://kilo-store-api.onrender.com/api/health

> Note: The backend runs on Render's free tier, so the first request after idle time may take ~30–50 seconds to wake up. Razorpay checkout requires test-mode keys to be configured before processing test payments.

## Features

- **Catalog & Search**: 24 seeded electronics products across 5 categories (`Laptops`, `Audio`, `Monitors`, `Peripherals`, `Power`) with pagination, category counts, price filters, sorting, and natural-language budget detection (e.g. `lightweight laptop for coding under 70000`).
- **Compare Tray**: Select 2–4 products to line up specs fetched from `GET /api/products/:id`. Rows that differ are highlighted in signal yellow (`#FFC400`).
- **Accounts & Cart**: Registration/login with `bcryptjs` hashed passwords and JWTs. Per-user cart persists in MongoDB across logout/login. All prices and totals are calculated on the server.
- **Checkout & Orders (Test Mode)**: Delivery address validation, `pending` order creation via `POST /api/orders`, Razorpay test checkout modal, and `POST /api/orders/verify` constant-time HMAC-SHA256 verification before marking an order `paid`, decrementing stock, and clearing the cart.
- **AI Shopping Assistant**: Uses LangChain + Google Gemini + Qdrant Cloud (`npm run ingest:qdrant`) to recommend real products strictly from the catalog within the user's stated budget, filtering out any IDs not present in MongoDB. Before RAG keys are added, transparently runs a direct MongoDB catalog-filter fallback.
- **Admin Dashboard**: Role-checked (`/admin`) product CRUD and order status management (`GET`/`PATCH /api/admin/orders`).
- **Reviews & Wishlist**: Authenticated ratings/reviews (seeded reviews clearly tagged `Sample data`) and per-user saved wishlist.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, Vite, React Router 6 |
| Backend | Node.js, Express 4, Helmet, CORS |
| Database | MongoDB with Mongoose |
| Auth | JWT (`jsonwebtoken`) + `bcryptjs` |
| Payments | Razorpay (test mode only) |
| AI / Vector Search | LangChain (`@langchain/core`, `@langchain/google-genai`), Qdrant Cloud (`@qdrant/js-client-rest`) |
| Hosting | Vercel (frontend), Render (backend) |

## Project Structure

```text
ecommerce-store/
├── client/              # React + Vite frontend (Vercel root directory)
│   ├── public/images/   # Local studio product renders (see PHOTO_SOURCES.md)
│   ├── src/
│   ├── .env.example
│   └── vercel.json      # SPA fallback rewrites
├── server/              # Express + MongoDB backend (Render root directory)
│   ├── src/
│   │   ├── assistant/   # Qdrant ingest script + grounded RAG pipeline
│   │   ├── config/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── seed/        # Product/review seed + admin promote script
│   │   └── utils/
│   ├── tests/           # 32 automated node:test API tests
│   └── .env.example
├── PHOTO_SOURCES.md
├── render.yaml
└── specs.md
```

## API Endpoints

| Method & Path | Access | Purpose |
| --- | --- | --- |
| `GET /api/health` | Public | Health check |
| `POST /api/auth/register`, `POST /api/auth/login` | Public | Create account / sign in |
| `GET /api/auth/me`, `POST /api/auth/logout` | Auth | Restore / end session |
| `GET /api/products`, `GET /api/products/:id` | Public | Search, filter, paginate, detail |
| `POST /api/products`, `PUT /api/products/:id`, `DELETE /api/products/:id` | Admin | Manage products |
| `GET /api/products/:id/reviews` | Public | List reviews & average rating |
| `POST /api/products/:id/reviews` | Auth | Post a rating (1–5) & comment |
| `GET /api/cart`, `PUT /api/cart` | Auth | Read / replace saved cart |
| `GET /api/orders/config` | Public | Check if Razorpay test mode is configured |
| `POST /api/orders` | Auth | Create pending order + Razorpay order |
| `POST /api/orders/verify` | Auth | Verify HMAC-SHA256 signature & mark paid |
| `GET /api/orders`, `GET /api/orders/:id` | Auth | Customer order history |
| `GET /api/admin/orders`, `PATCH /api/admin/orders/:id` | Admin | View all orders & update status |
| `GET /api/wishlist`, `PUT /api/wishlist` | Auth | Read / replace saved wishlist |
| `GET /api/assistant/config`, `POST /api/assistant` | Public | Shopping assistant config & query |

## Local Setup (Windows PowerShell)

### 1. Copy environment templates
Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env`. Never commit `.env` files (already listed in `.gitignore`).

### 2. Install dependencies

**Terminal 1 (PowerShell) — Folder:** `ecommerce-store\server`
```powershell
npm install
```

**Terminal 2 (PowerShell) — Folder:** `ecommerce-store\client`
```powershell
npm install
```

### 3. Seed MongoDB and create an admin account

**Terminal 1 (PowerShell) — Folder:** `ecommerce-store\server`
```powershell
npm run seed
```

Register your user account in the app first (via `/register`), then promote it to admin:
```powershell
npm run seed:admin -- --email your-email@example.com
```

### 4. Start both servers

**Terminal 1 (PowerShell) — Folder:** `ecommerce-store\server`
```powershell
npm run dev
```

**Terminal 2 (PowerShell) — Folder:** `ecommerce-store\client`
```powershell
npm run dev
```

Open `http://localhost:5173`.

### 5. Run automated tests and build

**Terminal 1 (PowerShell) — Folder:** `ecommerce-store\server`
```powershell
npm test
```

**Terminal 2 (PowerShell) — Folder:** `ecommerce-store\client`
```powershell
npm run build
```

## Connecting External Services (MongoDB Atlas, Razorpay, Gemini, Qdrant)

1. **MongoDB Atlas (Free Tier)**
   - Create an M0 cluster, add a database user, and allow network access (`0.0.0.0/0` for Render deployment).
   - Set `MONGODB_URI` in `server/.env` (and Render environment variables) to your `mongodb+srv://...` connection string.
   - Re-run `npm run seed` from **Folder:** `ecommerce-store\server`.
   - Re-promote your admin account with `npm run seed:admin -- --email your-email@example.com` after registering on the Atlas-backed site.

2. **Razorpay Test Mode**
   - In the Razorpay Dashboard, toggle **Test Mode**, then generate **Key ID** (`rzp_test_...`) and **Key Secret**.
   - Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `server/.env` (and Render). Never put the secret key in `client/.env` or Vercel.

3. **Google Gemini + Qdrant Cloud (AI Assistant)**
   - Create a free Gemini API key in Google AI Studio and set `GEMINI_API_KEY` in `server/.env`.
   - Create a free Qdrant Cloud cluster, copy the cluster URL and API key into `QDRANT_URL` and `QDRANT_API_KEY` in `server/.env`.
   - Index your MongoDB products into Qdrant from **Terminal 1 (PowerShell), Folder:** `ecommerce-store\server`:
     ```powershell
     npm run ingest:qdrant
     ```

## Deployment (Render + Vercel)

### Backend on Render
1. Push this repository to GitHub (confirm `git status` shows **no** `.env` files).
2. On Render, create a new **Web Service** from the repo (or use `render.yaml`).
   - Root Directory: `server`
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Health Check Path: `/api/health`
3. Add environment variables in Render dashboard:
   - `NODE_ENV=production`
   - `CLIENT_URL=https://your-vercel-app.vercel.app` (no trailing slash; comma-separate if multiple domains)
   - `MONGODB_URI` (Atlas URI)
   - `JWT_SECRET` (long random 32+ char string)
   - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`
   - `GEMINI_API_KEY`, `QDRANT_URL`, `QDRANT_API_KEY`, `QDRANT_COLLECTION=kilo_products`

### Frontend on Vercel
1. On Vercel, import the same GitHub repo.
   - Root Directory: `client`
   - Framework Preset: `Vite`
   - Build Command: `npm run build`
   - Output Directory: `dist`
2. Add environment variable in Vercel:
   - `VITE_API_BASE_URL=https://your-render-service.onrender.com/api`
3. Deploy. (`client/vercel.json` handles SPA routing refreshes automatically.)

## Screenshots

Add screenshots of the deployed app here before sharing your portfolio repo:
- Home & spec-first search + Compare Tray (`docs/screenshots/home.png`)
- Product detail & reviews (`docs/screenshots/product.png`)
- Checkout & order history (`docs/screenshots/checkout.png`)
- AI shopping assistant (`docs/screenshots/assistant.png`)
- Admin dashboard (`docs/screenshots/admin.png`)

## Image Credits

See [PHOTO_SOURCES.md](./PHOTO_SOURCES.md).
