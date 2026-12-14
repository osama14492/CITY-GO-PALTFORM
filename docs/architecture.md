# CITY GO — Initial architecture

## Product surfaces
1. Customer app: browse services, discover merchants, cart, checkout, order status, profile and support.
2. Merchant workspace: catalog, availability, incoming orders, preparation status, settlements and reports.
3. Driver workspace: availability, assigned jobs, navigation handoff, proof of delivery and earnings.
4. Admin dashboard: onboarding, service areas, moderation, order operations, disputes, finance reports and audit trail.

## Proposed platform stack
- Mobile: Flutter (Android first; iOS after MVP validation).
- Web/admin: Next.js + TypeScript.
- API: NestJS modular monolith initially.
- Data: PostgreSQL + PostGIS.
- Cache/queues: Redis, introduced when operationally needed.
- Notifications: FCM initially; APNs for iOS.
- Object storage: private bucket with signed upload/download URLs.

## Backend modules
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
