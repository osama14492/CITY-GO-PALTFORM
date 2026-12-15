# Security checklist

- [ ] Enforce server-side authorization for every protected resource.
- [ ] Store passwords only through a vetted identity provider; never implement custom password storage.
- [ ] Validate request bodies and apply rate limits to authentication and checkout.
- [ ] Use secure, HttpOnly, SameSite cookies for web sessions.
- [ ] Keep secrets in the deployment secret manager, never Git.
- [ ] Restrict CORS, callback URLs and API keys to required origins.
- [ ] Verify payment webhooks cryptographically and make processing idempotent.
- [ ] Redact personal data, credentials and payment details from logs.
- [ ] Maintain append-only audit and financial event records.
- [ ] Test backup restoration and incident recovery.
- [ ] Configure `MFA_ENCRYPTION_KEY` in the deployment secret manager and verify TOTP enrollment, replay prevention, recovery-code consumption and step-up expiry in staging.
- [ ] Implement and audit MFA disable/reset and lost-device recovery before enabling self-service recovery.
- [ ] Perform dependency, access-control and penetration reviews before public launch.
