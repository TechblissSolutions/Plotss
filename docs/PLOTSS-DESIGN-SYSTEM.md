# PLOTSS interface reference

The marketplace leads with the next property decision. Home and public search use large photos and clear navigation. Matching, comparison, evidence and operations use aligned facts and visible next actions. Approved listing facts, the current availability report and private buyer criteria stay in their established application and database contracts.

## Industrial Corridor

The marketplace homepage uses the pale Plotss masthead, a responsive local panorama and a left-weighted scrim. Keep city, property type, transaction and Search listings in that order. The small layout gives city and the action their own rows. Saved theme values and CMS overrides still control their established fields. Reuse the wordmark, type and controls in workspaces. The admin shell uses a fixed readable palette.

- Search keeps the bounded result list and reversible map view. The locality picker uses approximate published coordinates from the current result page and recentres the map independently of catalogue filters. Specialized summary facts load on request through the existing public listing reads.
- Listing photos use assigned media. Gallery expansion contains focus, supports touch and arrow-key navigation and restores the opening control on dismissal. Comparison retains listing headings next to aligned units and asking periods.
- The sample inspection uses a local diagram and original procedural geometry. Native WebGL loads on explicit entry. Three.js and the realistic renderer load when the visitor chooses Realistic view. Listing hotspots take the selected topic to the enquiry form. The real listing facts retain their own panel and evidence status.
- Guided questions and free text compose one editable request. Question selection is local to the open form. Review merges selected stable questions into the text. The existing callback or visit action stores the exact submitted text after phone consent. The buyer and the authorized lead recipient can read the sent text from their existing views.
- Keep recommendations visible above the full question library and filter the library by task. When a selection changes after manual editing, the buyer chooses whether to keep the exact message or rebuild it. A standalone hotspot asks the buyer to choose a live offer before opening a draft.
- Pan and orbit controls leave touch scrolling available by default. Enable touch gestures explicitly inside the sample model. A focused desktop canvas supports wheel zoom. Low shadows and a capped mobile drawing buffer keep realistic mode usable alongside the lightweight diagram and its HTML facts.

See [the original design evidence and media provenance](PLOTSS-PHASE-5A-SOURCES.md). The product uses the existing Plotss mark, the original generated corridor panorama and the Manrope OFL distribution. Three.js 0.186.0 uses the upstream MIT license. [Three.js source and license](https://github.com/mrdoob/three.js/blob/r186/LICENSE)

## Theme and layout

| Role | Default | Use |
| --- | --- | --- |
| Graphite | `#182923` | Text, strong dividers and dark surfaces |
| Ivory | `#F7F6F1` | Page canvas and quiet panels |
| Clay | `#A83C17` | Current primary action, navigational emphasis and shortfall text |
| Stone | `#485B53` | Supporting copy and descriptive labels |
| Trust | `#154A40` | Visible focus, selected controls and information |
| Moss | `#245E4D` | Positive status with a text label |
| Line | `#D5DDD6` | Boundaries between groups and data rows |

Manrope headings, Inter body text and Inter Tight data text use the existing editable typography. Derived tints use the same token system. The default 1,320 px container has 20 px side gutters. Operational views keep compact rows and use the available width for comparison and reviewer tables. Body content starts at 16 px. Supporting labels are normally 14 px, and money uses Indian grouping with cadence and basis next to the figure. Admin queues retain a fixed, legible palette and the theme preview reflects the public tokens.

## Shared controls

- `market-primary`, `market-secondary`, `market-link` and `market-icon` cover primary, supporting and icon actions. Labels or accessible names identify the actual action. Keep the primary action for the active task.
- `market-label` and `market-field` keep labels persistent and support native selects, date, time, file and text inputs. Disabled controls stay visible while hydration or a write is pending.
- `MarketDialog` uses native dialog focus containment and Escape. Closing returns focus to the trigger. Mobile search keeps an applied filter state while the sheet is open and commits on Apply. Cancel and Escape return to the previous filters.
- `ListingPhoto` reserves space before loading and displays the assigned photograph. Missing and failed media share an honest fallback. The first visible listing image can load eagerly and later images are lazy.
- `MatchReasons` uses a keyboard-focusable scroll region for narrow comparisons. It displays requested and observed values, confirms status with text, and shows exclusions and missing facts. Availability and evidence retain their scoped labels.
- `VisitRequestForm` keeps the editable question and unchecked consent visible. The submit control waits for consent, and interrupted submissions retain the same request for retry. The mobile action bar hides when the form is in view or focused.

The public defaults live in [theme defaults](../src/lib/theme/defaults.ts) and the initial CSS in [global styles](../src/app/globals.css). Existing saved themes and CMS text take precedence. The [matching contract](PLOTSS-MATCHING.md) defines the listing and comparison rules.
