# Wi-Fi Billing System

A web-based internet service billing and management system built to help Internet Service Providers (ISPs) manage customers, subscriptions, Wi-Fi vouchers and M-Pesa payments.

## About the Project

The Wi-Fi Billing System is designed to simplify the management of a Wi-Fi business by bringing customer management, internet packages, voucher generation and payment tracking into one platform.

The application is being developed for the Kenyan market, with prices displayed in Kenyan Shillings (KES) and M-Pesa integration planned through Safaricom Daraja API.

## Features

### Dashboard
- View total customers.
- Monitor active customers.
- View package information.
- Monitor payment activity.

### Customer Management
- Register new customers.
- Store customer names and phone numbers.
- Assign internet packages.
- Search customer records.
- Track customer subscription status.

### Package Management

The application currently includes three internet packages:

| Package | Duration | Price |
|---|---|---:|
| Daily | 24 Hours | KES 50 |
| Weekly | 7 Days | KES 250 |
| Monthly | 30 Days | KES 1,000 |

### Voucher Management
- Generate Wi-Fi voucher codes.
- Generate multiple vouchers at once.
- Track unused and redeemed vouchers.
- Export vouchers to CSV.

### M-Pesa Payment Integration
- Initiate M-Pesa STK Push requests.
- Receive payment callbacks.
- Store payment records.
- Track pending, successful and failed payments.
- Record M-Pesa transaction references.

**Note:** M-Pesa integration is under development and requires successful testing and payment verification before production use.

## Technology Stack

| Technology | Purpose |
|---|---|
| Next.js | Web application framework |
| React | User interface |
| TypeScript | Type-safe development |
| Tailwind CSS | Styling |
| Supabase | Database and backend services |
| Safaricom Daraja API | M-Pesa payment integration |
| Node.js | Development runtime |

## Project Structure

```text
wifi-billing/
│
├── app/
│   ├── api/
│   │   └── mpesa/
│   │       ├── stkpush/
│   │       │   └── route.ts
│   │       └── callback/
│   │           └── route.ts
│   │
│   ├── page.tsx
│   ├── layout.tsx
│   └── globals.css
│
├── lib/
│   └── supabase.ts
│
├── public/
│
├── .env.local
├── package.json
└── README.md
```

## Getting Started

### 1. Requirements

Install the following:

- Node.js
- npm
- Visual Studio Code
- A Supabase account
- A Safaricom Daraja developer account for M-Pesa testing

### 2. Install Dependencies

Open the project folder in your terminal and run:

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env.local` file in the project root.

Add the required Supabase and Daraja configuration variables using the names expected by your application.

**Important:** Never commit API secrets, M-Pesa passkeys, database service-role keys or other credentials to GitHub.

### 4. Start the Development Server

Run:

```bash
npm run dev
```

Open your browser and visit:

```text
http://localhost:3000
```

## Database

The application uses Supabase to store business information.

The planned/current database tables include:

- `customers` – customer information.
- `packages` – internet subscription packages.
- `vouchers` – generated voucher records.
- `payments` – payment transactions.

## Current Development Status

- [x] Dashboard interface
- [x] Customer management interface
- [x] Internet package management
- [x] Voucher generation and redemption
- [x] Payment history interface
- [x] Supabase integration
- [ ] Complete M-Pesa STK Push testing
- [ ] Secure payment callback verification
- [ ] Automatic customer activation after payment
- [ ] Wi-Fi router integration
- [ ] Automatic internet suspension after expiry
- [ ] Production deployment

## Future Improvements

- Automatic router account creation.
- Automatic customer activation after successful payment.
- Automatic subscription expiry.
- MikroTik or other supported router integration.
- Bandwidth management.
- Customer self-service portal.
- SMS payment notifications.
- Business analytics and reports.
- Production-ready security and backups.

## Security

Before deploying the system for real customers:

- Verify all M-Pesa callbacks securely.
- Protect customer information.
- Keep API credentials on the server.
- Configure database access policies.
- Prevent duplicate payment processing.
- Use HTTPS in production.

## Project Goal

The long-term goal is to build a reliable and automated Wi-Fi billing platform that enables Internet Service Providers to manage customers, collect payments and control internet access efficiently.

---

**Project:** Wi-Fi Billing System  
**Platform:** Web Application  
**Market:** Kenya  
**Currency:** KES  
**Payment Provider:** Safaricom M-Pesa  
**Status:** Under Development
