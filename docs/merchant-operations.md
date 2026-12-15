# Merchant operations lifecycle

The operations console is available at `/admin/merchants/operations` for authenticated operations administrators with a verified MFA session.

## Store status controls

- The list includes approved stores in `ACTIVE` or `PAUSED` status.
- Pausing requires a reason and uses a conditional status update to prevent stale concurrent changes.
- Reactivation is permitted only from `PAUSED`.
- Each successful transition writes an audit event with the prior status, new status, and supplied reason.
- No merchant, product, or order records are deleted by these actions.

## Operational boundaries

Merchant application review remains a separate workflow. This console does not approve pending applications, configure delivery fees, activate payments, send SMS, or enable GPS tracking. Merchant service-area and opening-hours settings remain managed in the existing merchant profile workflow.
