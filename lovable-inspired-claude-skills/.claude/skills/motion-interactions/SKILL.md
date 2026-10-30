---
name: motion-interactions
description: Add tasteful website motion, hover feedback, loading states and transitions with accessible reduced-motion behavior. Use when refining perceived quality and interactions.
---

# Motion & Microinteractions
1. Motion must communicate hierarchy, state change or feedback; never add movement merely for decoration.
2. Prefer CSS transitions and project-installed animation libraries; do not add Framer Motion or other packages by default.
3. Define consistent timings: fast 120-180ms, standard 180-260ms, expressive 260-400ms, adjusted for context.
4. Animate opacity and transform when possible; avoid expensive layout animation and scroll-jank.
5. Respect prefers-reduced-motion: reduce, disabling nonessential motion.
6. Provide hover, focus-visible, active, disabled and loading states for actionable UI; ensure keyboard users receive equivalent feedback.
7. Use restrained entrance animations, avoiding staggered reveals that hide critical content.
8. Validate interaction on touch devices and ensure animations never block form completion or navigation.
