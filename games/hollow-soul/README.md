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

The two scenes come from the retained Highfold Firsthand Report chapter (AF12). New campaigns use the firsthand edition. A test-floor journal can continue through the existing explicit upgrade with its original profile. To reproduce the round trip on Crosswell A with a disposable copy of the completed test-floor return, run the following in the submitted game over the retained Crosswell v47 source.

```sh
node verify-firsthand.mjs PATH_TO_DISPOSABLE_HIGHFOLD_JOURNAL
```
