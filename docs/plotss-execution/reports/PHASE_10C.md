# Phase 10C | Versioned Studio mini-sites

**Durable mini-site API implemented. Rendered template and dashboard integration remain open.** Studio project members can read an authorized current draft, and clients can simulate publishing an approved delivery, unpublish or restore a prior version. The database stores the slug, inactive domain, versioned brand, theme, media references, property specifications, local enquiries and deduplicated view events. Tenant access is checked using the same project relationship on every read and write.

Media links refer to stored project asset revisions. The read contract marks missing media for fallback, and the API supplies a noindex response with private no-store caching. Project types include warehouse, villa, apartment, office and industrial land. The engine needs approved application templates and interaction design before visually rendering those kinds. Publication and domain mapping remain local simulations. [Requirements and dashboard states](../../architecture/PLOTSS_DASHBOARD_INTEGRATION_MATRIX.md) · [Migration scope](../continuation-migrations.md)

## Post-8 founder continuation

The owned local workspace now has a Studio sites index and rendered property pages. The draft route requires exact project and revision access through a 30-minute per-account grant. Visitors see only the approved local publication projection. The asset route excludes prior unapproved files, avoids public Storage URLs and serves downloads from the matching revision. An ordinary signed-in actor can record a local enquiry without contacting an external recipient.

The 63-version candidate passed the Studio browser flow with publication, exact file bytes, private preview opening and revocation, stale revision, an ordinary actor's enquiry and publication rollback. The first SQL revocation and browser enquiry exposed distinct ambiguous PL/pgSQL references. Forward migrations retained both original files and corrected the two routines. The mobile capture was visually inspected at 390 CSS pixels. Expiry and unavailable media were verified with real SQL data. This feature reuses the existing Shell, tokens and native controls. The Lovable workspace and external publishing remain deferred.

The 66-migration build repeated the approved publication and private-byte checks. After the browser suite stopped its server, a separate production application process read the same stored Studio project and opened its published property page in 7.8 seconds. The owning database was retained between starts.
