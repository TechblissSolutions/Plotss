# Phase 11 | Persistent sandbox billing

**Local sandbox invoice backend implemented. End-to-end commercial integration remains held.** Studios can store versioned packages and open setup or hosting invoices against an accepted quote. Integer minor-unit amounts stay exact in PostgreSQL and cross the API as decimal strings. The producer-scoped transaction serializes duplicate keys and event sequence, and it records installments, failures, cancellation, credits, refunds and paid renewal. A recurring period uses its stored due date.

A partial installment leaves settlement false. Duplicate events leave totals unchanged. Refund and credit totals cannot exceed captured amounts. Simulated milestones and the separate sandbox billing ledger remain local. Turning ledger settlement into a hosted commercial entitlement requires a reviewed release and provider workflow. [Migration and verification scope](../continuation-migrations.md)
