# From Highfold through the reservoir to Quiet Station

The reservoir continuation restores the retained AF07 sample procedure. At the Old Reservoir control house, trace the separate public-water inlet, isolate the sample loop, take the cartridge from its rack and seat it at the control. Open the valve and advance the simulation until the cartridge reaches its mark. Observe the mark before drawing the sample conclusion. The accepted conclusion opens the approach from Crane Shelf to Quiet Station, where the protagonist can speak with Corvin.

## Retained sources

The physical fixture, its integer units and its consequence text come from `Quiet-Station-Player-v32.zip`, SHA-256 `1c27f453adb9c9f9e62db6ea57697e3afc029b664b6136e51aef46f9c1338b5b`. The submitted `sample-fixture/data.mjs`, `native-state.mjs` and `native-consequence.mjs` preserve those source bytes. The earlier `Reservoir-Ready.zip`, SHA-256 `56715574c83dec62fd7f7c79e2069dba8e9252a1d9e30322d7d19b7dfff0b13b`, contains the original route script for the same isolation, pickup, seating, valve and observation sequence.

The fixture has eight integer quarter-units of cartridge capacity, sixteen of finite sample supply and one admitted per accepted update. These are the retained provisional sample units. They do not establish the capacity of the live assembly or the safety of a full-system transfer. The room dimensions and contacts remain the provisional reconstruction already submitted with Highfold.

## Entry, saved games and upgrade

Apply `campaign.mjs`, `experiments/` and `engine-game/campaign/` at their corresponding paths in a disposable extraction of the retained Crosswell v47 game, as in [HIGHFOLD.md](HIGHFOLD.md). Keep all previously submitted authority files. They remain required to open their existing journals.

`openHollowSoulCampaign` starts a new reservoir-version campaign. Its interactions and movement use the same session interface as the previous submission. The sample is part of the accepted state at `rules.sampleFixture`; `sampleFixtureNeedsUpdate()` reports an open or draining valve. Submit the offered actions through the same authority and journal. Each accepted on-foot navigation update also advances an active sample fixture. The retained procedure uses eight stationary updates after opening the valve.

The entry point dispatches saved journals to their original versions. An existing Highfold journal opens unchanged, with the same export and receipts. To continue a pre-sample Highfold journal under the restored reservoir rules, call:

```js
const { session, receipt } = upgradeHollowSoulCampaign({
  replay,
  startProfile: 'A',
  soulRole: 'hollow',
  workApproach: 'dispatch'
});
```

Supply the slot's actual original profile. The upgrade validates the full source journal with the original authority, replays its accepted actions under the new authority and compares all retained gameplay state. Only the ruleset identity, binding hashes, derived state-hash chain and new empty sample state differ. Action IDs, actor and seat identities, logical times, expected revisions, payloads and reserved serial numbers remain intact. The returned receipt links the two replay hashes. Keep the original journal and receipt alongside the upgraded slot; the function does not overwrite a file.

A journal that already used the previous direct `TEST_SAFE_SAMPLE` action stays on its legacy version. The upgrade rejects it because the required physical actions are absent. Cross-profile migration is not supported.

## Acceptance checks

From the extracted game root:

```sh
node --test experiments/object-local-motion/reservoir-session.test.mjs engine-game/campaign/reservoir-dialogue.test.mjs
node experiments/object-local-motion/verify-reservoir-route.mjs
```

The focused cases cover both starting profiles, unchanged legacy reopening, explicit upgrade, action-serial preservation, invalid journals and actor-owned dialogue evidence. The continuous route begins with a fresh legacy Crosswell A campaign, reaches the submitted Nell checkpoint at r5395, upgrades its validated journal and continues through the physical sample to Corvin. It checks the closed station gate, rejected shortcut actions, cartridge ownership and the carrying boundary, exact retry handling, partial-fill reopening, finite-supply conservation, repeated observation content and final reopening.

Corvin's corroborated response requires the same actor to have learned both the cancellation and the archive notice before that conversation. A later or another actor's notice cannot rewrite an earlier conversation. Sample dialogue likewise uses the recorded earlier observation, including the supply that remained at that time.

## Disposable Crosswell A verification — December 4, 2026

The continuous check reached Nell at r5395 and validated the complete original journal before upgrading it. The upgrade retained all 5,395 action causes and the original action serial. The retained gameplay state matched after both authorities replayed the history.

- Source replay: `sha256:4057d02077dfc75d589d67914d975cbe6dd2570dc81cd7bbc5afaebafb201529`.
- Upgraded replay at r5395: `sha256:82b0865f9052f81bc5871051bb167610cd9f02748ae015afd59c3f2b40dadc52`.

The continuous command completed successfully. Both reopening comparisons preserved the full accepted state. The final comparison also preserved Corvin's dialogue and the sample observation, including its original action cause. All 19 focused cases passed.

| Revision | Accepted checkpoint |
| --- | --- |
| 5639 | Traced the public inlet at the reservoir. |
| 5662 | Isolated the sample loop. |
| 5682 | Took the cartridge from its rack. |
| 5778–5779 | Seated the cartridge and opened the valve after the carrying-boundary check. |
| 5782 | Saved and reopened with three units in the cartridge and thirteen in the supply. |
| 5788 | Observed the completed eight-unit sample; eight units remained in the finite supply. |
| 5789–5790 | Accepted and repeated the sample conclusion without duplicating its original operation or observation. |
| 5998 | Spoke with Corvin in Quiet Station and reopened with identical state and content. |

Final disposable replay: `sha256:15ff64af85c983aa1a6b1fe85d74b047e3a4239e918196928c6c46bb56fef86e`. Its accepted revision is 5998 and its action serial is 6006; the eight reserved IDs belong to rejected attempts and are preserved on reopen. The two starting profiles passed the focused movement-and-reopen cases. This continuous route covers Crosswell A, the Hollow role and the dispatch approach.

## Next authored work

The retained Quiet Station chapter continues with physical stopping-sled work and shelter-brace preparation. Those mechanics are not restored by this reservoir revision. The existing downstream provisional action definitions are not evidence of their restoration. Import, rendering, cabinet acceptance and public deployment remain with the engine account.

## Reading the sample control

At the reservoir control, the available valve actions now show the cartridge level, valve position and remaining supply. Closing a partly filled cartridge holds the displayed level. Opening the drain shows the level falling. Reaching the eight-unit mark stops the valve and offers the existing observation action. Reading the dial costs no action and grants no story evidence.

The game supplies these labels through `getAvailableInteractions()`. A client drawing the dial can call `getSampleGauge()` on a reservoir session. It returns the current reading only while the avatar is on foot at the control. Reopening uses the accepted fixture state in the same journal format.

The campaign now continues from Corvin to the [shelter return](SHELTER.md). Existing reservoir journals remain playable and can be upgraded for that chapter.
