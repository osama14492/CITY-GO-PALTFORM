# Support case workflow foundation

A `SupportCase` record binds an order to a support request and optional assigned agent.
The request actor receives order IDs only from cases assigned to that user and in `OPEN` or `IN_PROGRESS`; resolved/closed cases no longer grant support access.

The policy helper restricts case transitions to support/operations roles, requires assignment for support-agent actions, and reserves assignment for operations administrators with an active assignee. It is a pure policy foundation only: persistence mutation endpoints, audit transactions and notifications remain unimplemented.

Apply migration `20261215110000_support_cases` only after the baseline and all prior additive migrations. Rehearse on staging with backup/restore before any production migration.
