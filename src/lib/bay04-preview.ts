import "server-only";
import { workspaceEnabled } from "@/lib/local-continuation";
import { visualReviewOrigin } from "@/lib/visual-review";

export function bay04Preview() {
  return process.env.PLOTSS_PHASE7_BAY04 === "1" && workspaceEnabled();
}

export function bay04Presentation() {
  return bay04Preview() || Boolean(visualReviewOrigin());
}

export function bay04WebGLPreview() {
  return bay04Preview() && process.env.PLOTSS_PHASE7_BAY04_WEBGL === "1";
}

export function adminHome() {
  return bay04Presentation() ? "/admin/verification" : "/admin";
}
