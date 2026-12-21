import { ClerkProvider, SignIn, SignOutButton } from "@clerk/nextjs";
import { notFound } from "next/navigation";
import { clerkCheckPath, getClerkCheckConfig } from "../../../config.mjs";
import { devCheckAllowed, getDevClerkIdentity } from "../../../session";

export default async function ClerkCheckPage() {
  if (!await devCheckAllowed()) notFound();

  const config = getClerkCheckConfig();
  if (!config) {
    return (
      <main>
        <h1>Clerk development setup required</h1>
        <p>Set NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY and PLOTSS_CLERK_ISSUER for the same approved development instance, then restart the check.</p>
      </main>
    );
  }

  const identity = await getDevClerkIdentity(config.issuer);
  return (
    <ClerkProvider publishableKey={config.publishableKey} signInUrl={clerkCheckPath} afterSignOutUrl={clerkCheckPath}>
      <main>
        <h1>Plotss Clerk development check</h1>
        {identity ? (
          <>
            <p>Clerk signed in, Plotss account not linked.</p>
            <p>No Plotss roles or private data are available in this check.</p>
            <p><a href={`${clerkCheckPath}/session`}>Check server session</a></p>
            <SignOutButton redirectUrl={clerkCheckPath}><button type="button">Sign out</button></SignOutButton>
          </>
        ) : (
          <SignIn routing="hash" withSignUp={false} forceRedirectUrl={clerkCheckPath} />
        )}
      </main>
    </ClerkProvider>
  );
}
