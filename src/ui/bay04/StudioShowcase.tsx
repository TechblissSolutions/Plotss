"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { T } from "@/ui/content";

const studies = [
  { id: "warehouse", name: "Warehouse", description: "Loading bays and industrial frontage" },
  { id: "villa", name: "Villa", description: "Exterior composition and arrival" },
  { id: "apartment", name: "Apartment", description: "Residential elevation and common areas" },
  { id: "commercial", name: "Commercial", description: "Street frontage and building access" },
] as const;

export function StudioShowcase() {
  const [selected, setSelected] = useState(0);
  const [showImage, setShowImage] = useState(false);
  const study = useRef<HTMLElement>(null);
  const active = studies[selected];
  useEffect(() => {
    if (showImage || !study.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setShowImage(true);
    });
    observer.observe(study.current);
    return () => observer.disconnect();
  }, [showImage]);
  // This same-origin reference already ships as a sized WebP.
  // eslint-disable-next-line @next/next/no-img-element
  const image = <img key={active.id} loading={showImage ? "eager" : "lazy"} src={`/tour/studio-${active.id}.webp`} alt={active.description} width={920} height={640} />;
  return <section id="plotss-studio" className="bay04-studio" aria-labelledby="plotss-studio-title">
    <div className="bay04-studio-body">
      <div className="bay04-studio-intro">
        <h2 id="plotss-studio-title"><T k="bay04.studio-title">Plotss Studio</T></h2>
        <p><T k="bay04.studio-detail">Property films, interactive walkthroughs and project mini-sites with versioned client review.</T></p>
        <Link className="bay04-secondary" href="/contact"><T k="bay04.studio-contact">Discuss a Studio project</T></Link>
      </div>
      <div className="bay04-studio-gallery">
        <figure id="studio-study" className="bay04-studio-study" ref={study}>
          <div className="bay04-studio-visual">
            {showImage ? image : <noscript>{image}</noscript>}
          </div>
          <figcaption>{active.name} design study</figcaption>
        </figure>
        <div className="bay04-studio-tabs" role="group" aria-label="Property design studies">
          {studies.map(({ id, name }, index) => <button key={id} type="button"
            aria-controls="studio-study" aria-pressed={selected === index} onClick={() => { setShowImage(true); setSelected(index); }}>
            {name}
          </button>)}
        </div>
      </div>
    </div>
  </section>;
}
