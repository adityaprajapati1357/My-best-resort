# Architecture notes

## Single frontend application, separate modules

The public site and Admin preview are deliberately kept in one Vite app for now. They are separate routes and separate feature folders, but share the same catalogue state. That is what makes a resort created in Admin appear in the public listing in the current browser.

Do not split them into two separate React projects yet: without a shared backend API, two projects would not share data. At production scale, they can be deployed independently (e.g. public site and admin subdomain) while using the same secured API and database.

## Responsibilities

- `pages/public`: customer-facing screens.
- `pages/admin`: admin shell and listing editor.
- `components/admin`: dashboard, catalogue table, homepage-card editor and pricing manager are separate modules.
- `features/catalog`: catalog state, sample data, local persistence and price calculations.
- `components/layout`: site-wide navigation and footer.
- `config/siteDetails.js`: non-secret business display data.
- `styles`: shared base styling and public/admin-specific stylesheet modules.

## Why not create a giant `App.jsx`?

`App.jsx` now owns only route composition. Each feature is easier to inspect and change independently, and shared state/price helpers have a single source of truth.


## Resort details and booking preview

- `pages/admin/ItemEditor.jsx` owns the long-form resort information, photo URL gallery editor and per-guest booking defaults.
- `pages/admin/AdminPanel.jsx` saves those fields into the shared catalogue state.
- `pages/public/DetailPage.jsx` reads the catalogue fields, renders the gallery and calculates a client-side booking preview from `ratesForDate`.
- `features/catalog/CatalogContext.jsx` normalizes new fields when loading older browser-saved catalogue data.
- `styles/admin.css` styles the editor sections; `styles/public.css` styles the gallery, booking card and responsive layout.

These new booking controls are intentionally preview-only. Server-side reservation creation, availability locking, guest-data storage and payment processing still require a backend.
