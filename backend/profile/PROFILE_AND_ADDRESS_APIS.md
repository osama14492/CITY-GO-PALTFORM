# Account profile and customer address APIs

## Implemented endpoints

- `GET /api/v1/me`: authenticated profile projection for all active roles.
- `PATCH /api/v1/me`: update `displayName` only.
- `GET /api/v1/me/addresses`: list the authenticated customer's saved addresses.
- `POST /api/v1/me/addresses`: create a customer-owned address.
- `PATCH /api/v1/me/addresses/:addressId`: update an address only when both its ID and authenticated owner match.
- `DELETE /api/v1/me/addresses/:addressId`: delete an owned address only when no order references it.

## Security boundaries

- Identity and role context are resolved from the signed HttpOnly access cookie and current database state.
- Email and phone cannot be changed through profile PATCH. A verified contact-change challenge is required before enabling either field.
- Profile/address mutation endpoints require exact allow-listed HTTPS Origin, CSRF double-submit validation, bounded JSON body size, and persistent IP/user rate limits.
- Profile and address changes write audit events in the same transaction as the data mutation.
- Address reads and writes are always scoped to `userId` from the authenticated actor. No owner ID is accepted from request data.
- Address coordinates must be supplied as a valid latitude/longitude pair; both may be null to clear a saved pin.
- Address deletion is performed at Serializable isolation and rejected if an order already references the address.
- No endpoint returns password hashes, session tokens, MFA secrets, or recovery codes.

## Deliberate limitations

- No contact email/phone change flow until delivery and verification providers are configured.
- No address default-selection field exists in the current schema.
- No real database or production deployment was created or modified by this work.
