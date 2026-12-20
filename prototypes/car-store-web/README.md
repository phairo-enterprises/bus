# Standalone Car Store — source review

The existing merchant module remains inside MAX's command board. New customer QR addresses target /car-store/?store=<id>; old incoming ?store links remain compatible. The standalone consumer UI uses the same same-origin Car Store Worker for catalog, photo, and order/pickup requests. It never loads MAX, owner credentials or customer login/payment. The separate pinned guest demo stays out of this change.

After the architect's line audit: install dependencies and build here, stage the dist contents under the origin's /car-store/ path, confirm the existing Worker is actually available on that origin before switching new QR addresses, and let the release owner regenerate any release manifest. The former local service implementation does not establish a production deployment. Do not deploy the QR change by itself.

Review path after approval: open the store in MAX and use its generated customer link in a plain standalone browser. Submit one order or pickup; confirm the exact returned request reference in the corresponding MAX merchant inbox. Retry an uncertain request with the same ID and payload. Confirm the shopper page does not expose owner actions. No validation has been run on this source draft.

The separate unlinked 2D billboard hub, approved camera asset, and other products are not included in this slice.
