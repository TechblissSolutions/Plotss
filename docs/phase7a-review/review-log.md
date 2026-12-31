# Phase 7A visual review log

Both rounds used real Chromium renders of the isolated preview. The existing Phase 6 homepage and search were captured at desktop and mobile alongside the prototype.

## Pass 1 — Composition, type and photography

The early desktop eye path went headline → roof → form. The photo had too much sky and the call to search sat lower than necessary. On mobile the logo, heading and search read in order, but the image extended more than it needed to. C2's compressed letterforms give it a distinctive voice and set younger characters thinner on a phone. C1 felt closer to the industrial use case and gave the two headline lines more even weight.

The desktop crop shifts to the gate and loading court. The split now sits on a twelve-column layout with a 46% image area, and the desktop CTA moves from about y616 to y583 at 1440 px. The caption attaches directly to the lower edge. On mobile, the new crop uses a shallower frame and the 51 px action sits ahead of it. The approved industrial label stays in sentence case. The two versions share the same body copy, design proportions and photo.

Evidence: [Early desktop](draft-c1-1440.png) · [Early mobile](draft-c1-390.png) · [Pass 1 full page](pass1-full.png) · [Final desktop](c1-1440.png) · [Final mobile](c1-390.png).

## Pass 2 — Responsive interaction and access

The dark chapter initially broke the question with “bay?” on its own line. The plan labels were too small on mobile. The open desktop Discover panel clipped a portion of the headline beneath it. Browser interaction uncovered a browser-history focus jump following a skip link and a WebKit default tab order that omitted the skip link. The mobile results used avoidable vertical space above the first card.

Balanced the inspection heading, enlarged the mobile plan labels and made the approach line reveal once over 780 ms. The three measurements remain ordinary HTML and the plan remains visible without JavaScript or with reduced motion. Gave the desktop menu space when open, compacted the mobile results links, restored focus after the Back event, and set an explicit skip-link tab stop. Search remains a GET form, including when scripting is disabled. Cancel and Escape restore applied filters and Back restores selection, focus and scroll.

Evidence: [Desktop menu](navigation-1440.png) · [Mobile menu](navigation-390.png) · [Inspection desktop](inspection-1440.png) · [Inspection mobile](inspection-390.png) · [Mobile results](search-390.png).

## Skills applied

- **Hallmark 2.0.0.** Used the installed custom direction, pre-build notes, floor and finish review. Ran the static linter from workspace-local scratch copies of the installed scripts. The static sweep had zero hard failures after correction. The rendered tier reported missing `puppeteer-core` locally, globally and via `HALLMARK_PUPPETEER`. Independent Playwright captures and this in-thread finish review covered the visual tier. The raw sweep includes spacing reflexes and two surface-text heuristics. The nav and image surface inherit or set contrast-tested ink. [Hallmark output](hallmark.json)
- **Impeccable 4.5.2.** The installed binary ran `context` and found no root PRODUCT.md or DESIGN.md. The approved brief and numbered project docs supplied that context for the preview. Used reviewed local critique, audit, adapt and polish references. Checked keyboard focus, contrast, state feedback, flow at small widths and browser zoom. [Browser evidence](browser-results.json)
- **Unslop.** Applied the Plotss project’s pinned skill to leave the type hierarchy, single photo and single measurement in charge. Removed independent effects, treated the data row as a form and used orange for the access problem and control state.
- **Ponytail.** Applied the project’s pinned skill to use native form controls, explicit GET parameters, the local application's public search and a small capability adapter. The preview adds zero app dependencies.

Finish verdict for founder review: the lead reads as an industrial search and the first chapter turns that photograph into a practical access decision. The 3D inspection remains an explicit navigation choice in the guarded Plotss application.
