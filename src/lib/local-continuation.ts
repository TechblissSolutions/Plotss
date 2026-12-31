export const agencyContextMarker = "plotss_workspace_version";

export function workspaceEnabled() {
  const port = process.env.PLOTSS_CONTINUATION_FRESH === "1" ? 55731 : 55831;
  return process.env.PLOTSS_LOCAL_CONTINUATION === "1" &&
    process.env.NEXT_PUBLIC_SUPABASE_URL === `http://127.0.0.1:${port}`;
}
