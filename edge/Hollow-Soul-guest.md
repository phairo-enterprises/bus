# Hollow Soul public guest route

The separate Worker in `edge/hollow-soul.wrangler.jsonc` handles only
`https://backupstrats.com/guest/*`. Its upstream is the HTTPS front door of
the isolated Hollow Soul guest adapter serving the current campaign. The
adapter must serve the guest entry and its browser dependencies under
`/guest/` and accept requests made from the public origin. The native host
remains responsible for each visitor’s process, save storage and admission.

The deployment takes two Worker variables from that adapter’s configuration:

- `HOLLOW_SOUL_ORIGIN` is its HTTPS origin, without a path.
- `HOLLOW_SOUL_COOKIE` is the adapter’s actual first-party session cookie name.

Use the guest-only origin, never a PC operator or shared-viewer endpoint.
Keep the variables with the Worker deployment. Once the correct origin is
running and reachable, deploy the separate configuration with both variables,
for example in a shell where they have already been set:

    wrangler deploy --config edge/hollow-soul.wrangler.jsonc --var "HOLLOW_SOUL_ORIGIN:$HOLLOW_SOUL_ORIGIN" --var "HOLLOW_SOUL_COOKIE:$HOLLOW_SOUL_COOKIE"

A readiness request goes to the real adapter as HEAD and succeeds only if
the adapter supplies `X-Hollow-Soul-Entry: isolated-guest-v1`. A missing
origin, an unmarked response or an upstream failure leaves the title closed.
The proxy preserves guest HTTP bodies and passes WebSocket upgrades to
the adapter. Its fixture covers readiness, cookies, two visitors and redirects.
The fixture does not run the native game or exercise a live WebSocket.
