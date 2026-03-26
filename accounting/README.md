# ASWA Super App

Cloud URL: https://accounting.aswaadvisory.com
GCP Project: ASWA Super App (ID: aswa-super-app, Number: 54866087691)

## Structure
- `frontend/` — Next.js 16 frontend
- `backend/` — API, business logic, Prisma ORM
- `accounting/prisma/` — Database schema and migrations

## Setup
1. Configure environment variables in `.env.local` (see `.env.example` in each directory).
2. Install dependencies and run migrations as needed.
3. Deploy to GCP using Cloud Run, App Engine, or GKE.

## Best Practices
- Use HTTPS, secure secrets, and follow GCP IAM guidelines.
- Use Prisma for DB access and migrations.
- Monitor with GCP Cloud Logging and Error Reporting.

---
This project follows backend, frontend, and database best practices for cloud-native deployment.