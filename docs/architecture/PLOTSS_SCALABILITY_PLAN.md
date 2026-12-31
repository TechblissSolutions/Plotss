# Scalability plan

1. Keep current request-time authoritative inventory and bounded result pages. Reuse reference snapshots inside a single request and observe backend query counts before changing caching.
2. Baseline public listing, match, dashboard and admin aggregates with realistic synthetic sizes. Add indexes and cursor pagination only against observed plans and correctness tests. Keep private requirement criteria out of URLs and shared caches.
3. Isolate shared quotas, queues and storage durability at actual multi-worker boundaries. Carry retry, consent, actor checks and leases through each durable workflow.
4. Add new country and category inputs through policies, data partition and activation decisions. Verify distribution and size before splitting the monolith. Separate media transport from synchronous search and explicit activation from initial pages.
