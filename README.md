# BURUMAL API — Backend MVP1

BURUMAL is a Burundi-focused multi-vendor e-commerce marketplace backend built with NestJS, TypeScript, PostgreSQL (Supabase), Prisma, and Redis (Upstash).

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Runtime | Node.js + TypeScript |
| Framework | NestJS |
| Database | PostgreSQL (Supabase) |
| ORM | Prisma 7 |
| Auth | JWT + Refresh Tokens |
| Cache/Queue | Redis (Upstash) + BullMQ |
| File Storage | ImageKit |
| API Docs | Swagger/OpenAPI |

---

## Project Structure

```
src/
├── config/           # Environment configs
├── common/           # Guards, decorators, filters, interceptors, DTOs
├── database/         # PrismaService
├── audit/            # AuditLog service (global)
├── storage/          # ImageKit service (global)
├── queue/            # BullMQ queue definitions
└── modules/
    ├── auth/         # Register, login, logout, OTP, refresh tokens
    ├── users/        # User profiles, RBAC
    ├── sellers/      # Seller registration, verification
    ├── categories/   # Hierarchical categories
    ├── products/     # Product CRUD, images, moderation
    ├── inventory/    # Stock management
    ├── addresses/    # Customer addresses
    ├── cart/         # Persistent cart, server-side totals
    ├── orders/       # Checkout, order lifecycle, state machine
    ├── payments/     # Payment abstraction, webhooks, refunds
    ├── delivery/     # Couriers, zones, tracking
    ├── reviews/      # Verified purchase reviews
    ├── notifications/# In-app + queue-based notifications
    └── admin/        # Dashboard, audit logs, reports
```

---

## Getting Started

### 1. Clone and install
```bash
git clone https://github.com/YOUR_USERNAME/burumal-api.git
cd burumal-api
npm install
```

### 2. Configure environment
```bash
cp .env.example .env
# Fill in your values in .env
```

### 3. Run database migration
```bash
npx prisma migrate dev
```

### 4. Start development server
```bash
npm run start:dev
```

### 5. API Documentation
Open `http://localhost:3000/docs`

---

## API Base URL

```
http://localhost:3000/api/v1
```

---

## User Roles

| Role | Description |
|------|-------------|
| CUSTOMER | Default role — can shop, order, review |
| SELLER | Verified seller — can list products, manage orders |
| COURIER | Delivery courier |
| ADMIN | Platform administrator |
| FINANCE_ADMIN | Manages payments and refunds |
| LOGISTICS_MANAGER | Manages couriers and deliveries |
| CONTENT_MODERATOR | Moderates products and reviews |
| MARKETING_MANAGER | Manages promotions |
| SUPPORT_AGENT | Customer support access |
| SUPER_ADMIN | Full access |

---

## Core Transaction Flow

```
SELLER creates product
    ↓
CUSTOMER adds to cart
    ↓
CUSTOMER checks out → Order created, inventory reserved
    ↓
CUSTOMER pays → Payment initiated
    ↓
Payment webhook confirms → Order marked PAID
    ↓
SELLER confirms → PROCESSING → READY_FOR_PICKUP
    ↓
COURIER assigned → PICKED_UP → IN_TRANSIT → OUT_FOR_DELIVERY
    ↓
CUSTOMER receives → DELIVERED → COMPLETED
    ↓
CUSTOMER reviews product and seller
```

---

## Payment Providers

| Provider | Status |
|----------|--------|
| MOCK | ✅ Working (dev/test) |
| Mobile Money | 🔲 Stub ready — awaiting API credentials |
| Bank Transfer | 🔲 Stub ready — awaiting API credentials |
| BurundiPay | 🔲 Stub ready — awaiting API credentials |

### Testing payments in development
1. Initiate payment with provider `MOCK`
2. Note the `transactionReference` in the response
3. Call `POST /api/v1/payments/mock/confirm/:reference`
4. Order will move to `PAID` status

---

## Environment Variables

See `.env.example` for all required variables.

---

## Git Branches

| Branch | Purpose |
|--------|---------|
| `main` | Production-ready code |
| `develop` | Active development |
| `feature/*` | New features |
| `fix/*` | Bug fixes |
| `hotfix/*` | Production hotfixes |

---

## Development Phases Completed

- ✅ Phase 1 — Project setup, database, auth, users, RBAC
- ✅ Phase 2 — Sellers, categories, products, inventory, addresses, ImageKit
- ✅ Phase 3 — Cart, checkout, orders, order state machine
- ✅ Phase 4 — Payment abstraction, providers, webhooks, refunds
- ✅ Phase 5 — Delivery, couriers, zones, tracking
- ✅ Phase 6 — Reviews, notifications, admin, audit logs
