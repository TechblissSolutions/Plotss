export type ProviderIdentity = Readonly<{
  provider: "supabase" | "clerk";
  issuer: string;
  subject: string;
}>;

declare const accountIdBrand: unique symbol;

export type AccountId = string & { readonly [accountIdBrand]: true };

export type AccountLink = Readonly<{
  identity: ProviderIdentity;
  accountId: string;
  /** Both the identity link and the Plotss account must be active. */
  active: boolean;
}>;

export type AccountResolution =
  | { status: "linked"; accountId: AccountId }
  | { status: "unlinked" | "ambiguous" | "inactive" | "invalid" };

export function normalizeUuid(value: unknown): string | null {
  if (typeof value !== "string" || value.length !== 36 ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)) {
    return null;
  }

  return value.toLowerCase();
}

/** Evaluate rows from a trusted lookup by the complete provider identity. */
export function resolveAccountLink(
  identity: ProviderIdentity,
  links: readonly AccountLink[],
): AccountResolution {
  if (links.length === 0) return { status: "unlinked" };
  if (links.length > 1) return { status: "ambiguous" };

  const [link] = links;
  const accountId = normalizeUuid(link.accountId);
  if (!accountId || link.identity.provider !== identity.provider ||
      link.identity.issuer !== identity.issuer || link.identity.subject !== identity.subject) {
    return { status: "invalid" };
  }
  if (link.active !== true) return { status: "inactive" };

  return { status: "linked", accountId: accountId as AccountId };
}
