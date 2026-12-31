# Technical debt

- Verify the 44564995 incident against an exact request and deployment before closure. Owner: release engineering.
- Resolve 6R p95 and physical-device fallbacks before enabling Realistic. Owner: media engineering.
- Validate distributed quotas and private draft storage separately from safe re-entry. Owner: platform engineering.
- Repeat protected staging auth, mail and recovery checks when specifically approved. Owner: release and identity engineering.
- Retest the lint stack on a supported ESLint release once the import rules' peer dependency is compatible. [Dependency review](../plotss-execution/reports/PHASE_19A.md)
- Phase candidate-only debt: legacy typology labels, loose listing projections, read fan-out and large client shells. Owner: marketplace engineering. [Ranked audit](PLOTSS_CODEBASE_AUDIT.md)
