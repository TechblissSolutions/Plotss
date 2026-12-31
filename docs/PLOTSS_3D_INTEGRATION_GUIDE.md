# Plotss media and Blender integration guide

## Current application

`src/ui/inspection/SiteInspection.tsx` renders the existing static view. Opening the panel lazy-loads `InspectionPanel`. Explicit model action selects the illustrative or realistic renderer. Keyboard interaction and static measurements are independent of WebGL. Renderer lifecycle is owned by the panel and the existing `dispose` callbacks. Phase 6 still records an unresolved realistic timing gate. Final video, Blender exports and visual integration are pending.

## Asset handoff contract

| Field | Requirement |
| --- | --- |
| Identity and scope | Associate an immutable asset ID, version, project or public property scope, license reference and source with each rendition. Private previews require authorization and expiring access, not a public filesystem ID. |
| Renditions | GLB or glTF, MP4 and WebM, AVIF and WebP, equirectangular image for 360 and versioned floor-plan renditions. Record MIME, bytes, dimensions, quality, content identifier and versioned CDN-relative path. Treat glTF external dependencies as separately reviewed assets. |
| Fallback | Responsive static poster and meaningful alternative text. Provide a static floor plan/list of facts alongside model and video controls. Video needs captions or transcript when it communicates facts. |
| Model convention | Document axis, origin, units, coordinate basis, camera target and direction. A hotspot has a stable ID, location, label, measurement unit/value, source and whether it is verified or illustrative. |
| Activation | Ship no model or full video request on homepage or search boot. Check capabilities and motion preference at opt-in, keep controls keyboard-operable, use low quality or the static view on constrained devices. |
| Lifecycle | Cancel pending loads on close or replacement. Dispose geometry, material, textures, workers, renderer, object URLs, listeners and frames. Recover from lost context or decode errors via the poster and a deliberate retry. |
| Handoff | Version and serve immutable rights-cleared public paths. Keep draft, client and document uploads separately authorized. Redact raw source paths, signed links and user data in evidence. |

Phase 18 validates manifest, bytes, decode and lifecycle with lightweight synthetic assets. The existing 3D mode is a separate user action, and the final Blender work remains externally owned. Keep staged asset and scan/delivery findings out of production readiness until confirmed.
