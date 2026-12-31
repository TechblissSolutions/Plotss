import type { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";
import { ContactPage } from "@/ui/pages/StaticPages";

export const generateMetadata = (): Promise<Metadata> =>
  buildMetadata({ path: "/contact", title: "Contact Plotss", description: "Find out how to send a property enquiry, report incorrect listing information or raise a complaint." });

export default function Page() {
  return <ContactPage />;
}
