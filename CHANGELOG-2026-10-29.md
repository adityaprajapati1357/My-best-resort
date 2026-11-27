# MyBestResort updates — 29 October 2026 (v1.3)

## Shared resort and activity admin editor

- Added a full additional-information textarea for both resorts and activities, covering long descriptions, package/experience details, inclusions/exclusions, food or equipment details, timings, rules and other notes.
- Added multiple gallery-image URL rows with add/remove controls and previews for both resorts and activities. The existing cover image remains the first image in the public gallery.
- Added editable per-guest advance and pickup/drop defaults to each resort and activity.
- Preserved the existing weekday and date-specific pricing workflow under Admin → Destination prices.

## Public resort and activity detail pages

- Both resort and activity detail pages now have a clickable image gallery with thumbnails, next/previous controls and photo count.
- Added a detailed information section for both listing types that preserves entered line breaks.
- Added a booking form for visit/activity date, name, email, mobile, location, adult/child quantities and optional pickup/drop on both detail page types.
- Calculates ticket total, add-on total, advance and pending amounts using the selected date's existing prices for both resorts and activities.
- Added responsive styling for desktop, tablet and mobile layouts. Restyled the booking/advance CTA in premium forest-green and lime to match the brand palette rather than the old orange treatment.

## Data and safety boundaries

- New fields are saved in the same browser-local catalogue used by the existing prototype, so public and admin views remain synchronized in that browser.
- Existing stored catalogue entries are normalized so older entries without gallery or booking settings remain compatible.
- No backend, availability verification, booking persistence, authentication or real payment integration was added. The booking action only displays a preview; do not use it as a live booking/payment system.

## Validation

- TypeScript compiler transpile check passed for all JavaScript/JSX source files after v1.3 changes.
- All relative source imports were checked and resolved.
- CSS opening/closing brace counts are balanced.
- A Vite production build could not be executed in the packaging environment because dependency installation was unavailable/timed out. Run `npm install` and `npm run build` in the local `frontend` folder before deployment.
