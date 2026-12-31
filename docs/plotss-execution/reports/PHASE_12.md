# Phase 12 | Agency CRM persistence

**Durable CRM pipeline and timeline implemented. Dashboard rendering remains pending.** CRM extends the existing agency enquiry model using its assignee and assignment version. Pipeline revisions protect stage, follow-up, notes and outcome reason. The scoped API exposes an agency list, cohort counts and activity history. Site visit observations continue to come from the existing visit fields, independently of pipeline stage. Studio prospects remain in Studio.

A stale assignment or conflicting event cannot commit notes. The current lead authorization predicate controls reads and writes, including assigned-only and revoked teammates. Filtering and counts operate on the same eligible scope. The API supports local access for the future dashboard. Accessible list/pipeline presentation and cross-device filter persistence remain to be verified. [Dashboard mapping](../../architecture/PLOTSS_DASHBOARD_INTEGRATION_MATRIX.md)

## Post-8 founder continuation

The local broker console now links to its pipeline. Native filters, a bounded list, stage counts, lead activity and the existing versioned stage writer cover the accessible workflow. Filter preferences are stored per account and agency. The same page displays observed visit state separately. A CRM event leaves Marketplace visit status intact. The existing Shell, links and form tokens were reused.

The dedicated browser reached the stale reassignment denial after saving a note and verifying filter persistence in an independent session. Its first relative label selector timed out, and the next test found the expected denial alongside Next's route announcer. The final assertion now identifies the actual denial message. SQL covers tenant denial, independent filters, status versions and retained activity.
## Dedicated browser rerun

The Chromium case passed in 17.2 seconds on the 64-migration upgrade. A broker staff member submitted a follow-up with the keyboard at 390 px. The agency owner observed the new CRM stage and the original requested visit state. A separate 1280 px sign-in loaded the saved stage and assignee filters. The original form was denied after reassignment and the agency owner's activity retained only the valid note. The earlier failure matched the Next.js route announcer as a second alert. The rerun targeted the actual denial text. [Evidence](../post-8-evidence.md)
