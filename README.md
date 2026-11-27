# MyBestResort — Resort & Activities Booking Platform

MyBestResort is a full-stack resort and activities booking platform designed to help customers explore destinations, view packages, check pricing and make bookings through a simple web interface.

The platform includes an administration panel for managing resorts, activities, pricing and listing information, along with an AI-powered assistant that helps customers discover suitable options.

## Key Features

### Customer Website
- Browse available resorts and activities.
- View detailed package information, descriptions and photo galleries.
- Explore adult and child pricing.
- View date-specific pricing and booking details.
- Calculate booking amounts, including advance and pending payments.
- Select optional pickup and drop services where available.
- Access customer support through contact options.

### Admin Dashboard
- Manage resort and activity listings.
- Add, edit and remove listings.
- Update descriptions, package information and additional details.
- Manage cover images and multiple gallery images.
- Configure adult and child ticket prices.
- Manage date-specific pricing.
- Enable or disable pickup and drop services for individual listings.
- Configure advance payment amounts and listing-related charges.

### AI Booking Assistant
- AI-powered customer assistance for resort and activity discovery.
- Helps customers understand available options and package information.
- Uses Cloudflare Workers AI for AI responses.
- Limits anonymous sessions to five completed AI responses.
- Provides WhatsApp and phone contact options after the response limit is reached.

The assistant is designed to help with customer discovery and general queries. It should not be treated as confirmation of booking availability or payment.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, JavaScript |
| Styling | Tailwind CSS, CSS |
| Backend | Node.js, Express.js |
| Database | PostgreSQL (Neon) |
| Authentication | JWT |
| Image Management | Cloudinary |
| Payment Integration | Razorpay |
| AI Integration | Cloudflare Workers AI |
| Version Control | Git, GitHub |

## Project Structure

```text
MyBestResort/
│
├── backend/
│   ├── src/
│   ├── package.json
│   └── ...
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── ...
│
├── .gitignore
├── README.md
├── ARCHITECTURE.md
├── SETUP-HINGLISH.md
├── AI-ASSISTANT-SETUP-HINGLISH.md
└── ...
```

The backend and frontend are maintained as separate applications.

## Getting Started

### Prerequisites

Make sure the following are installed:

- Node.js
- npm
- Git
- A PostgreSQL database
- Required service accounts and credentials for the integrations used by the project

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/my-best-resort.git

cd my-best-resort
```

### 2. Setup Backend

```bash
cd backend

npm install
```

Configure the backend environment variables using the variable names expected by the application.

Start the backend using its development script:

```bash
npm run dev
```

### 3. Setup Frontend

Open another terminal:

```bash
cd frontend

npm install

npm run dev
```

Open the frontend in your browser:

```text
http://localhost:5173
```

The backend development server uses port 5000 in the local development configuration.

For detailed setup instructions, refer to:

- `SETUP-HINGLISH.md`
- `AI-ASSISTANT-SETUP-HINGLISH.md`

## Environment Variables and Security

This project integrates with external services that require secret credentials.

Never commit actual credentials or environment files to GitHub.

Keep the following confidential:

- Database connection strings and passwords.
- JWT secrets.
- Razorpay secret keys.
- Cloudinary API secrets.
- Cloudflare API credentials.

Use environment variables and server-side configuration for sensitive information.

An `.env.example` file can be provided with placeholder values to document the required configuration.

## Architecture

The application follows a separate frontend and backend architecture.

- The frontend handles the customer-facing website and administration interface.
- The backend provides API endpoints, authentication and application logic.
- PostgreSQL stores application data.
- Cloudinary handles image-related integration.
- Razorpay handles payment integration.
- Cloudflare Workers AI powers the customer-facing AI assistant.

For more details, see `ARCHITECTURE.md`.

## Development Notes

- Keep frontend and backend responsibilities separate.
- Validate important business operations on the server.
- Do