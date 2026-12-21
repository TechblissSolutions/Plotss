import "server-only";

import { auth } from "@clerk/nextjs/server";
import { headers } from "next/headers";
import { readClerkIdentity } from "../../src/lib/identity/providers";
import { allowsClerkCheck } from "./config.mjs";

export async function devCheckAllowed() {
  return allowsClerkCheck((await headers()).get("host"));
}

export async function getDevClerkIdentity(issuer: string) {
  return readClerkIdentity({ enabled: true, issuer }, () => auth({
    acceptsToken: "session_token",
    treatPendingAsSignedOut: true,
  }));
}
