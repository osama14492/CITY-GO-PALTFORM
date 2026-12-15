# Gmail SMTP delivery configuration

This application sends account-security mail through Gmail SMTP. The provider adapter is
implemented in `backend/auth/email-delivery.ts`; it does not expose credentials or raw
verification tokens through HTTP responses or logs.

Set these variables on the existing Railway `city-go-web` service, in the target
environment only:

- `GMAIL_SMTP_USER`: the Gmail mailbox used to send mail.
- `GMAIL_SMTP_APP_PASSWORD`: the Google App Password (16 characters; spaces may be omitted).
- `SMTP_HOST`: optional; defaults to `smtp.gmail.com`.
- `SMTP_PORT`: optional; defaults to `465`.
- `SMTP_SECURE`: optional; defaults to secure TLS.
- `EMAIL_FROM`: optional; defaults to `CITY GO <GMAIL_SMTP_USER>`.
- `APP_BASE_URL`: required HTTPS origin of the deployed CITY GO application.

Never commit these values to Git, put them in source code, or send them in chat.
Use Railway's sealed/secret variable editor. Do not reuse a Google account password;
use only the App Password generated for CITY GO.

The provider adapter alone does not mean email is enabled. The verification and
password-reset HTTP flows must call this adapter, and a successful delivery test must
be observed before enabling first-admin activation. Keep public registration disabled.

## One-time first administrator

The endpoint `POST /api/v1/auth/bootstrap/first-admin` creates the configured first
administrator only when no OPERATIONS_ADMIN exists. It requires:

- `CITYGO_ADMIN_EMAIL`: the exact owner mailbox (set to the intended administrator).
- `CITYGO_ADMIN_BOOTSTRAP_TOKEN`: a random secret of at least 32 bytes, supplied
  only in the `x-citygo-bootstrap-token` request header.
- Working Gmail SMTP and `APP_BASE_URL` so the verification message can be delivered.

The account is created as PENDING with OPERATIONS_ADMIN and FINANCE_ADMIN roles,
without a password. It cannot log in until email verification activates it. After
verification, request a password reset to set its first password, then enroll TOTP
MFA at first administrative access. The bootstrap route refuses to run once any
OPERATIONS_ADMIN exists. Remove `CITYGO_ADMIN_BOOTSTRAP_TOKEN` from Railway immediately
after a successful bootstrap. Never place the token in GitHub or chat.

Public customer registration remains disabled. The email verification and password
recovery endpoints are rate limited; password recovery revokes existing refresh sessions.
