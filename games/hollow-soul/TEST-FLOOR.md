# Quiet Station test floor and the Preserve return

At the test-floor control (290, 240), isolate the powered feed, apply the stop, and monitor ten updates. The sled reaches the end of its travel before it settles. Verify it at the control once it settles. During travel, the swept track restricts movement. After settling, the sled itself still occupies its resting place.

The Last Spill regulator accepts the Preserve circuit inspection only after the feed preparations and an earlier sled verification. From the secured shelter return, cross the station hall to the public gallery to isolate the public feed, then visit the test floor. Follow the intake bridge to the regulator, inspect and release the circuit, and take the dry exit and Crane Shelf return to Highfold. Nell's final conversation records the Preserve return. Verifying machinery supplies no evidence that a worker was relieved.

The test-floor rules also apply in the subsequent firsthand-report edition. Older journals still reopen with their recorded edition. To continue an eligible older campaign, call `upgradeHollowSoulCampaign` with its original profile and save the result in a separate slot. A journal that already verified the circuit under the earlier provisional rules continues under its original edition. Upgrade preserves the shelter brace and reservoir fixture when those were present in the earlier edition.

## Verification

With the game submission applied to the retained Crosswell v47 edition, run:

```sh
node --test experiments/object-local-motion/test-floor-session.test.mjs
node verify-test-floor.mjs PATH_TO_DISPOSABLE_R6180_SHELTER_JOURNAL
```

The second command starts from the dispatched Crosswell A Hollow protagonist at the secured shelter return. It tests early rejection at the regulator, the ten-update stop, duplicate verification, the credited Preserve release and physical walk back to Nell. It reopens the ending journal and compares state and dialogue. An optional second path saves a new ending journal and refuses to overwrite an existing file.

The sled state transitions and track collision come from the retained game module `sever/native-sled.mjs`. The earlier-verification prerequisite follows the retained party chapter.
