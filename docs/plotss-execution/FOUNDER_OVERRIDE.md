IMPORTANT FOUNDER INSTRUCTION — EXECUTION OVERRIDE

Read the following files completely:

1. PLOTSS_MASTER_PROMPT.md
2. PLOTSS_PHASE_PROMPTS.md

Apply the following updated execution instructions.

==================================================
1. TEMPORARILY SKIP DESIGN PHASES
==================================================

Temporarily defer all Phase 7 tasks:

- Phase 7A
- Phase 7B
- Phase 7C
- Phase 7D
- Phase 7E

Mark them as DEFERRED — EXTERNAL DESIGN IN PROGRESS.

The premium UI/UX is currently being developed
independently in Lovable.

The cinematic assets and 3D models are currently
being developed independently using Claude and Blender.

Do not redesign the existing frontend.

Do not change approved visual layouts, branding,
typography, animations or design tokens.

Do not integrate unfinished external design assets.

Continue backend, architecture, functionality,
performance and infrastructure work independently.

Where a later phase depends on Phase 7 only for its
visual presentation, implement and verify its independent
business logic, APIs, database contracts and tests.

Keep final visual integration pending.

==================================================
2. START DIRECTLY WITH PHASE 8A
==================================================

Begin immediately with Phase 8A — Global Architecture
Audit and Codebase Optimization.

Previously completed phases should be reconciled
against available evidence.

Do not unnecessarily rebuild working functionality
or repeat unrelated historical tasks.

Phase 8A is the first implementation priority.

==================================================
3. COMPLETE CODEBASE ARCHITECTURE AUDIT
==================================================

Inspect the entire existing repository, including:

- Application architecture
- Directory structure
- Next.js routing
- React components
- Server components
- Client components
- API routes
- Server actions
- Authentication
- Authorization
- Database architecture
- Supabase integration
- Clerk integration
- RLS policies
- Database migrations
- Storage
- Middleware and proxy
- State management
- Data fetching
- Business logic
- Validation
- Error handling
- Testing infrastructure
- Configuration
- Environment management
- Dependencies
- Scripts
- Documentation
- Deployment configuration

Identify:

- Duplicate implementation.
- Dead code.
- Unused components.
- Redundant dependencies.
- Unnecessary abstractions.
- Oversized files.
- Circular dependencies.
- Excessive client-side JavaScript.
- Repeated database queries.
- N+1 data fetching.
- Hardcoded business rules.
- Country-specific assumptions.
- Poor separation of concerns.
- Inconsistent naming.
- Type safety issues.
- Missing reusable utilities.
- Rendering bottlenecks.
- Performance regressions.
- Maintainability problems.
- Technical debt.

Generate an evidence-based architecture report before
performing substantial refactoring.

==================================================
4. OPTIMIZE THE CODEBASE STRUCTURE
==================================================

After the audit, implement incremental architecture
improvements without unnecessary approval pauses.

Prefer a maintainable modular monolith architecture.

Evaluate the following directory structure as a
reference, adapting it to the existing repository.

src/
  app/
  components/
    ui/
    shared/
  modules/
    auth/
    users/
    organizations/
    marketplace/
    properties/
    matching/
    enquiries/
    visits/
    verification/
    studio/
    crm/
    billing/
    notifications/
    advertising/
    analytics/
    media/
    administration/
  lib/
  config/
  hooks/
  types/
  validation/
  localization/
  infrastructure/

Do not blindly restructure the entire repository.

Only introduce modules when justified by actual
business functionality.

Keep Next.js routing conventions intact.

Separate:

- Presentation components.
- Business rules.
- Database access.
- External integrations.
- Validation schemas.
- Authorization policies.
- Shared utilities.
- Application configuration.

Avoid creating unnecessary empty directories,
placeholder services or speculative abstractions.

Use consistent naming conventions.

Establish clear module boundaries.

Preserve backward compatibility wherever practical.

Add automated architectural boundary checks where useful.

==================================================
5. PREPARE FOR LOVABLE FRONTEND INTEGRATION
==================================================

The future frontend will be designed separately.

Prepare the application so that new visual components
can be integrated without rewriting business logic.

Ensure:

- Business logic is independent of visual components.
- Property calculations are reusable.
- Authorization remains server-enforced.
- Forms have reusable validation contracts.
- Data-access functions are clearly separated.
- Dashboard data contracts are typed.
- Component props are predictable.
- API responses are consistent.
- Loading, error and empty states are documented.
- Existing authentication flows remain functional.

Create:

docs/PLOTSS_FRONTEND_INTEGRATION_GUIDE.md

Include:

- Route inventory.
- Existing page mapping.
- Data contracts.
- Property types.
- User roles.
- Permissions.
- Server actions.
- Required component interfaces.
- Form submission contracts.
- Dashboard data requirements.
- Authentication integration.
- Lovable-to-Next.js migration strategy.

Do not replace the existing application with a
Lovable-generated project.

==================================================
6. PREPARE FOR CLAUDE AND BLENDER INTEGRATION
==================================================

Create a reusable media integration contract for:

- GLB models.
- glTF assets.
- Cinematic videos.
- WebM and MP4.
- AVIF and WebP images.
- 360-degree experiences.
- Floor plans.
- Camera positions.
- Measurement hotspots.
- Interactive model metadata.
- Multiple quality levels.

Ensure support for:

- Lazy loading.
- Device capability detection.
- Mobile fallbacks.
- Asset versioning.
- CDN-compatible paths.
- Explicit 3D activation.
- Resource cleanup.
- Reduced motion.
- Static image fallback.

Do not load heavy 3D assets during initial homepage
or marketplace search rendering.

Create:

docs/PLOTSS_3D_INTEGRATION_GUIDE.md

Do not wait for the final Blender models.
Use lightweight synthetic test fixtures.

==================================================
7. GLOBAL ARCHITECTURE IMPLEMENTATION
==================================================

Continue Phase 8A, 8B and 8C.

Prepare Plotss for international expansion.

First commercial target: Dubai, UAE.
Second: USA.
Third: India.

Implement extensible architecture for:

- Multiple countries.
- Multiple currencies.
- Multiple languages.
- Arabic RTL readiness.
- Time zones.
- Measurement units.
- Regional price formats.
- Country-specific configurations.
- Country-specific feature activation.
- Dynamic property categories.
- Dynamic property attributes.
- Category-specific validations.
- Category-specific matching rules.
- Category-specific enquiry questions.

Marketplace currently focuses on industrial properties.

Future support must accommodate residential, commercial,
retail, agricultural and other real estate categories.

Plotss Studio supports all property categories.

Preserve existing India-specific functionality while
removing unnecessary hardcoded assumptions.

==================================================
8. CODE QUALITY AND OPTIMIZATION
==================================================

Review and apply the relevant guidance from:

https://github.com/DietrichGebert/ponytail

Prioritize:

- Simple and readable code.
- Maintainability.
- Reusable business logic.
- Minimal dependencies.
- TypeScript correctness.
- Native platform capabilities.
- Measurable performance improvements.

Avoid unnecessary microservices, excessive design
patterns and premature infrastructure complexity.

Do not remove dependencies without verifying their usage.

Do not perform destructive cleanup.

Do not delete historical migrations.

Do not modify unrelated founder files.

Do not introduce breaking database changes.

For meaningful performance improvements, provide
before-and-after measurements.

==================================================
9. AUTOMATIC PHASE EXECUTION
==================================================

After completing Phase 8A and its architecture
optimization work, automatically continue through
all eligible remaining phases.

Priority order:

8A — Architecture audit and codebase optimization
8B — Regional configuration and property taxonomy
8C — Feature management
9A — Authentication infrastructure
10A — Studio business contracts and demo data
10B — Studio project management
10C — Mini-site engine
11 — Billing and subscriptions
12 — Advanced CRM
13 — Communication and notifications
14 — AI-assisted functionality
15 — Maps and location intelligence
16 — Advertising infrastructure
17 — SEO and localization
18 — Media and 3D infrastructure
19A — Production engineering preparation
20 — Mobile architecture preparation
21A — Dubai commercial pilot preparation

Respect real technical dependencies.

Split presentation-dependent work from independent
backend work.

Mark incomplete visual work as DESIGN INTEGRATION PENDING.

Do not mark an entire phase PASS if required visual
or external checks remain incomplete.

Maintain separate backend, frontend, integration and
release readiness statuses.

Continue eligible independent work automatically.

==================================================
10. MANDATORY VERIFICATION AFTER EACH PHASE
==================================================

For each applicable phase:

1. Read its requirements.
2. Inspect existing functionality.
3. Implement required changes.
4. Run TypeScript checks.
5. Run lint.
6. Run relevant unit tests.
7. Run integration tests.
8. Verify database migrations where applicable.
9. Verify permissions and tenant isolation.
10. Run browser regression tests where applicable.
11. Run production-mode build checks.
12. Review the actual changes.
13. Fix discovered regressions.
14. Generate the phase report.
15. Update the master roadmap.
16. Automatically start the next eligible phase.

Do not ask for routine approval between phases.

Do not stop after preparing a report.

Do not mark skipped tests as passed.

Do not weaken existing tests to achieve passing results.

==================================================
11. REQUIRED ARCHITECTURE DOCUMENTATION
==================================================

Create and maintain the following documents:

docs/architecture/
  PLOTSS_SYSTEM_ARCHITECTURE.md
  PLOTSS_CODEBASE_AUDIT.md
  PLOTSS_REFACTOR_LOG.md
  PLOTSS_MODULE_BOUNDARIES.md
  PLOTSS_DATABASE_ARCHITECTURE.md
  PLOTSS_API_CONTRACTS.md
  PLOTSS_GLOBAL_EXPANSION.md
  PLOTSS_PROPERTY_TAXONOMY.md
  PLOTSS_TECHNICAL_DEBT.md
  PLOTSS_PERFORMANCE_BASELINE.md
  PLOTSS_SCALABILITY_PLAN.md

Include Mermaid diagrams where useful.

Document actual implementation rather than imagined
future functionality.

Keep architecture decisions and trade-offs documented.

==================================================
12. AUTONOMY AND SAFETY
==================================================

You have approval to perform reversible local
implementation, refactoring, testing and documentation.

Do not repeatedly ask for confirmation.

If a phase is blocked, document the exact blocker
and continue unrelated eligible work.

Maintain all original master prompt safety boundaries.

No production deployment.
No remote database modifications.
No Git push.
No paid external services.
No live customer messages.
No real payment processing.
No destructive data operations.
No modification of production credentials.

Preserve all existing uncommitted changes.

Maintain a recoverable checkpoint before substantial
refactoring.

==================================================
13. PERSISTENT EXECUTION
==================================================

Save this founder instruction inside the repository's
execution documentation as:

docs/plotss-execution/FOUNDER_OVERRIDE.md

Update the execution state so future sessions know:

- Phase 7 is deferred.
- Lovable handles independent UI exploration.
- Claude handles Blender assets.
- Codex handles architecture and functionality.
- Phase 8A is the immediate priority.
- Automatic progression remains enabled.

Continue until all authorized and technically eligible
local tasks are complete or genuinely blocked.

Maintain resume instructions for future sessions.

START NOW WITH PHASE 8A.

Do not stop after writing an implementation plan.