import { ArrowRight } from "lucide-react";
import { T } from "../content";
import { bay04WebGLPreview } from "@/lib/bay04-preview";
import { HybridTour } from "./HybridTour";
import "./bay04.css";

const headline = "Find space for what’s next.";
const subtitle = "Warehouses and industrial plots across Delhi NCR.";

export async function Bay04Hero({ title = headline, description = subtitle, approved = false }: { title?: string; description?: string; approved?: boolean }) {
  const copy = <>
    <p className="bay04-eyebrow"><T k="bay04.region">Delhi NCR · Industrial real estate</T></p>
    <h1>{title === headline ? <>Find space for <em>what’s next.</em></> : title}</h1>
    <p>{description}</p>
    <p className="bay04-hero-detail"><T k="bay04.hero-details">Compare loading access, usable area and monthly costs before a visit.</T></p>
    <div className="bay04-actions">
      <a className="bay04-primary" href="/search"><T k="bay04.explore">Explore properties</T> <ArrowRight size={17} aria-hidden /></a>
      <a className="bay04-secondary" href="/match"><T k="bay04.find-my-match">Find my match</T></a>
    </div>
  </>;
  if (!approved && bay04WebGLPreview()) {
    const { BayTour } = await import("./Tour");
    return <BayTour>{copy}</BayTour>;
  }
  return <HybridTour approved={approved}>{copy}</HybridTour>;
}
