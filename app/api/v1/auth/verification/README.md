# Verification delivery

POST `/api/v1/auth/verification/request` with `{ "email": "..." }` to request a new email challenge for an eligible PENDING account. The endpoint is rate limited and returns the same generic 202 response whether the address is eligible or not.

POST `/api/v1/auth/verify-email` with `{ "token": "..." }` to consume the one-time token. Tokens expire after 15 minutes. The endpoint never returns raw tokens.
