# Account contact verification

- Challenges use 256-bit random URL-safe tokens; PostgreSQL stores only a SHA-256 hash.
- Tokens expire after 15 minutes and are consumed once in a Serializable transaction.
- Issuing a new challenge invalidates prior unconsumed challenges for the same user and channel.
- A successful first contact verification activates a PENDING account. SUSPENDED and CLOSED accounts cannot be activated by this flow.
- Every successful verification is audited.
- The service returns a raw token only to a trusted delivery adapter. HTTP handlers must never serialize it, log it, or expose it to the browser.
- Email/SMS provider credentials and a delivery implementation are intentionally not included. Until a provider is configured and tested, do not expose a public verification endpoint or claim messages are sent.
- Apply the full baseline migration before this additive migration on a fresh database.
