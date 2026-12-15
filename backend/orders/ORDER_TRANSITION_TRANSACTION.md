# Order transition transaction boundary

Use `transitionOrder` for every status change. Do not expose generic order PATCH endpoints.

- The actor comes from a verified server-side session; never construct it from request JSON.
- The service loads the order and assigned delivery-task driver from the database.
- Customer scope is limited to cancelling their own order.
- Merchant scope is limited to active merchant membership and merchant transition rules.
- Driver scope is limited to the assigned driver profile.
- Operations overrides require verified MFA and still obey the transition graph.
- A compare-and-set update checks the previous status. Concurrent stale transitions return a conflict.
- The status update, OrderStatusHistory row, and AuditLog row share one Serializable transaction.
- If history or audit persistence fails, the order status update rolls back.
- Do not log customer phone, address, credentials, tokens, or payment data in audit metadata.

This service is not connected to an HTTP route and does not enable live order processing until a reviewed database migration and verified authentication/session middleware exist.
