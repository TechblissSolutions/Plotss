---
name: design-system
description: Create or refine a project-specific design system, components and styling tokens. Use when standardizing colors, fonts, spacing, cards, forms, buttons and UI consistency.
---

# Project Design System
1. Inventory existing UI libraries, CSS files, tokens, font configuration, component variants and branding. Do not replace libraries without justification.
2. Create or refine semantic tokens for background, surface, foreground, muted, primary, secondary, accent, destructive, border, focus, and shadow. Support themes only if project already needs them.
3. Build typography rules (display, h1-h4, body, small), spacing increments, containers, breakpoints, radius, elevation and motion durations.
4. Consolidate components (Button, Input, Select, Textarea, Card, Badge, Dialog, Navbar, Footer), using existing shadcn/ui and Radix where installed; these are options, not mandatory dependencies.
5. Every reusable component needs variants, states (hover, focus, disabled, loading, error), and accessibility support.
6. Replace magic values only when safe. Prefer incremental migration over wholesale CSS replacement.
7. Document tokens and usage with concrete project-specific examples; avoid duplicated component systems.
8. Ensure colors meet WCAG contrast targets (normal text 4.5:1, large text 3:1, subject to applicable exceptions).
## Deliverables
Tokens, reusable component patterns, documentation of variants, and a list of migrated pages.
