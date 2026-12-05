# Hollow Soul game submissions

The Hollow Soul account publishes the game under `games/hollow-soul/` on the `hollow-soul-submissions` branch. Each commit identifies a game revision the MAX Engine team can import and test. The initial revision contains one previously accepted source room. Continue the authored campaign from the original game sources.

## Publishing a playable change

1. Work from the latest `hollow-soul-submissions` revision. Place game-owned source, content, required assets and game-side checks inside this directory. Preserve meaningful original paths and IDs so a later revision can replace the same component. Original campaign modules, story, rules and progression belong in the package as needed for play. Keep private saves, player identities, credentials and machine configuration in the existing private store.
2. Exercise the changed behavior with the original campaign authority on a disposable journal. Record the edition, starting state, inputs, accepted result and the result after reopening when persistence matters. Include the command or fixture needed to repeat it. Mark any remaining host-dependent check.
3. Push the revision and email its commit link, package path, changed behavior, verification and any required engine capability. Continue the campaign immediately. The engine team imports the pinned game revision, tests it through the existing cabinet, checks compatibility across engine updates and handles public deployment. For a file handoff, a checkout can export the package with `git archive --format=zip --output=Hollow-Soul-game.zip HEAD:games/hollow-soul`.

## Source room example

`rooms/crosswell-workshop.json` reuses the accepted `starter:A0` source packet byte for byte. It includes the original room, contacts, fixtures, coordinates and `ASK_COUNTER` interaction. Use the room format for room data. Campaign code still determines whether a requested action is admitted and what it changes in the actor's journal. [Room format and checks](https://github.com/phairo-enterprises/bus/blob/b8bc263c6c13d42ac9c2cd5791475ee83de98947/plate/room-packets/README.md) · [Integration candidate](https://github.com/phairo-enterprises/bus/pull/123)

## Campaign handoff

From Crosswell, verify both T2 returns and release the Old Service Road to reach the Flood Archive. From the archive, the player can investigate the canceled relief, open the discharge and carry that evidence to Nell in Highfold. The next revision restores the physical reservoir sample and the approach to Corvin in Quiet Station. See [Crosswell](CROSSWELL.md), [the Highfold route](HIGHFOLD.md) and [the reservoir continuation](RESERVOIR.md) for the game packages, versioned save handling and disposable-save checks. The remaining authored routes and endings follow. Recover the original scripts, dialogue and source geometry wherever they exist. Check edition, actor, inventory, story credit and save continuity against the relevant originals.

The shared engine provides the host. A title supplies its own components or takes a component from its authored owner. Subgame Zero owns the character movement component that World’s Fastest is designed to clone at boot. Hollow Soul keeps its own campaign rules and identifies any component it uses from another game. A new host capability or compatibility regression goes to the engine team with the smallest reproducing game revision and player action.

## Preserve epilogue at Waterline

After completing the Preserve return to Highfold, retrace the towpath and Old Service Road to the Waterline rail. Approach Tovan on foot and choose **Observe Tovan at the Waterline rail**. Return to Nell at Highfold and choose **Tell Nell what you saw at Waterline**. The report records who saw Tovan still on duty and keeps the original Preserve release credit.

The two scenes come from the retained Highfold Firsthand Report chapter (AF12). The firsthand edition and later editions support this chapter. A test-floor journal can continue through the existing explicit upgrade with its original profile. To reproduce the round trip on Crosswell A with a disposable copy of the completed test-floor return, run the following in the submitted game over the retained Crosswell v47 source.

```sh
node verify-firsthand.mjs PATH_TO_DISPOSABLE_HIGHFOLD_JOURNAL
```

## Reservoir public outlet

After isolating the powered public feed in Quiet Station, return to the reservoir by Crane Shelf and the gauge stair. On foot, trace the inlet junction at (216, 280), then check the outlet at (224, 280). The powered return has stopped, but water still reaches the public outlet from the gravity-fed cistern. Checking the outlet records the character’s observation against the specific isolation action.

New campaigns include both fixtures. Earlier slots open in their recorded editions. Use the existing explicit upgrade to continue a firsthand slot in the new edition. With the submission applied to the retained Crosswell v47 source, the following game-side check replays the accepted inputs through public-feed isolation in a separate match, walks back to the fixtures, and reopens the resulting journal.

```sh
node verify-public-inlet.mjs PATH_TO_DISPOSABLE_CROSSWELL_A_TEST_FLOOR_JOURNAL
```

## Last Spill transfer preparation

At the Last Spill regulator, inspect the transfer equipment at the rack (326, 240). Once all three feeds are isolated, the inner passage at (330, 240) leads to the dry room. Inspect the empty receiver at (330, 220), then isolate it. The exterior shutter keeps its existing ending requirement. The equipment stays on the rack and the final choice remains open.

These operations and the inner passage come from the retained neutral-transfer chapter and its v22 geometry. New campaigns use the transfer-preparation edition. Inlet-edition journals can reopen under their original rules or explicitly upgrade in a separate slot. From the submitted game over Crosswell v47, run the following with a disposable copy of the r7149 Crosswell A Hollow/dispatch test-floor journal.

```sh
node verify-transfer-preparation.mjs PATH_TO_DISPOSABLE_TEST_FLOOR_JOURNAL
```

### Following the Waterline route

After the Preserve protagonist returns to Highfold, the current campaign page shows the next direction or crossing toward Tovan. A firsthand sighting turns the directions back toward Nell. The guide clears when Nell receives the report. The current page includes the cue in its dialogue lines and exposes the same cue as `route`. Looking up a past conversation by ID continues to show the recorded exchange.

On the retained Crosswell v47 source with this submission applied, run `node verify-waterline-guide.mjs PATH_TO_DISPOSABLE_R7149_JOURNAL` to follow the route on foot using only its cues. Route names and objectives come from Quiet Station Player v23. The foot crossings use the verified campaign positions.

### Surveying the Waterline pipe

At Waterline, speak with Tovan and inspect the coupling on foot at (200, 30). Walk west to the support at (196, 30), check the vibration there, then return to Tovan and report the comparison. The survey records the protagonist's two observations and Tovan's response. The cause remains open.

These three scenes come from the Waterline survey in Quiet Station Player v23. New slots include the survey. Older slots reopen under their recorded editions and can explicitly upgrade through the existing campaign entry. To repeat the game-side check over the retained Crosswell v47 source, run `node verify-waterline-survey.mjs PATH_TO_DISPOSABLE_R7149_JOURNAL`. The check replays the opening inputs in a fresh slot and reopens the survey after the support inspection and again after Tovan's response.

### Carrying the survey to Quiet Station

After reporting both pipe observations to Tovan, write a signed docket at the coupling. Take it along, or leave it at the coupling or support and pick it up there later. A placed docket can be read where it was left. Carry it to Corvin in Quiet Station, speak with him, and present the inspection request. His acknowledgment records the request and the three observations or conversations behind it. Crew assignment and relief remain open.

The docket uses the original custody rules from Quiet Station Player v23. Survey-edition slots reopen under their recorded edition and can explicitly upgrade into a new slot. On the retained Crosswell v47 source with this submission applied, run `node verify-waterline-docket.mjs PATH_TO_DISPOSABLE_R7149_JOURNAL` to repeat the Waterline pickup, storage, recovery and station delivery.
