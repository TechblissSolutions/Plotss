# Plotss | Complete phase prompts

Use alongside `PLOTSS_MASTER_PROMPT.md`. These are discrete instructions for one continuing Codex run. Each block specifies the minimum work, prerequisites and evidence for automatic advancement. Use the master’s verification, permissions, reporting and recovery rules for every block. An earlier phase can be reconciled from verified evidence. Never recreate working functionality just to satisfy a heading.

## Reading the plan

- 0A through 6A reconcile the historic product. 6R is a separate 3D optimization track. 6B and 6C are release tracks.
- 7A through 7E cover local design. 8A is the immediate architecture audit and can run before the design is complete. 8B through 20 are modular implementation and validation tracks. 21A and 21B are additional business workstreams for the first paying clients.
- Requires uses explicit IDs rather than numerical order. Dependencies can point forward. Phase 19A prepares the controlled candidate before 6B. If a later feature changes release inputs, invalidate affected evidence and rerun the relevant gates. Keep incomplete modules off in release candidates.
- For each task produce the deliverable described below and its verification report. Use the smallest maintainable implementation and preserve existing contracts. External holds are real limits. The next independent local task should still run.

## Phase 8A — Global architecture audit first

Requires: NONE

Read the current application without modifying runtime code. Map routes, data ownership, RLS, provider boundaries, India-specific assumptions, currency, units, dates, translations, region SEO and existing category logic. Identify where Studio shares identity without sharing publication rights. Compare the smallest modular-monolith change options.

**Acceptance gate**

Write docs/PLOTSS_GLOBAL_ARCHITECTURE.md with verified source paths, current versus target data flows, risk-ranked gaps, regional matrix, staged migration and rollback plan. Distinguish observed facts from proposals.

Save the result in `docs/plotss-execution/reports/PHASE_8A.md`. Verify each gate against its source evidence, update the ledger and continue the master loop.

Follow [the master workflow](../../../PLOTSS_MASTER_PROMPT.md) and the current [founder override](../FOUNDER_OVERRIDE.md).
