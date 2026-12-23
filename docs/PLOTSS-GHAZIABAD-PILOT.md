# PLOTSS Ghaziabad pilot rehearsal

The local fixture represents five independent synthetic agencies with three offers each. It uses ten fictional buyer requirements in one exact Ghaziabad scope. Each evaluation uses the real PostgreSQL matching and pricing rules under a synthetic buyer identity. The fixture uses real lister availability confirmation and rolls back after verification.

## Results

| Case | Scope | Expected and observed meets | Expected and observed needs confirmation | Observed outside |
| --- | --- | --- | --- | --- |
| Q1 | Rent | R1, R7 | R3, R4 | R2, R5, R6, R8, R9, R10 |
| Q2 | Rent | R5, R10 | — | R1, R2, R3, R4, R6, R7, R8, R9 |
| Q3 | Rent | R8 | — | R1, R2, R3, R4, R5, R6, R7, R9, R10 |
| Q4 | Rent | — | R3, R4 | R1, R2, R5, R6, R7, R8, R9, R10 |
| Q5 | Rent | — | R3 | R1, R2, R4, R5, R6, R7, R8, R9, R10 |
| Q6 | Lease | L1 | — | L2 |
| Q7 | Lease | L2 | — | L1 |
| Q8 | Sale | P3 | — | P1, P2 |
| Q9 | Sale | P1, P3 | — | P2 |
| Q10 | Sale | — | — | P1, P2, P3 |

Seven of ten requirements had at least one fully qualifying offer, and three of ten had at least two. R1 ranks above R7 on Q1's dock preference. The ₹5.40 lakh monthly known cost uses 20,000 billed sq ft at ₹25 rent plus ₹2 maintenance per sq ft. R2 is 500 usable sq ft short and R6 is 1.5 m short on approach. Q6 observes ₹1.10 lakh in recurring monthly charges. The ₹3 lakh deposit is treated separately. Q8's P1 is ₹1 lakh over budget, 4 m short on frontage and 1.5 m short on approach. P2's two parcels total 2,400 m², with 1,200 m² in the largest contiguous parcel. The tested contract records `largest` only for separate parcels. Missing usable area accounts for three Needs confirmation result occurrences and unknown recurring maintenance accounts for two.

## Field scorecard

Each row is aggregate only. Count each distinct evaluated requirement once during the approved measurement window. Use confirmed persisted enquiry IDs once when retries occur. Visit requests, scheduled slots, confirmed appointments and recorded completion are separate, and completion requires an explicit observation. The fixture does not write pilot enquiries or appointments. Related browser journeys use independent synthetic datasets.

| Measure | Synthetic matching fixture | Actual pilot field value |
| --- | --- | --- |
| Agencies and approved offers | 5 agencies, 15 offers | |
| Requirements evaluated | 10 | |
| With at least one qualifying offer | 7 of 10 | |
| With two or more qualifying offers | 3 of 10 | |
| Common missing facts | Usable area, recurring maintenance | |
| Distinct consented enquiries | Outside this fixture | |
| Proposed visits | Outside this fixture | |
| Scheduled visits | Outside this fixture | |
| Confirmed visits | Outside this fixture | |
| Completed visits | Outside this fixture | |
| On-site mismatches | | |
| Unwanted calls | | |
| Willingness to pay | | |

## Five-minute local walkthroughs

- **Buyer** — From home, filter Ghaziabad by deal type. Preview an unsaved requirement, sign in and save the named version, compare up to three offers, and read why an offer needs confirmation. Open and discard an enquiry draft. With an independent synthetic actor, explicitly grant sharing consent, submit once and check the requested time and asking snapshot in history.
- **Owner** — Create a warehouse or industrial listing, save a draft and reopen it on the dashboard. Submit, switch to a different reviewer to leave a correction, and switch back to respond. Approve with the reviewer and check the public details. Confirm availability, then open and respond to the buyer's persisted enquiry.
- **Agency broker** — Start with an active synthetic agency. Let the owner invite a synthetic teammate, accept with that teammate, then assign a buyer enquiry. Reassign or revoke and verify that the former actor loses visibility on the next request. Use the agency owner to handle the returned lead and confirm the existing visit.

For an authorized later field rehearsal, check a physical phone and keyboard, rotation, focus order, a screen reader, 200% zoom, narrow comparison tables, consent and error recovery. Confirm appointment communication and listing facts with consenting participants only after approval. Use the browser and database evidence in the [Phase 4 functional report](../PLOTSS_PHASE_4_FUNCTIONAL_REPORT.md).
