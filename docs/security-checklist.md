# Security checklist

- [ ] Enforce server-side authorization for every protected resource.
- [ ] Validate request bodies and apply rate limits to authentication and checkout.
- [ ] Use secure, HttpOnly, SameSite cookies for web sessions.
- [ ] Keep secrets in the deployment secret manager, never Git.
- [ ] Set exact HTTPS `APP_ORIGINS` and a cryptographically random `ACCESS_TOKEN_SECRET` of at least 32 bytes.
- [ ] Restrict CORS, callback URLs and API keys to required origins.
- [ ] Verify payment webhooks cryptographically and make processing idempotent.
- [ ] Redact personal data, credentials and payment details from logs.
- [ ] Maintain append-only audit and financial event records.
- [ ] Test backup restoration and incident recovery.
- [ ] Configure `MFA_ENCRYPTION_KEY` in the deployment secret manager and verify TOTP enrollment, replay prevention, recovery-code consumption and step-up expiry in staging.
- [ ] Implement and audit MFA disable/reset and lost-device recovery before enabling self-service recovery.
- [ ] Verify the hosting platform overwrites forwarded-IP headers before trusting `X-Forwarded-For` for rate limiting.
- [ ] Review and resolve the outstanding npm dependency vulnerabilities using a generated lockfile and CI audit report; do not apply broad forced upgrades.
- [ ] Perform dependency, access-control and penetration reviews before public launch.
