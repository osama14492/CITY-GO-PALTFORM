# Password recovery foundation

- Recovery is available only to ACTIVE accounts with a verified email or phone matching the submitted identifier.
- Tokens contain 256 bits of randomness, are URL-safe, expire after 15 minutes, and are single-use.
- PostgreSQL stores only the SHA-256 token hash.
- A new recovery request invalidates earlier unconsumed recovery challenges for the account.
- Consumption updates the password hash, consumes the challenge, revokes every active refresh-token family for the user, and writes an audit event in one Serializable transaction.
- Public request handlers must return the same generic response for known and unknown identifiers and must never reveal the destination, raw token, or account status.
- Raw tokens may be passed only to a trusted email/SMS delivery adapter. No provider is configured by this change; no message is sent and no public recovery HTTP endpoint is enabled.
- Apply the full baseline migration before additive auth migrations on a fresh database. This PR does not apply migrations or provision a database.
