# Phase 7H.1 | V2 corrections and Bay 04 hybrid walkthrough

Status **PASS for local hybrid implementation**. The isolated application uses the 66-migration disposable database at 127.0.0.1:55731. The guarded browser runner starts the production-mode application on 127.0.0.1:43246. The separate Bay 04 review on port 43245 is outside this run.

## Reference and implementation

All 189 content hashes in the V2 export matched. A fresh extraction of the 7FG archive verified 130 checksums. Chromium opened all four galleries offline at 390 and 1440 CSS px, decoded 118 source images, played the three embedded recordings and made zero external requests. The before run captured current incumbent screens at matching phone and desktop dimensions against the guarded database. Its four cases passed in 55.2 seconds.

| Surface | Implemented correction | Data boundary |
| --- | --- | --- |
| Home | Responsive Bay 04 poster, explicit cinematic opening, regional context, lead/secondary featured composition, editorial inspection, clearer match cost basis and evidence language | Actual approved inventory remains in original order. Listing images come from listings. Inspection visuals are marked illustrative. |
| Buyer | Saved brief and actual ranked offers precede wallet metrics. Shortlist rows show reasons, price basis, saved state and a compact photo alternative. | Existing deterministic matching and scoped saved requirements. |
| Owner | Inventory and confirmed dates precede performance stats. Rows surface status and original workflow actions. | Availability and corrections remain scoped to the owner. |
| Broker | Group current leads by real CRM stage. Search the current page and surface due follow-ups. | Existing persisted filters, assignment revision checks and write actions. Deal values remain absent. |
| Agency | Agency-specific title, assignment workload and enquiries before profile and inventory. | Existing permissions determine owner and staff actions. |
| Developer | The selected illustrative building, existing illustration and an in-viewport unit table remain available in the compact workspace. | Read-only sample. |
| Studio | The current asset sits above project selection. PDF, generic files and failed image downloads have distinct presentation. | Same-origin authorized preview and download with private cache policy. |
| Super Admin | The pending list spans the workspace before selection. The current case and return link remain focused on small screens. | Existing MFA, per-case and evidence access, revision check and explicit publish confirmation. |

The sidebar retains the approved Plotss mark and adds visible text on midnight. The V2 export supplies the composition, imagery rules and role order. Directory examples informed grouped nav and editorial section hierarchy. Shadcn's sidebar pattern informed the rail and drawer review. Dribbble's real estate project reference informed the priority of a visual with stage information. Footer and motion collections informed scanning and the deliberate transition. The implementation reuses local components and references without adding third-party snippets or dependencies. [Navbar Gallery](https://www.navbar.gallery/) · [Unsection](https://www.unsection.com/types) · [shadcn Sidebar](https://ui.shadcn.com/docs/components/sidebar) · [Osmo](https://www.osmo.supply/) · [60fps.design](https://www.60fps.design/) · [Motion in Design](https://motionin.design/) · [Footer.design](https://www.footer.design/) · [Dribbble project](https://dribbble.com/shots/26892811-Real-Estate-Investment-Construction-Dashboard)

The supplied nav.design URL could not be loaded in the research browser. [nav.design](https://nav.design/)

Impeccable's local context command identified the incumbent tokens and code as the design authority for this scoped edit. The first actual screenshot review found a low-contrast secondary action over bright frames and rows that needed a clearer empty-photo treatment. The second candidate adds a dark backing and a labelled thumbnail fallback. Unslop and Ponytail informed replacing summary panels with dividers and using a bounded cache and existing role actions. Three.js Performance informed preserving the renderer and moving the rendering work offline.

## Cinematic delivery

The approved V2 runtime rendered the same camera progress range at 121 ordered stops in each profile using headless Chromium 153.0.8010.12, ANGLE Vulkan SwiftShader and a 1× drawing buffer. The camera path uses real perspective, scene geometry and door animation. A GL finish and distinct consecutive PNG checks preceded packing. The 768 × 448 wide and 384 × 640 portrait profiles ship as 32 WebP sheets totalling 8,090,790 bytes across both profiles. The application requests only the active profile on deliberate activation and retains up to four decoded sheets. The source/output checksums and profiles are in the media manifest.

The paired prototype used the same 24 wide source frames in an intra-frame VP9 WebM and three WebP sheets. Five fresh Chromium contexts per format alternated execution order on loopback with no added network throttle.

| Delivery | Complete segment bytes | First decoded frame range | Decoded reverse seek p95 | Confirmed changed seeks | Peak measured source frames |
| --- | ---: | ---: | ---: | ---: | --- |
| WebP sheets | 664,312 | 50.4–129.9 ms | 0.6 ms | 60 of 60 | 24 in the prototype |
| All-keyframe VP9 | 1,663,500 | 27.6–68.4 ms | Unverified | 0 of 60 | Browser-managed and unmeasured |

The original video probe emitted `seeked` events while returning stale pixels. The repeat required matching presented-frame media time and a changed sampled image. The sheet prototype used about 60% fewer segment bytes and permits explicit resource release. Only that format is included in the application. Raw results are in `.supabase-local/phase7h1/media-probe.json`. These are short codec probe values. The live browser acceptance uses the production candidate separately.

## Verification

- Initial seal `835144fbc72d522715266f67cd188c2a8dabcbf6fdb79bc925f34384aeed7409` contained 617 source files including all 32 sequence sheets. TypeScript, ESLint and 214 unit tests passed. The isolated Webpack production build completed. The multiple-lockfile tracing warning remains in the log.
- Chromium production tier on the initial seal passed seven cases and failed one. Desktop and phone canvas frames visibly changed in both directions, native desktop scroll and keyboard worked, a blocked first sheet recovered via Retry, reduced motion kept photos available, and JS-disabled native search worked. The role and private Studio bytes cases passed. The six-viewport case found 896 CSS px document width at a 768 px viewport. Flag-off guarded blog smoke passed separately.
- Corrected seal `ddbbf70443992de226900647aa57edbfad237b31982661992baefb65aa763183` passed nine cases and both flag-off cases. All six opening viewports passed and the new reflow case passed at 320 through 1440 CSS px with the independent inspection view. The added Studio image case returned HTTP 409 at quote because the test used an unseeded INR package. The AED retry progressed to image upload and exposed a runner-relative fixture path that did not exist. The test now obtains the approved image from the local route. The original PDF authorization case passed on these seals.
- The next seal passed ten cases, including the real authorized Studio image at both widths. The CRM case confirmed the reassigned member received access denial, then found a compatibility regression in the empty-state wording. Existing saved-filter wording was restored, with a separate message for title searches. This retains the original CRM assertions.
- Seal `ad10532448ac00d89ced09eb7b5b268f0f8f38036a15347cd613b2401d7aae23` passed 11 Chromium production checks in 1.3 minutes, including the exact CRM stale-assignment case, role workspace review, PDF and WebP authorization, public navigation, native search without JavaScript and all affected motion cases. Both flag-off cases passed on the same seal.
- The screenshot review found that desktop scroll left the focused range control displaying its previous position. Final seal `9f24d0ce58548e17eada828385525503b3e6607eb860abce94b8129ee08a144c` synchronizes it with the drawn frame. All four affected transport, motion preference and responsive cases passed in 21 seconds on its production build. The preceding broad and flag-off results cover the other runtime surfaces. Both camera and thumbnail recovery remain in the browser checks.
- The final local gallery at `.supabase-local/phase7h1/review.html` compares the V2 reference, the pre-change application and the verified candidate at 390 × 844 and 1440 × 900. The gallery passed relative file links, image decoding and walkthrough playback with Chromium offline. The case row uses the local before and after captures because the V2 evidence provides the review queue state.
- Hallmark static editorial scan returned 0 FAIL, 0 REFLEX and 0 WARN across the hybrid component and Bay 04 stylesheet. Impeccable's detector returned an empty findings list for the hybrid component. Browser screenshots supplied both visual review passes. Initial tablet and Studio fixture failure evidence is retained under `.supabase-local/phase7fj`.

The original 7H WebGL and Phase 6R gates remain failed. The local experimental WebGL switch requires the Bay 04 preview flag and an additional explicit WebGL flag. Leave both Bay 04 flags off for the incumbent presentation. [7H timing evidence](PHASE_7H.md) · [Phase 6R timing evidence](PHASE_6R.md)
