# Quiet Station shelter return

From Corvin in Quiet Station hall, walk south to the shelter-gallery threshold at (270, 232). The return control is at (270, 220). Walk to the rack at (276, 217), take the original shelter brace, then carry it to the pin at (273, 217). Pin it and return to the control to secure the shelter return. The gallery exit stays unavailable while the brace is being carried. The accepted pin belongs to the actor who took the brace. Securing the return isolates the shelter feed.

The rack, pin, custody and physical positions come from the retained campaign module `engine-game/campaign/shelter-brace/native-state.mjs`. The shelter brace is a separate item from the maintenance bar used later in the game.

## Starting and resuming

New slots opened with `openHollowSoulCampaign` use the shelter rules. Existing reservoir and Highfold slots still reopen with their original rules. To continue an eligible earlier slot, call `upgradeHollowSoulCampaign({replay, startProfile, soulRole, workApproach})` with the original profile settings and save the returned session in a separate slot. Upgrade replays the accepted history and compares the retained gameplay state, including the reservoir fixture when present. It preserves reserved action IDs. An earlier slot that already secured the shelter return through the provisional control can still resume in its original edition.

## Game-side verification

Run from the extracted game with the submission applied.

```sh
node --test experiments/object-local-motion/shelter-session.test.mjs
node experiments/object-local-motion/verify-reservoir-route.mjs --shelter
```

The continuous route starts at Crosswell A, follows the dispatched Hollow protagonist through Nell and the reservoir to Corvin, then exercises the rack, blocked exit, pin, return control and save reopening.

From the secured shelter return, the [test-floor chapter](TEST-FLOOR.md) leads through Last Spill and back to Nell.
