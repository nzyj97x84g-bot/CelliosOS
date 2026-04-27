# Audit and Domain Event Rules

Every mutation must write an audit event with actor/action/entity/timestamp and useful metadata.

Cross-module side effects should use domain events, not direct module coupling.

Examples:
- `PurchaseRequestApproved`
- `PurchaseOrderStatusUpdated`
- `InvoiceCreated`
