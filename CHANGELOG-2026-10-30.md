# MyBestResort updates — 30 October 2026 (v1.4)

## Per-listing pickup & drop availability

- Added an independent Pickup & Drop ON/OFF control to every Resort and Activity Add/Edit form in Admin.
- When enabled, the admin can set the Pickup & Drop charge per guest. The fee is displayed on the public booking page and included in the total only when a customer opts in.
- When disabled, the entire Pickup & Drop section is hidden on that listing’s public booking page, and the fee is excluded from the booking total.
- New listings default to Pickup & Drop OFF. Older saved listings without this field are normalized to ON to preserve the existing v1.3 behaviour; the admin can switch each one OFF.
- The flag is saved with the listing in the same browser-local catalogue and can later become a database boolean column during the PostgreSQL migration.

## Validation

- Checked all 22 JavaScript/JSX source files with the TypeScript JSX transpiler; no syntax errors were reported.
- Verified all relative JavaScript/JSX imports resolve.
- Checked CSS brace balance for the admin and public stylesheets.
- A full Vite production build was not run in this environment because frontend dependencies are not installed. Run `npm install` and `npm run build` in the local `frontend/` directory.
