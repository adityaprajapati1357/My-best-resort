# MyBestResort v1.5 — 2026-10-30

- Connected React public catalog pages to PostgreSQL-backed public GET APIs.
- Added public read-only homepage category endpoint.
- Added admin login gate and session verification.
- Connected admin listing create/update/delete/visibility actions to protected APIs.
- Connected homepage card and pricing editors to protected APIs.
- Added explicit weekly price save to prevent API writes on every keystroke.
- Removed frontend localStorage catalogue persistence.
- Added database-backed admin status and sign-out control.
- Booking submit is still a preview; booking/payment APIs remain a later phase.
