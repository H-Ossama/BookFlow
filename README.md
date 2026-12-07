# BookFlow - Multi-Tenant SaaS Booking Platform

[![Build Status](https://img.shields.io/badge/build-passing-brightgreen.svg?style=flat-square)](#)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](https://opensource.org/licenses/MIT)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square)](#)
[![Node.js](https://img.shields.io/badge/Node.js-20+-green.svg?style=flat-square)](#)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15+-blue.svg?style=flat-square)](#)

> A modern, scalable, and professional multi-tenant SaaS booking platform designed for businesses of all sizes.

## 📖 Overview

BookFlow is a multi-tenant Software as a Service (SaaS) platform built to handle complex booking workflows. It enables businesses (tenants) to manage their services, employees, and appointments in isolation, while sharing the same underlying infrastructure. Designed with clean architecture principles, it features robust Role-Based Access Control (RBAC), real-time notifications, subscription management, and analytics.

## 🏗 Architecture

```mermaid
graph TD
    Client[Web/Mobile Client] -->|HTTPS| Nginx[Nginx Reverse Proxy]
    Nginx -->|Routing| Frontend[React Frontend Container]
    Nginx -->|API Requests| Backend[Node.js/Express API Container]
    
    Backend -->|Prisma ORM| DB[(PostgreSQL)]
    Backend -->|Caching & Queues| Cache[(Redis)]
    
    Backend -->|Payments| Stripe[Stripe API]
    Backend -->|Email| Mail[SMTP / Postmark]
```

## 💻 Tech Stack

| Domain | Technologies |
|--------|-------------|
| **Backend** | Node.js, Express, PostgreSQL, Prisma ORM, Redis, JWT, Passport OAuth, Nodemailer, Multer, Swagger |
| **Frontend** | React, TypeScript, Tailwind CSS v4, React Query, React Hook Form |
| **DevOps** | Docker, Docker Compose, GitHub Actions, Nginx |

## 👥 Roles & Permissions

BookFlow implements a granular Role-Based Access Control (RBAC) system:

- **Super Admin**: Manages the entire platform, tenants, subscription plans, and global analytics.
- **Company Admin**: Manages their specific business tenant, settings, employees, services, and views business-specific analytics.
- **Employee**: Manages their personal schedule, appointments, and client interactions within the company they are assigned to.
- **Customer**: Browses services, books appointments, manages their own profile and booking history.

## ✨ Features

- **Authentication**: JWT-based auth, Refresh Tokens, OAuth (Google/Facebook), Password Reset, Email Verification.
- **Booking Engine**: Conflict-free scheduling, timezone handling, recurring appointments.
- **Tenant Management**: Full data isolation per company, customizable business hours, locations.
- **Service & Employee Management**: Assign specific services to specific employees, variable durations, pricing.
- **Dashboard & Analytics**: Revenue tracking, appointment metrics, employee performance.
- **Notifications**: Email alerts, SMS integrations, in-app real-time notifications via WebSockets/Redis.
- **Subscription Plans**: Free, Basic, and Premium tiers using Stripe integration.
- **Marketing & Retention**: Reviews & Ratings, Coupons/Promo Codes.
- **Reporting**: Export data via CSV, Excel, or PDF.

## 🛣 API Endpoints

All endpoints are prefixed with `/api/v1`. **Auth** is one of: `Public`, `Authenticated` (any valid JWT), `Company Admin / Super Admin`, or `Super Admin`.

### Auth

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| POST | `/auth/register` | Public | Register a customer or company admin (and company) |
| POST | `/auth/login` | Public | Authenticate and return access/refresh tokens |
| POST | `/auth/refresh-token` | Public | Refresh an access token using a refresh token |
| POST | `/auth/logout` | Authenticated | Revoke the refresh token and log out |
| GET | `/auth/me` | Authenticated | Get the current user profile |
| PATCH | `/auth/me` | Authenticated | Update the current user profile |
| PATCH | `/auth/me/password` | Authenticated | Change the current user's password |
| GET | `/auth/google` | Public | Start the Google OAuth login flow |
| GET | `/auth/google/callback` | Public | Handle the Google OAuth callback |
| POST | `/auth/forgot-password` | Public | Request a password reset email |
| POST | `/auth/reset-password` | Public | Reset a password using a token |
| GET | `/auth/verify-email` | Public | Verify an email address using a token |

### Companies & Roles

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/company` | Public | List companies (public info) |
| GET | `/company/slug/:slug` | Public | Get a company by slug |
| GET | `/company/:id` | Public | Get a company by ID |
| PATCH | `/company/:id` | Authenticated | Update a company |
| DELETE | `/company/:id` | Super Admin | Delete a company |
| GET | `/company/roles` | Company Admin / Super Admin | List company roles |
| GET | `/company/roles/:id` | Company Admin / Super Admin | Get a company role |
| POST | `/company/roles` | Company Admin / Super Admin | Create a company role |
| PATCH | `/company/roles/:id` | Company Admin / Super Admin | Update a company role |
| DELETE | `/company/roles/:id` | Company Admin / Super Admin | Delete a company role |

### Services

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/service` | Public | List services |
| GET | `/service/:id` | Public | Get a service |
| POST | `/service` | Company Admin / Super Admin | Create a service |
| PATCH | `/service/:id` | Company Admin / Super Admin | Update a service |
| DELETE | `/service/:id` | Company Admin / Super Admin | Delete a service |

### Employees

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/employee` | Public | List employees |
| GET | `/employee/:id` | Public | Get an employee |
| POST | `/employee` | Company Admin / Super Admin | Create an employee |
| PATCH | `/employee/:id` | Company Admin / Super Admin | Update an employee |
| DELETE | `/employee/:id` | Company Admin / Super Admin | Delete an employee |
| GET | `/employee/:employeeId/working-hours` | Authenticated | Get an employee's working hours |
| PUT | `/employee/:employeeId/working-hours` | Company Admin / Super Admin | Set an employee's working hours |
| POST | `/employee/:employeeId/vacations` | Company Admin / Super Admin | Add a vacation day |
| DELETE | `/employee/:employeeId/vacations/:vacationId` | Company Admin / Super Admin | Remove a vacation day |

### Bookings & Availability

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/booking` | Authenticated | List bookings (tenant/customer scoped) |
| GET | `/booking/:id` | Authenticated | Get a booking by ID |
| POST | `/booking` | Authenticated | Create a booking (customers book as themselves) |
| PATCH | `/booking/:id/status` | Authenticated | Update a booking status |
| PATCH | `/booking/:id/reschedule` | Company Admin / Super Admin | Reschedule a booking |
| DELETE | `/booking/:id` | Company Admin / Super Admin | Delete a booking |
| GET | `/availability` | Public | Get available time slots for an employee |

### Customers & Reviews

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/customer` | Public | List customers |
| GET | `/review` | Public | List reviews |
| POST | `/review` | Authenticated | Create a review |

### Coupons

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/coupon` | Authenticated | List coupons |
| POST | `/coupon` | Company Admin / Super Admin | Create a coupon |
| PATCH | `/coupon/:id` | Company Admin / Super Admin | Update a coupon |

### Analytics, Notifications & Subscriptions

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/analytics/dashboard` | Authenticated | Get company dashboard analytics |
| GET | `/notification` | Authenticated | List notifications |
| GET | `/notification/unread-count` | Authenticated | Get the unread notification count |
| PATCH | `/notification/read-all` | Authenticated | Mark all notifications as read |
| PATCH | `/notification/:id/read` | Authenticated | Mark a notification as read |
| GET | `/subscription/plans` | Public | List subscription plans |
| GET | `/subscription/current` | Authenticated | Get the current company subscription |
| PATCH | `/subscription/change` | Authenticated | Change the subscription plan |

### Admin

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/admin/dashboard` | Super Admin | Get the platform dashboard |
| GET | `/admin/companies` | Super Admin | List all companies |
| GET | `/admin/platform-stats` | Super Admin | Get platform statistics |
| GET | `/admin/companies/:id` | Super Admin | Get company details |
| PATCH | `/admin/companies/:id` | Super Admin | Update a company |
| DELETE | `/admin/companies/:id` | Super Admin | Delete a company |
| GET | `/admin/companies/:id/revenue` | Super Admin | Get company revenue |
| GET | `/admin/plans` | Super Admin | List plans |
| POST | `/admin/plans` | Super Admin | Create a plan |
| PATCH | `/admin/plans/:id` | Super Admin | Update a plan |
| DELETE | `/admin/plans/:id` | Super Admin | Delete a plan |
| GET | `/admin/coupons` | Super Admin | List platform coupons |
| POST | `/admin/coupons` | Super Admin | Create a platform coupon |
| PATCH | `/admin/coupons/:id` | Super Admin | Update a platform coupon |
| DELETE | `/admin/coupons/:id` | Super Admin | Delete a platform coupon |
| GET | `/admin/features` | Super Admin | List platform features |
| POST | `/admin/features` | Super Admin | Create a platform feature |
| PATCH | `/admin/features/:id` | Super Admin | Update a platform feature |
| DELETE | `/admin/features/:id` | Super Admin | Delete a platform feature |

### Reports

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/report/bookings/csv` | Authenticated | Export bookings as CSV |
| GET | `/report/bookings/excel` | Authenticated | Export bookings as Excel |
| GET | `/report/bookings/pdf` | Authenticated | Export bookings as PDF |
| GET | `/report/revenue/csv` | Authenticated | Export revenue as CSV |
| GET | `/report/revenue/pdf` | Authenticated | Export revenue as PDF |
| GET | `/report/customers/csv` | Authenticated | Export customers as CSV |

### Website Builder

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/website/full/:companyId` | Public | Get the full website for a company |
| GET | `/website` | Authenticated | List website sections |
| GET | `/website/theme` | Authenticated | Get the website theme |
| GET | `/website/:id` | Authenticated | Get a website section |
| POST | `/website` | Authenticated | Create a website section |
| PATCH | `/website/reorder` | Authenticated | Reorder website sections |
| PATCH | `/website/theme` | Authenticated | Update the website theme |
| PATCH | `/website/:id` | Authenticated | Update a website section |
| DELETE | `/website/:id` | Authenticated | Delete a website section |

*(Comprehensive API documentation is available via Swagger at `/api-docs` when running locally)*

## 🚀 Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) (v20+)
- [Docker](https://www.docker.com/) & Docker Compose
- [PostgreSQL](https://www.postgresql.org/) (if running locally without Docker)
- [Redis](https://redis.io/)

### Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/bookflow.git
   cd bookflow
   ```

2. **Environment Variables**
   ```bash
   cp .env.example .env
   # Edit .env with your specific credentials
   ```

3. **Start the infrastructure via Docker**
   ```bash
   docker-compose up -d
   ```

4. **Run Database Migrations**
   ```bash
   cd backend
   npm install
   npx prisma migrate dev
   npm run seed
   ```

5. **Start Frontend**
   ```bash
   cd ../frontend
   npm install
   npm run dev
   ```

## ⚙️ Environment Variables

See `.env.example` for a complete list of required environment variables. Key variables include:
- `DATABASE_URL`: Connection string for PostgreSQL
- `REDIS_URL`: Connection string for Redis
- `JWT_SECRET`: Secret for signing access tokens
- `STRIPE_SECRET_KEY`: For processing payments and subscriptions

## 📂 Project Structure

```
bookflow/
├── backend/
│   ├── src/
│   │   ├── config/       # App configurations (DB, Redis, etc.)
│   │   ├── controllers/  # Request handlers
│   │   ├── middlewares/  # Custom Express middlewares
│   │   ├── models/       # Prisma schema & custom DB logic
│   │   ├── routes/       # API route definitions
│   │   ├── services/     # Business logic layer
│   │   └── utils/        # Helper functions
│   ├── prisma/           # Prisma ORM schemas and migrations
│   └── docker/           # Backend specific Dockerfiles
├── frontend/
│   ├── src/
│   │   ├── assets/       # Static files
│   │   ├── components/   # Reusable UI components
│   │   ├── hooks/        # Custom React hooks
│   │   ├── pages/        # Route components
│   │   ├── services/     # API client functions
│   │   └── utils/        # Helpers
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

## ☁️ Deployment

- **Frontend**: Recommended deployment on [Vercel](https://vercel.com/) for zero-config CI/CD.
- **Backend**: Containerized deployment on [Railway](https://railway.app/), [Render](https://render.com/), or DigitalOcean App Platform.
- **Database**: [Neon](https://neon.tech/) Serverless Postgres or managed RDS.

## 🤝 Contributing

We welcome contributions! Please read our [Contributing Guidelines](CONTRIBUTING.md) before submitting a Pull Request.
1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
