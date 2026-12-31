const destinations = ["/onboarding", "/dashboard/buyer", "/dashboard/seller", "/dashboard/broker", "/admin"] as const;

export function verifiedCallbackDestination(requested: string | null, exchangedCode: boolean) {
  if (requested === "/reset-password") return exchangedCode ? requested : undefined;
  return destinations.find((path) => path === requested);
}
