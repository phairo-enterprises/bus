# MAX — Shared bot traversal macros

Architect design, December 22, 2026. Specification only; no implementation or tuning constants are approved by this record.

## Cabinet attract mode

Each arcade cabinet displays a real game being played by a bot, not a canned attract demo. Follow an existing bot if one is playing. If no bot is playing that game, start a real local game with a bot. The bot plays under the actual rules using the shared character movement component. Nested QWERTY remains the sole player input interface.

## Distributed pathing knowledge

- A bot submits discovered thoughts/route macros to the server. Other bots subscribe to the useful information; without another bot subscribing, the server does not accept the subscription. Competing bots can nevertheless help each other think by sharing discoveries.
- Bot intelligence belongs to the map. Frequently used areas retain bot data permanently when use is sufficient; as bots traverse the area, that local knowledge is updated and improved. No numerical promotion threshold or retention period has been specified.
- Store documented traversal lines as replayable input macros rather than a separate movement simulation. A macro represents actual inputs to the character movement component, including the execution timing and direction. Do not introduce a second movement authority.
- Bots may discover their own lines, refine angles and input combinations over repeated attempts, and reuse a shared line discovered by another bot.
- A human assisting a bot can find a line, submit its macro to the server, and make that macro available for bots to use automatically. Bots and human assistance share the same game rules.

## Gravy Guy route selection

- Build speed through repeated jumps and use dive/air movement to reach the destination rapidly. Prefer speed-building lines where the distance warrants it; account for diminishing returns on shorter routes.
- Where a line links the current area to a destination, an optimally executed launch can traverse it in one jump. Macros let bots reproduce precise timing reliably.
- Candidate discovery starts with edges facing the desired destination; air control also allows a jump initially pointed away from the destination to curve toward it. Neither exact angles nor timing constants are invented here.
- The challenge is tight execution and knowing where to go, not merely finding a path along connected geometry. A bot should progressively discover launch locations, angles and input sequences, then refine them through actual game-state replay.

## Player-facing hint to preserve

A player may document a line in a previously unrecorded area. A bot arriving later may download and execute the submitted macro, allowing the player to bait that bot into a specific action. Preserve this as a technique taught in loading-screen hints, guides or NPC dialogue. Do not label the material “pro tips.”

## Checkpoint boundary

Establish and verify the lean single-character baseline first; then introduce each feature as a separate checkpoint. Preserve the original source and last working checkpoint. Implement sharing, storage, macro replay, and placement separately where appropriate; do not silently invent subscription thresholds, optimize by replacing the authored movement model, or claim superior-to-human execution without measured game evidence. The goal is advanced reactive traversal that can outperform human execution.
