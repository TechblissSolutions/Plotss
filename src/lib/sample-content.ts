import "server-only";
import { visualReviewOrigin } from "./visual-review";

export function sampleContentAllowed() {
  return process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test" || Boolean(visualReviewOrigin());
}
