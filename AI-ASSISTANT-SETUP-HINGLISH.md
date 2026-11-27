# MyBestResort AI Assistant — Phase 2 + Customer Widget

This update adds an isolated read-only AI assistant to the existing React + Express application.

## What changed

### Backend
- Added a provider factory and Cloudflare Workers AI adapter. Provider-specific code is isolated behind one shared interface; `AI_PROVIDER=cloudflare` selects the initial adapter.
- Added a single read-only tool: `search_public_catalogue`.
- The catalogue tool reads only published listing fields and customer-facing weekday/date prices.
- The tool never selects commission, customer, payment, booking, manual-booking or authentication records.
- Added an Express endpoint at `POST /api/assistant/chat` and status endpoint at `GET /api/assistant/status`.
- Enforces a maximum of five successful AI replies using an HMAC-signed HttpOnly browser cookie.
- Chat content is not written to PostgreSQL or application logs.
- Redacts common email, mobile-number and booking-reference patterns before sending conversation text to the provider.
- Added a per-IP rate limiter as an additional abuse control.
- Removed adult/child commission fields from customer-facing public listing responses while preserving admin listing/pricing responses.

### Frontend
- Added a floating AI assistant on customer routes only; it is not rendered on admin routes.
- Supports free-form English, Hindi, Hinglish and Marathi prompts.
- Shows remaining replies and switches to WhatsApp/phone support after the fifth successful AI response.
- Contact links are disabled until real business contact numbers are configured.

## Environment setup

Do not replace your existing `backend/.env`. Add these new variables to it:

```env
AI_PROVIDER=cloudflare
CLOUDFLARE_ACCOUNT_ID=your_cloudflare_account_id
CLOUDFLARE_API_TOKEN=your_cloudflare_workers_ai_token
CLOUDFLARE_AI_MODEL=@cf/qwen/qwen3.8-27b
ASSISTANT_SESSION_SECRET=your_random_secret_at_least_32_characters
ASSISTANT_MAX_OUTPUT_TOKENS=350
```

Generate a session secret locally (this prints a new secret in your own terminal; do not send it to anyone):

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Add the printed value to `ASSISTANT_SESSION_SECRET` in `backend/.env`.

Create/update `frontend/.env` with the public API URL and actual business support numbers:

```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_SUPPORT_PHONE=91XXXXXXXXXX
VITE_SUPPORT_WHATSAPP=91XXXXXXXXXX
```

Use digits only, including country code. These contact numbers are public website information, not secrets. Do not use placeholder values in production.

## Cloudflare API token

Create a Cloudflare API token with the minimum required `Account > Workers AI > Read` permission for the account. Store its value only in `backend/.env` as `CLOUDFLARE_API_TOKEN`. Never add it to any `VITE_` variable or React source file. <https://developers.cloudflare.com/api/resources/ai/methods/run/>

## Install / run on Windows PowerShell

Open two terminals from the project root.

Backend:

```powershell
Push-Location .\backend
npm.cmd install
npm.cmd run dev
```

Frontend:

```powershell
Push-Location .\frontend
npm.cmd install
npm.cmd run dev
```

Use `npm.cmd` in Windows PowerShell if PowerShell blocks `npm.ps1` under the current execution policy. This avoids changing Windows execution-policy settings.

## API checks

The React widget calls:

- `GET http://localhost:5000/api/assistant/status`
- `POST http://localhost:5000/api/assistant/chat`

Example body for Postman (do not include customer PII):

```json
{
  "messages": [
    { "role": "user", "content": "Show me published resorts near Lonavala." }
  ]
}
```

The status endpoint returns `remainingReplies`, `usedReplies` and `limitReached`. The chat endpoint returns `reply` and the updated counts.

## Important behavior and limitations

- The five-reply limit is per signed anonymous browser cookie, not verified per human. The cookie expires after 24 hours. Clearing browser cookies or using another browser/device can create a new anonymous session.
- The counter is in a signed cookie, not a database table. It survives Express restarts but is not a cross-device identity system. A customer-side single-request UI prevents normal parallel submits; the IP limiter provides an additional layer. This is an MVP browser/session guard, not a verified one-person identity limit.
- The current booking system has no inventory/seat/room/slot capacity table. The assistant must not claim a date is available or unavailable.
- Date-specific pricing and guest totals are calculated by backend code from the same weekday/date override and pickup/drop configuration used by the booking flow. The AI only explains the result.
- The assistant does not create bookings, retrieve existing bookings, make payments or update records.
- Manual owner-only booking packages are not exposed to the AI catalogue tool.
- The widget will show support actions, but WhatsApp/Call links remain disabled until real numbers are configured.
- This update does not include live Cloudflare verification because account credentials are intentionally not included. After adding your own credentials, test with the checklist below.

## Test checklist

1. Run backend and frontend.
2. Open the customer home page; check that the floating `Ask AI` button appears.
3. Open `/admin`; check that the customer chatbot is absent.
4. Send a listing query and verify the model uses only published listings.
5. Ask a date-specific price question. Verify tool output includes `requestedDatePricing` and, if adult/child counts are provided, `priceCalculation`.
6. Ask for commission/margin. The assistant must not disclose it.
7. Ask whether a particular date has 4-5 seats available. The assistant must explain capacity is not tracked and must not claim availability.
8. Send five successful questions in the same browser. After the fifth answer, the input must disable and support actions appear.
9. Refresh the page. The same browser cookie must retain the exhausted limit.
10. Check `GET /api/listings?type=resort` and listing detail responses: no `adultCommission` or `kidCommission` fields should appear under weekday/date pricing.
11. Check admin listing/pricing APIs to ensure the admin commission fields still exist.
12. Temporarily use an invalid Cloudflare token in a local test environment. Provider failure must not consume a reply count.

## Files added

- `backend/src/ai/providerFactory.js`
- `backend/src/ai/providers/cloudflareProvider.js`
- `backend/src/controllers/assistantController.js`
- `backend/src/routes/assistantRoutes.js`
- `backend/src/services/assistantCatalogService.js`
- `backend/src/services/assistantService.js`
- `frontend/src/components/ai/AIChatWidget.jsx`
- `frontend/src/styles/ai-assistant.css`

## Existing files changed

- `backend/src/server.js`
- `backend/src/controllers/listingController.js`
- `frontend/src/app/AppRoutes.jsx`
- `frontend/src/config/siteDetails.js`
- `frontend/src/index.css`
