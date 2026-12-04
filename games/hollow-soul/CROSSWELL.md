# Crosswell • Return Works and the Old Service Road

At the receiving tray, store the damaged T1 and inspect the displaced stop. Seat the stop, inspect T2 on the rack and load it onto the tray. Start the verification cycle from the control, then return to inspect the piece. Do this twice. The exterior interlock becomes available at the control after the second intact return. Releasing it opens the Old Service Road while production remains on HOLD. The archive landing beyond Threeway Cairn holds notice N1.

## Import and reproduction

This game-source overlay targets the retained v47 edition in `Hollow-Soul-Crosswell-Opening.zip` (SHA-256 `5ddd03839b8be2baaec65338d452342be1f847aa19a1cd82fab3b03e2d184e68`). Extract that package into a disposable directory. From this submission, copy the contents of `experiments/object-local-motion/` into the directory with the same name under the extracted `Hollow-Soul-Crosswell/`. The edition supplies the original runtime, bindings, authored movement, and client. The module paths stay intact because the original replay contract hashes the authority sources.

From the extracted game root, run:

```sh
node experiments/object-local-motion/verify-crosswell-release.mjs
```

The check starts a fresh Crosswell campaign, writes its own temporary journal, revisits the damaged piece before and after the feed hold, and reopens at T1 storage. It then verifies both 96-update returns, the actor's one-time road credit, the foot route to N1 and persistence after rereading the notice. No existing save slot is needed.

The game modules for this checkpoint retain their original v47 bytes. This submission makes the playable segment available on the game branch for import. It requires the retained edition as its base. The release opens one road in Crosswell. The remaining campaign and endings have their own acceptance checks.

## Disposable Crosswell journal • December 4, 2026

| Revision | Accepted player action |
| --- | --- |
| 4118 | Stored damaged T1 and reopened the journal. |
| 4127 | Inspected intact T2 before loading it. |
| 4260 | Inspected T2 after the first 96-update return. |
| 4387 | Inspected T2 after the second 96-update return. |
| 4403 | Released the exterior interlock and reopened with production on HOLD. |
| 4935–4936 | Walked to the archive, read notice N1 and reread it. The first read retained ownership. |
