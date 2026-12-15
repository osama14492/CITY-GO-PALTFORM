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
