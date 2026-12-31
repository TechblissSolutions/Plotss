# Phase 14 | Deterministic assistance

**Local assistance backend verified. Editor integration pending.** Existing deterministic search now recognizes a warehouse as the Warehousing category. The local proposal and follow-up contracts separate editable suggestions, source-labelled observations, missing charges and required confirmation. Tests cover square feet, square metres, exact decimal inputs and an AED budget whose billing terms need review. Conflicting areas are left for the user to resolve. The proposal omits the original text and the editors and sending workflows remain separate. Presentation of richer suggestions remains pending approved visual integration, and provider-assisted Studio work remains disabled. [Tests](../../../tests/local-assistance.test.ts)

## Continuation

The continuation exposes an authenticated buyer proposal API at /api/match/assistance. It bounds the input, returns editable structured criteria and leaves saving to the existing confirmed requirement writer. Richer editor integration remains pending.

The founder continuation wires the API into the local requirement editor. It reviews concrete field differences, distinguishes billed and usable area, omits contact details and warns about missing compulsory charges. Existing criteria stay intact. Apply modifies the editor only, discard keeps the current values, and the original preview and explicit save are still required. The 63-migration browser candidate exercised both discard and apply with a preserved manually entered usable area. [Deterministic and safety assertions](../../../tests/local-assistance.test.ts)

The 66-migration production-mode Chromium case confirmed both paths and persisted the buyer's edited criteria only after explicit save. The narrow test uses the ordinary buyer session and the real match requirement API.
