# MyBestResort — Setup Guide (Hinglish)

## Ye structure kyun banaya hai?

Ab `App.jsx` mein saara website code nahi hai. Har screen aur admin feature ki apni file hai, taaki ek jagah change karne se baaki code ko unnecessarily touch na karna pade.

## Important files

- `src/App.jsx` — app start karta hai aur shared providers lagata hai.
- `src/app/AppRoutes.jsx` — URL routes define karta hai.
- `src/pages/public/HomePage.jsx` — public homepage.
- `src/pages/public/AboutUsPage.jsx` — About Us page.
- `src/pages/public/ContactPage.jsx` — Contact page.
- `src/pages/public/ListingPage.jsx` — resort/activity listing page.
- `src/pages/public/DetailPage.jsx` — individual resort/activity detail page. Resort aur activity details par clickable photo gallery, additional information aur booking-price preview hai.
- `src/pages/admin/AdminPanel.jsx` — admin layout aur navigation.
- `src/components/admin/AdminDashboard.jsx` — admin overview.
- `src/components/admin/ListingManagement.jsx` — resort/activity add, edit, hide, delete table.
- `src/components/admin/HomepageCategoryManager.jsx` — homepage ke Resorts/Activities cards edit karne ke liye.
- `src/components/admin/PricingManager.jsx` — Monday–Sunday prices aur specific date overrides.
- `src/pages/admin/ItemEditor.jsx` — resort/activity create/edit modal. Resort aur activity forms mein full additional information, multiple gallery image URLs, advance amount aur per-listing Pickup & Drop ON/OFF + price settings hain.
- `src/features/catalog/CatalogContext.jsx` — shared catalogue state, changes public aur admin pages ko deta hai.
- `src/features/catalog/catalogData.js` — placeholder/sample resort, activity aur homepage-card data.
- `src/features/catalog/catalogUtils.js` — price, date aur slug helper functions.
- `src/config/siteDetails.js` — editable phone, Gmail, address aur social URLs.
- `src/styles/global.css` — shared styles/tokens.
- `src/styles/public.css` — public website styles.
- `src/styles/admin.css` — admin-only styles.
- `src/index.css` — teen stylesheets ko load karta hai.

## Existing Windows project mein install karna

Tumhara current project: `D:\Resort\MyBestResort\frontend`

1. VS Code mein Vite terminal par `Ctrl + C` dabakar server band karo.
2. Windows File Explorer se current `frontend\src` folder ka backup bana lo, ya uska naam `src-backup` kar do.
3. ZIP extract karo.
4. ZIP ke `MyBestResort-structured-v1.4-pickup-drop-control\frontend\src` folder ko copy karke `D:\Resort\MyBestResort\frontend\src` par rakho.
5. Check karo ki tumhare existing `frontend\package.json` mein `react`, `react-dom`, `react-router-dom`, `lucide-react`, `tailwindcss`, `@tailwindcss/vite`, `vite`, aur `@vitejs/plugin-react` dependencies hain. Agar hain, us file ko replace karne ki zaroorat nahi hai.
6. Dependencies ek step mein install karne ke liye project root ka `install-dependencies.bat` double-click kar sakte ho. Ya VS Code terminal mein:

```bash
cd /d D:\Resort\MyBestResort\frontend
npm install
npm run dev
```

7. Public website: `http://localhost:5173/`
8. Admin preview: `http://localhost:5173/admin`

## Zaroori limitation

Public website aur admin ab separate code modules hain, lekin ek hi React/Vite app mein run karte hain aur localStorage ke through same browser ka catalogue share karte hain. Isse current prototype mein admin ke changes public UI par dikhte hain. Ye abhi database-backed production system nahi hai. Multiple computers/customers ke liye shared data chahiye toh later Express API + MySQL + server-side admin authentication add karni hogi. Booking button abhi sirf amount ka preview dikhata hai; koi real reservation/payment nahi hota.

Updated ZIP ke JS/JSX files transpile checks pass hue aur relative imports verify hue. Is environment mein `npm install` timeout hua, isliye Vite production build execute nahi ho saka. Apne Windows machine par `npm install` aur `npm run build` chala kar final build verify karna.


## `requirements.txt` ke baare mein

Ye React + Vite Node.js project hai. Python projects ki tarah `pip install -r requirements.txt` use nahi hota. Dependencies `frontend/package.json` mein defined hain. Windows ke liye included `install-dependencies.bat` ek hi run mein `npm install` execute karta hai.


## Pickup & Drop setting

Admin panel mein Resorts ya Activities ke Add/Edit form ke Booking options section se har listing ka Pickup & Drop ON/OFF kar sakte hain. ON karne par admin per-guest charge set karega aur public booking page par option dikhega. OFF karne par customer ko yeh option nahi dikhega aur total mein iska charge include nahi hoga. Nayi listings default OFF hoti hain.
