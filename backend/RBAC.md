# CITY GO authorization matrix (draft)

Authorization is deny-by-default. A role is not sufficient by itself: tenant ownership and resource assignment are checked on every request.

| Capability | Customer | Merchant owner/staff | Driver | Support | Operations admin | Finance admin |
|---|---:|---:|---:|---:|---:|---:|
| Browse active catalog | Yes | Yes | Limited | Yes | Yes | Yes |
| Manage own profile/addresses | Own | Own | Own | No | No | No |
| Create/view own orders | Own | No | No | Read limited | Yes | Read limited |
| Manage merchant catalog | No | Own merchant | No | No | Approve/suspend | No |
| Accept/prepare merchant orders | No | Own merchant | No | No | Override with audit | No |
| View assigned delivery task | No | Own merchant summary | Assigned only | Limited | Yes | No |
| Change driver task state | No | No | Assigned only | No | Override with audit | No |
| Merchant settlements | No | Own merchant summary | No | No | Read | Yes |
| Ledger and financial exports | No | Own statement only | Own earnings only | No | Read-only | Yes |
| User/merchant suspension | No | No | No | No | Yes | No |
| View audit log | No | No | No | Limited | Yes | Finance scope |

## Mandatory enforcement
- Derive actor identity from a verified server-side session/token, never from request-body user IDs.
- Scope merchant queries by the authenticated user's active MerchantMember records.
- Scope driver tasks to the authenticated DriverProfile assignment.
- Support access is read-only, must be limited to order IDs in an active case assignment, and must mask phone, address and other personal data unless a documented case requires access. Until the support-case assignment model is implemented, support order access is denied by default.
- Operations and finance privileges are separate. No single role can silently create and approve its own financial adjustment.
- Every privileged read or mutation is audited; secrets, passwords, tokens and full payment data are never logged.
- Admin accounts require MFA before production access.


## Support case boundary

The authorization helper now requires an explicit `supportCaseOrderIds` scope for support order reads. The request actor does not populate this scope yet because the support-case assignment persistence and workflow are not implemented. This intentionally means support users cannot read arbitrary orders until case assignment, expiry/revocation, and audit controls are delivered.


## Merchant membership permission policy

Merchant permissions are resolved from the active database membership, not request input.
Supported membership roles:
- `OWNER`: catalog, orders and team management.
- `MANAGER`: catalog and order management.
- `CATALOG_EDITOR`: catalog read/manage only.
- `ORDER_MANAGER`: order read/manage only.
- `VIEWER`: catalog and order read only.

Unknown or legacy membership role values receive no granular permissions until explicitly migrated. Tenant membership is still required for every permission.
