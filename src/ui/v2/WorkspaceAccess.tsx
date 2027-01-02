import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ROLES } from "../client-review/review-data";

const titles = { admin: "Super Admin", agency: "Agency", owner: "Owner", broker: "Broker",
  buyer: "Buyer", studio: "Studio client", developer: "Developer" };

export function WorkspaceAccess({ register = false }: { register?: boolean }) {
  return <main className="access-preview">
    <section>
      <small>Plotss / Workspace preview</small>
      <h1>{register ? "Explore your options" : "Choose a workspace"}</h1>
      <p>{register ? "Account creation" : "Sign-in"} is disabled for this demo. Explore each role with sample data.</p>
    </section>
    <nav aria-label="Sample workspaces">
      {[...ROLES.slice(1), ROLES[0]].map((role, i) => <Link href={'/review/' + role} key={role}>
        <small>0{i+1}</small>{titles[role]}<ArrowUpRight size={19} aria-hidden />
      </Link>)}
    </nav>
  </main>;
}
