# Optional intake gateway

Disabled by default. Nothing here deploys or provisions infrastructure. From the repository root with Node 22+ run `node worker/test.mjs` for a loopback contract test with a stub. It uses no external model.

## Before enabling

Obtain approval for an actual provider, model, cost limits, client data residency, minors, retention, training restrictions, logging and incident escalation. Do not infer these terms. The browser redacts common contact patterns, but text can still contain identifying details. Do not use real client data in this demo. No key belongs in Git, Pages, client configuration or logs.

Use a controlled server behind TLS. The same-origin reverse proxy must serve the static site and forward only POST /read to the Node service on loopback. GitHub Pages alone cannot run the gateway. Keep the CSP restricted to self. For a separate host, add only that approved HTTPS origin to connect-src and set the exact HTTPS endpoint below. Do not use wildcards.

Set server-only environment variables MODEL_KEY (secret manager), MODEL_URL (trusted HTTPS chat-completions-compatible endpoint), MODEL_NAME and ALLOWED_ORIGINS (comma-separated exact browser origins, no paths). PORT defaults to 8787. Start with `node worker/server.mjs`. Disable request-body logging at every layer. Block oversized requests before the proxy. Do not forward untrusted client IP headers. Apply edge limits per client.

After approval replace only the null value in navigator/config.js with an object containing endpoint (e.g. "/read"), provider (including model name), retention and training. Each of the latter two is an object with en and es strings giving verified terms. Check About and inspect network traffic with test profiles before release. Restore null to disable.

The browser gates to eight requests per session, after local parsing, excluding known minors. Age is optional and may be unknown. The gateway accepts up to 2,048 bytes and 280 characters, limits a socket address to six attempts per minute and the process to 100 calls per UTC day, limits model output to 64 tokens, and cancels after eight seconds. Counters are in memory and reset at restart. Behind a reverse proxy the socket limit may cover all clients. Before production use shared atomic counters, enforced spending limits, explicit consent and authenticated access where needed. Origin checks are not authentication.

The model returns only an array of allowed intake codes inside a codes object. Invalid replies and provider errors fall back to chips. No user-facing prose or plan data comes from this endpoint.
