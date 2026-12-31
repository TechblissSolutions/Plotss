import Image from "next/image";
import { Shell } from "@/ui/dashboards/Shell";
import type { StoredStudioSite } from "@/modules/studio/mini-sites";

export function SiteContent({ site, sub, assetUrl, enquiry }: {
  site: StoredStudioSite;
  sub: string;
  assetUrl: (revision: number) => string;
  enquiry?: React.ReactNode;
}) {
  return <Shell title={typeof site.content.brand === "string" ? site.content.brand : "Studio property site"} sub={sub}>
    <div className="mx-auto max-w-4xl space-y-5">
      {site.content.sections.map((section, index) => {
        const url = section.assetRevision && !section.fallback ? assetUrl(section.assetRevision) : null;
        return <section key={index} className="rounded-xl border border-line bg-white p-4 sm:p-6" aria-labelledby={`studio-section-${index}`}>
          <h2 id={`studio-section-${index}`} className="text-lg font-semibold">{section.label}</h2>
          {typeof section.text === "string" && section.text && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-stone">{section.text}</p>}
          {section.kind === "specifications" && <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            {site.content.specs.map((spec, n) => <div key={n}>
              <dt className="text-sm font-semibold">{typeof spec.label === "string" && spec.label}</dt>
              <dd className="break-words text-sm text-stone">{typeof spec.value === "string" && spec.value}</dd>
            </div>)}
          </dl>}
          {url && section.assetType && ["jpg", "png", "webp"].includes(section.assetType) &&
            <Image src={url} alt={section.label} width={960} height={640} unoptimized className="mt-3 h-auto max-h-120 w-full object-contain" />}
          {url && section.assetType && ["mp4", "webm"].includes(section.assetType) &&
            <video className="mt-3 w-full" aria-label={section.label} controls playsInline preload="none" src={url} />}
          {url && <a href={url} download className="market-link mt-3 inline-block text-sm">Download {section.label}</a>}
          {section.fallback && <p className="mt-2 text-sm text-stone">Media unavailable. The property details remain available here.</p>}
          {section.kind === "enquiry" && enquiry}
        </section>;
      })}
    </div>
  </Shell>;
}
