# PLOTSS matching rules

Phase 2 matching covers warehouse rent and lease and the explicitly declared industrial plot subtype. `/match` offers an unsaved preview and the buyer dashboard links to named requirements. An active buyer can save up to 20 named requirements and can choose, edit, pause, resume or remove their own. The existing generic requirement remains available for its original dashboard flow. Its area describes advertised area and its budget describes the base asking price. A compatible legacy row can seed an explicit preview before the buyer saves a separate named requirement.

## Scope and reasons

| Rule | Candidate or comparison behavior |
| --- | --- |
| Inventory | Published offers from active owners or agencies, in the selected subtype, transaction and explicit cities or localities. A paused, expired, closed, pending or otherwise ineligible listing is excluded. |
| Required | All applicable values must meet the threshold for the top group. A known shortfall always puts the offer in Outside requirements. Missing or incomparable required facts without a known failure put it in Needs confirmation. |
| Preferred | Count met, missed and unknown preferences separately. Preferences change order within a group. Unspecified criteria have no effect. |
| Area | Compare the selected usable, billed or advertised measure for warehouse. For an industrial plot compare offered area or its largest contiguous part. A small enough whole parcel can prove a shortfall even when the largest part is unknown. Use a stated equivalent for local units. |
| Money | Store INR, the stated amount, comparison basis and period. Recurring comparisons normalize to annual amounts before the comparison. A per-square-foot warehouse ask uses billed area. Included charges count once. Monthly or annual budget including declared recurring charges excludes deposits, brokerage and lease premiums, which have separate limits. Industrial known purchase costs include declared buyer transaction charges and exclude refundable deposits. |
| Incomplete money | A known subtotal above the limit fails. A subtotal within the limit with items unresolved needs confirmation. Each result lists the excluded lines. The base-only criterion compares only the comparable base ask. |
| Access and services | Use the narrowest stated approach independently of road frontage, the gate and the planned road. Support minimum clear height, loading docks, ground loading, frontage and depth where the listing subtype supports them. Zero docks is known. Compare power only within the same kW or kVA unit. Planned power needs confirmation. |
| Availability and date | Current Phase 1C policy determines recency. A stale or missing report is visible in results. If recent availability is required, an older statement needs confirmation. The date criterion uses an explicitly reported available-from date when present. A recent report alone leaves the date uncertain. |
| Evidence | Warehouse review covers billed area. Industrial site-plan review covers the particular reported plot-area measurement. Changes to the fact, document version or expiry end the current claim. Unsupported usable-area review needs confirmation. Fabrication, title and road permissions remain separate questions. |
| Inclusive thresholds | Compare the canonical quantities before rounding. Unit equivalents use exact decimal factors. Show the observed value and margin in the requested unit where comparable. |
| Alternatives | When there are no meets, preview a change to one comparable required threshold if a full-catalogue count shows options would enter Meets stated requirements. All other criteria and geography are held fixed. The buyer previews and explicitly saves any change. If no safe relaxation exists, edit the requirement. |

The version-one result contract includes a criterion key, stable reason code, priority, status, requested and observed value and unit, signed margin, source and the unresolved cost lines. The chosen approved row supplies the evidence, availability and terms revision for that read. `compared`, `missing`, `incomplete_cost`, `units_differ`, `largest_unknown`, `offered_upper_bound`, `local_unit`, `stale_availability`, `unsupported_evidence`, `review_needed`, `date_needs_confirmation` and `power_unconfirmed` distinguish common outcomes.

## Ordering and disclosure

The groups are Meets stated requirements, Needs confirmation and Outside requirements. The outside group is opened on request. Offers with only scope selected appear under Eligible options. Ranking compares more met preferences, fewer unknown preferences, recent availability and finally listing UUID. The buyer can choose newest first within each group. Counts and ordering run over the full eligible group before its 24-item page. Map counts show only approximate positions in the current viewport and also show the group's catalogue total.

Comparison accepts up to three listing IDs and runs the same checks as the results and the listing's saved-requirement panel. The ordinary public search remains available. The match workspace holds draft criteria in application state. It sends queries through server actions and keeps amounts, private requirements and IDs for private records out of share links and analytics. The application excludes matching controls and private results from automatic click and field tracking. A second signed-in account starts with its own requirements. Availability is read again at the next applicable deadline and on return to the tab.

The Phase 3 summary shows the active requirements beside results and opens a separate editor. The editor can be dismissed with the previous preview intact. A suggested threshold can be previewed and cancelled. Saving the new threshold remains an explicit buyer action.

## Contact and pilot measures

Opening, comparing or saving a result does not share contact information. A generated draft contains questions about missing facts and can be edited or discarded. The existing enquiry write checks current availability, the accepted quote and explicit phone-sharing consent. Existing enquiries can receive a reconfirmation request through their own action. Quotes and visit history retain their prior snapshots.

For a future pilot, measure the share of submitted requirements with at least one qualifying offer, aggregate the missing fact codes and count consented enquiries originating from matching. Aggregate only codes and counts. The current synthetic verification establishes functionality. It has no pilot observations or recorded buyer preferences.
