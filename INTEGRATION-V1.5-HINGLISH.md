# MyBestResort v1.5 — React + PostgreSQL integration

This package connects the existing v1.4 React frontend to the tested Express/PostgreSQL API.

## What changed

- `/admin` now shows a real admin sign-in screen. It calls `POST /api/auth/login` and verifies the session with `GET /api/auth/me`.
- The JWT is held in `sessionStorage` for the current browser tab/session. It is never written to the catalogue or sent to a public endpoint.
- Public Resort and Activity pages fetch published records from `GET /api/listings`.
- Homepage cards fetch from a new public read-only endpoint `GET /api/homepage-cards`.
- Admin catalogue loads from protected `GET /api/admin/listings`.
- Add, edit, publish/hide and delete now call protected admin endpoints.
- Gallery URLs, additional information, advance amount, pickup/drop toggle and pickup/drop price are sent with each listing.
- Weekday prices have an explicit **Save weekly prices** button. This avoids sending a database request for every keypress.
- Special-date prices and homepage cards save through protected APIs.
- No frontend catalogue writes to localStorage remain.

## Safe integration into an existing v1.4 folder

1. Back up your current project folder first.
2. Extract this ZIP to a separate temporary folder.
3. Copy the extracted `frontend/src` folder over your existing `frontend/src` folder.
4. Copy the extracted `backend/src` folder over your existing `backend/src` folder.
5. Replace `backend/package.json` with the one in this package.
6. Do **not** delete or overwrite your existing `backend/.env` file. Do **not** copy any sample env file over it.
7. Keep your existing `backend/node_modules`; then run `npm install` inside `backend` so the lockfile matches the package.

The package intentionally contains no `.env`, no real database password and no JWT secret.

## Environment

`backend/.env` must contain your existing valid values:

```env
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
DATABASE_URL="YOUR_NEON_POOLER_CONNECTION_STRING"
JWT_SECRET="YOUR_RANDOM_SECRET_AT_LEAST_32_CHARACTERS"
JWT_EXPIRES_IN=8h
DB_POOL_MAX=5
```

Optional `frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

The frontend uses `http://localhost:5000/api` by default if this variable is omitted.

## Run locally

Terminal 1:

```bash
cd backend
npm install
npm run dev
```

Terminal 2:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173/`. Admin login is at `http://localhost:5173/admin`.

## First acceptance tests

1. Sign in at `/admin` using the Owner email/password created earlier.
2. Edit one demo resort's description and pickup/drop settings. Save.
3. Refresh the admin page; verify the edit remains.
4. Open the same public resort detail page; verify the updated description and pickup/drop visibility.
5. Add a test Activity with one cover image and one gallery URL. Verify it appears on `/activities` and its detail page.
6. Edit a weekday rate under Destination prices and press **Save weekly prices**. Refresh the public detail page and verify that date uses the updated rate.
7. Sign out, then try opening `/admin` again; the login screen should appear.

## Important limitations at this phase

- Customer booking is still a price/booking preview. The secure booking-create endpoint, availability/quantity limits, payment order creation and Razorpay webhook verification are not part of this integration.
- Photo management stores external image URLs. Direct image upload/storage is a later feature.
- The initial Neon SQL script seeded six demo listings. The new frontend reads the database, not the old localStorage preview. Previous browser-only localStorage edits are not automatically migrated; re-enter any real items through the admin after integration.
- The JWT is held in `sessionStorage` for this local development stage. For production, prefer an HttpOnly, Secure, SameSite cookie strategy and deploy behind HTTPS.
