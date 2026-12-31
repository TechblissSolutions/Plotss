const { readFileSync } = process.getBuiltinModule("node:fs");

const state = process.env.PLOTSS_PHASE31_FAULT_STATE;
const origin = process.env.PLOTSS_CONTINUATION_FRESH === "1" ? "http://127.0.0.1:55731"
  : process.env.PLOTSS_LOCAL_CONTINUATION === "1" ? "http://127.0.0.1:55831"
  : process.env.PLOTSS_PHASE8_LOCAL === "1" ? "http://127.0.0.1:55931"
  : process.env.PLOTSS_PHASE6_LOCAL === "1" ? "http://127.0.0.1:56031" : "http://127.0.0.1:56131";
if (state) {
  const fetchFromNetwork = globalThis.fetch;
  globalThis.fetch = (input, options) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const method = options?.method ?? (input instanceof Request ? input.method : "GET");
    if (url.origin === origin && url.pathname.startsWith("/rest/v1/")) {
      const mode = readFileSync(state, "utf8").trim();
      const search = mode === "fail" && url.pathname === "/rest/v1/rpc/marketplace_search" && method === "POST";
      const count = mode === "counts" && url.pathname === "/rest/v1/rpc/marketplace_listings" && method === "GET" &&
        url.searchParams.get("select") === "id" && new Headers(options?.headers).get("prefer")?.includes("count=exact");
      const editorial = mode === "editorial" && url.pathname === "/rest/v1/blog_posts" && method === "GET";
      if (search || count || editorial) {
        console.info(`[local recovery fixture] ${url.pathname} rejected with test code 22023`);
        return Promise.resolve(Response.json({ code: "22023", message: "Synthetic marketplace read failure" }, { status: 400 }));
      }
    }
    return fetchFromNetwork(input, options);
  };
}
