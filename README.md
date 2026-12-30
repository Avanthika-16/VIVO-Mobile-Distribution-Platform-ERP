# Vivo Mobile Distribution ERP — Phase 2

A full-stack **Retail and Wholesale Mobile Phone Distribution ERP** managing one shared IMEI-tracked stock pool across branches, dealers, and warehouses.

## Technology Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router, Axios, Recharts, Lucide React
- **Backend:** Node.js, Express.js, TypeScript, Prisma ORM, Zod, JWT, bcrypt, PDFKit, Swagger/OpenAPI
- **Database:** PostgreSQL (all 21 core entities + supporting PO, approval, accessory stock, and idempotency models)
- **Containerization:** Docker & Docker Compose (PostgreSQL + Redis + Backend + Frontend)

## Project Structure

```
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma      # All 21+ ERP entities & integrity constraints
│   │   └── seed.ts            # Branches, users, SKUs, price tiers, suppliers, dealers & IMEI stock
│   ├── src/
│   │   ├── routes/            # Auth, Setup, Inventory, POS, Wholesale, Transfers/Returns, Invoices, Reports
│   │   ├── middleware/        # JWT auth, RBAC, branch isolation, centralized error handler
│   │   ├── utils/             # Audit logger, idempotency, document numbering
│   │   ├── swagger.ts         # OpenAPI 3.0 specification (/api/docs)
│   │   ├── app.ts
│   │   └── server.ts
│   ├── tests/
│   │   └── review-tests.ts    # Automated T01–T12 build review test suite
│   ├── Dockerfile
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── api/client.ts      # Centralized Axios client & download/INR helpers
│   │   ├── context/AuthContext.tsx
│   │   ├── components/Layout.tsx
│   │   └── pages/
│   │       ├── LoginPage.tsx
│   │       ├── ManagementDashboard.tsx
│   │       ├── RetailPOSPage.tsx
│   │       ├── WholesaleDeskPage.tsx
│   │       └── WarehousePage.tsx
│   └── Dockerfile
└── docker-compose.yml
```

## Quick Start (Docker Compose)

```bash
docker compose up --build
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000/api`
- Swagger Docs: `http://localhost:4000/api/docs`

## Local Development Setup (Without Docker)

### 1. Backend
```bash
cd backend
cp .env.example .env
# Update DATABASE_URL in .env to point to your PostgreSQL 16/18 instance
npm install
npx prisma generate
npx prisma db push
npx tsx prisma/seed.ts
npm run dev
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

## Demo Login Accounts

All seeded demo accounts use password: **`Password@123`**

| Role | Email | Assigned Branch |
|------|-------|-----------------|
| Management | `admin@vivoerp.local` | Central Distribution Warehouse (`WH-HQ`) |
| Retail Cashier | `cashier1@vivoerp.local` | Vivo Flagship Store – Indiranagar (`ST-BLR1`) |
| Retail Cashier | `cashier2@vivoerp.local` | Vivo Retail Outlet – Jayanagar (`ST-BLR2`) |
| Wholesale Desk | `wholesale@vivoerp.local` | Central Distribution Warehouse (`WH-HQ`) |
| Warehouse Staff | `warehouse@vivoerp.local` | Central Distribution Warehouse (`WH-HQ`) |

## Running Build Review Tests (T01–T12)

With the backend running against PostgreSQL:

```bash
cd backend
npm run test:e2e
```

### Backup Restoration Verification (T12)
```bash
# Backup
pg_dump -U postgres -d vivo_erp -F c -f vivo_erp_backup.dump

# Restore to an isolated test database
createdb -U postgres vivo_erp_restore_test
pg_restore -U postgres -d vivo_erp_restore_test vivo_erp_backup.dump

# Verify device state counts, invoice totals, and dealer balances match
psql -U postgres -d vivo_erp_restore_test -c "SELECT state, COUNT(*) FROM \"Device\" GROUP BY state;"
psql -U postgres -d vivo_erp_restore_test -c "SELECT status, COUNT(*), SUM(total) FROM \"Invoice\" GROUP BY status;"
```
