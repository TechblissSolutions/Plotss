# Plotss | Complete phase prompts

Use alongside `PLOTSS_MASTER_PROMPT.md`. These are discrete instructions for one continuing Codex run. Each block specifies the minimum work, prerequisites and evidence for automatic advancement. Use the master’s verification, permissions, reporting and recovery rules for every block. An earlier phase can be reconciled from verified evidence. Never recreate working functionality just to satisfy a heading.

## Reading the plan

- 0A through 6A reconcile the historic product. 6R is a separate 3D optimization track. 6B and 6C are release tracks.
- 7A through 7E cover local design. 8A is the immediate architecture audit and can run before the design is complete. 8B through 20 are modular implementation and validation tracks. 21A and 21B are additional business workstreams for the first paying clients.
- Requires uses explicit IDs rather than numerical order. Dependencies can point forward. Phase 19A prepares the controlled candidate before 6B. If a later feature changes release inputs, invalidate affected evidence and rerun the relevant gates. Keep incomplete modules off in release candidates.
- For each task produce the deliverable described below and its verification report. Use the smallest maintainable implementation and preserve existing contracts. External holds are real limits. The next independent local task should still run.

## Phase 11 — Payments and recurring billing

Requires: 10B

Build a provider-neutral sandbox ledger with setup and monthly lines, currency precision, quote versions, installments, renewal, failure, cancellation, credit and refund states. Use test-only events and official verification libraries for any provider adapter. Identify tax and business eligibility as review items.

**Acceptance gate**

Duplicate and out-of-order test events cannot double-charge, grant access early or duplicate invoices. Reconcile totals and refund limits. No live checkout, real payment or tax certification.

Save the result in `docs/plotss-execution/reports/PHASE_11.md`. Verify each gate against its source evidence, update the ledger and continue the master loop.

Follow [the master workflow](../../../PLOTSS_MASTER_PROMPT.md) and the current [founder override](../FOUNDER_OVERRIDE.md).
