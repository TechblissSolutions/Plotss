import type { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";
import { FaqPage } from "@/ui/pages/StaticPages";

export const generateMetadata = (): Promise<Metadata> =>
  buildMetadata({ path: "/faq", title: "Industrial property FAQs", description: "Answers about warehouse rent, billed and usable area, truck access, evidence review and availability in Delhi NCR." });

export default function Page() {
  return <FaqPage />;
}
