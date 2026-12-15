# CITY GO — Platform architecture

## Product surfaces
1. Customer app: browse services, discover merchants, cart, checkout, order status, profile and support.
2. Merchant workspace: catalog, availability, incoming orders, preparation status, settlements and reports.
3. Driver workspace: availability, assigned jobs, navigation handoff, proof of delivery and earnings.
4. Admin dashboard: onboarding, service areas, moderation, order operations, disputes, finance reports and audit trail.

## Current implementation
- Web and server API: Next.js App Router + TypeScript. API endpoints are implemented as route handlers under `app/api/v1`.
- Data access: Prisma ORM with PostgreSQL schema and ordered SQL migrations.
- Authentication: server-issued access/refresh sessions, secure cookies, CSRF/origin checks, persistent PostgreSQL rate limits and TOTP MFA foundation.
- Hosting: current web preview on Railway development environment.
- Database: not yet provisioned or connected; Neon Free is the proposed no-cost starting point, subject to its plan limits.
- Mobile: Flutter is the planned customer/merchant/driver app direction; native mobile apps are not yet delivered.
- Redis, notification providers, payment providers and object storage are not yet connected.

Do not describe the proposed NestJS modular monolith as implemented. The current API foundation is inside Next.js route handlers. A separate API service can be considered later only if operational scale justifies it.

## Product modules
- identity and access control
- customer and address book
- merchant onboarding and catalog
- service areas and availability
- cart, pricing and promotions
- orders and fulfillment
- dispatch and driver operations
- payment orchestration (disabled until provider approval)
- ledger, settlements and refunds
- notifications and support
- audit log and reporting

## Core rules
- Server is authoritative for prices, fees, discounts and order state.
- Use role-based access control and least privilege.
- Store money as integer minor units with explicit ISO currency.
- Use idempotency keys for checkout, payment and webhook processing.
- Never mutate financial history; append correcting/reversal entries.
- Validate all state transitions on the server.
- Use PostGIS for service-area and distance queries; never trust client-calculated delivery fees.
- Keep PII out of logs; redact tokens and payment data.
- Separate development, staging and production credentials.
- Back up production data and regularly test restoration.

## Launch boundaries
CITY FOOD, MART and SHOP can be piloted after merchant, consumer protection, tax, privacy and payment workflows are reviewed. CITY EXPRESS and CITY RIDE remain gated behind confirmation of the applicable Egyptian permits, contracts, insurance and operating requirements.

## Initial milestone sequence
- M0: product requirements, brand, service boundaries and legal checklist.
- M1: responsive customer web prototype and shared design tokens.
- M2: identity, merchant catalog and service-area APIs.
- M3: cart, order lifecycle, merchant console and notifications.
- M4: driver workflow, dispatch, reconciliation and support.
- M5: closed pilot in a limited Hurghada service area.
- M6: operational metrics, security review and staged expansion.
