# Hollow Soul public guest route

The separate Worker in `edge/hollow-soul.wrangler.jsonc` handles only
`https://backupstrats.com/guest/*`. Its upstream is the HTTPS front door of
the isolated Hollow Soul guest adapter serving the current campaign. The
adapter must serve the guest entry and its browser dependencies under
`/guest/` and accept requests made from the public origin. The native host
remains responsible for each visitor’s process, save storage and admission.

The Worker uses two production settings from the running adapter.

- `HOLLOW_SOUL_ORIGIN` is the guest-only HTTPS origin, without a path. Store it as a Worker secret. A temporary tunnel gets a new hostname if the Windows connector restarts. Update this setting on the existing Worker after the replacement connector is ready.
- `HOLLOW_SOUL_COOKIE` is the session cookie name. The adapter supplies its value to each browser during admission.

In Cloudflare, open the `backupstrats-hollow-soul-guest` Worker and use Settings to edit the production variables. In Domains, bind `https://backupstrats.com/guest/*` in the `backupstrats.com` zone. The apex must be proxied for this route to run. A GitHub Pages 404 on the public guest URL while the adapter is reachable is a reason to check both the route binding and the apex DNS proxy status.

A readiness request goes to the real adapter as HEAD and succeeds only if
the adapter supplies `X-Hollow-Soul-Entry: isolated-guest-v1`. A missing
origin, an unmarked response or an upstream failure leaves the title closed.
The proxy preserves guest HTTP bodies and passes WebSocket upgrades to
the adapter. Its fixture covers readiness, cookies, two visitors and redirects.
The fixture does not run the native game or exercise a live WebSocket.
