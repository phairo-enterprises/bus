# Public MAX work

“get the map public and then continue all work public.”

Continue from the current public branch and the latest open and merged handoffs in [#93](https://github.com/phairo-enterprises/bus/issues/93). Put changes on public branches and pull requests targeting the existing `gh-pages` release queue. Keep one website integrator and release owner. Verify the deployed revision at [BackupStrats](https://backupstrats.com/) before reporting a change live.

Keep builds, verification and follow-up work public. No private builds, previews, packages or local gameplay. Only the named physical operator playtests on BackupStrats. Keep personal footage, saves and credentials off the public site and repository.

# Shared browser playtests

Run every new browser playtest and rerun on the architect’s physical computer, with one worker controlling its visible browser at a time. Only tests already underway when the architect issued the December 3 correction may finish in their original browsers. Do not start a game test in a ChatGPT browser, a worker’s own browser, or a hosted browser runner.

The architect uses the same screen for other work. Claim the screen in the existing team coordination thread before opening a test, and name the behavior under test. If another worker has the screen, send that worker the prepared case or wait for an explicit handoff. Supporting workers prepare cases, analyze results, and apply fixes while the controller plays. Return retests to the controller. If the physical computer is unavailable, queue the playtest and continue the supporting work. Keep builds and deployment polling off the shared screen.

1. Prepare the inputs, the expected visible result, and a way to release the screen before opening the game. Alternate successive passes on the physical PC between Firefox Private Browsing and Chrome Incognito. Remember the previously active window and open a dedicated private test window at `https://backupstrats.com/`. Read the public title’s body.dataset.titleBuild and the mounted Start screen’s data-title-build attribute on #plate through the browser inspection connection. Compare both with the intended deployment's `titleBuild` in `map-stream-version.js` before attributing results to that build. Record the browser, both numbers and any mismatch. Close the owned window after the pass.
2. Exercise the behavior through player controls. For a viewpoint or minimap report, pick an identifiable landmark in front of the avatar, walk toward it, turn until it passes behind the avatar, then orbit and pitch down to inspect beneath the avatar. Track the same landmark in the world layer and in the minimap. Record the camera position or control sequence that exposes the discrepancy. Opening the title or observing idle animation only verifies that the game loaded.
3. Capture the before/after views or describe the visible change precisely. Record the first failed action if a control or the public entry blocks the route. Exit the game’s fullscreen or pointer lock and close the owned test tab as soon as the observation is complete, fails, or must pause. Restore the prior tab and confirm the game is off the foreground before analyzing, editing, waiting for another agent, or reporting. Preserve the architect’s other tabs and windows.
4. Release browser ownership in the coordination thread with the tested release, inputs, observed result, and screen status. If disconnected before cleanup, identify the stranded tab and its last known state so the next connected tester can release it.

## Choosing work across cloned workers

Read the latest assignments in `MAX-Engine-Playtest-and-Work-List.md` and the handoffs in newer open **and merged** pull requests. A handoff can be newer than the shared list. Choose a different specific case from the preceding worker and check whether another active worker already owns it. Record the worker, case and role in the [live claims and physical handoffs thread](https://github.com/phairo-enterprises/bus/issues/93) before editing or taking the screen. Re-read the latest comments after posting. When two claims arrive together, keep the earlier recorded claim and have the other worker select an open case. Close the claim there with the result or the handoff. A missing entry in the work list does not release an existing foreground operator.

Aim for about seven of every ten assignments across physical gameplay/controls and camera/minimap. Rotate the remaining assignments among multiplayer admission, the Subgame Zero campaign, and courtyard visuals/residents. Count each worker assignment once, including support work on a main task. Only the named foreground operator sends inputs to the physical PC.

In a physical result, record the browser, the two loaded build identifiers, the player inputs, the resulting on-screen change, and whether the foreground was restored. A simulator replay or headless walkthrough can establish a code result. Keep the physical replay open until a controller observes it on the architect’s PC.
