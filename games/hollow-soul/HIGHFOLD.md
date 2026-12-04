# From the Flood Archive to Highfold

After reading notice N1, enter Drowned Records and inspect the later cancellation. Secure the blocked return in the Valve Choir. At the Witness Platform, release the downstream discharge. Retrace the route to Threeway Cairn and follow the Upper Towpath north to Highfold. At the salvage terrace, ask Nell about the relief notice. What the protagonist can tell Nell depends on what that actor has learned.

## Game source and entry point

Copy the submitted `campaign.mjs` to the game root and apply the submitted `experiments/` and `engine-game/campaign/` trees at their original paths in a disposable extraction of the retained Crosswell v47 game. The game directory supplies the existing runtime. The campaign-specific geometry, dialogue, gates and progression are restored from `Highfold-Nell.zip`, SHA-256 `5b8ebd00cbfd06979b6fa25d1d921dd5593de587610fb8d5f63c31b336f4d7d7`. These sources describe reconstructed, provisional geometry. The recipient does not need the private Highfold save to start from Crosswell.

Open a new game with `openHollowSoulCampaign({ startProfile, soulRole, workApproach, matchId })` from `campaign.mjs`. The session exposes available contacts, navigation and local interactions. Submit the offered `CAMPAIGN_INTERACT` payload to the same authority that accepted the preceding actions. Read the actor’s spoken lines with `session.getCampaignContent('SPEAK_NELL')`. Save with `session.exportReplay()`. To resume, pass the replay and the slot’s original starting profile, role and work approach to the same entry point. The saved match ID is read from the journal. The original v47 session and its save format remain available to existing slots. Cross-profile save migration is outside this revision.

Run both checks from the extracted game root.

```sh
node --test experiments/object-local-motion/campaign-session.test.mjs
node experiments/object-local-motion/verify-crosswell-release.mjs --highfold
```

The first command checks both starts, the early release gate, duplicate commands and incompatible journals. The second starts a fresh Crosswell campaign and uses one integrated journal through the release, archive and Highfold. It never loads the Highfold chapter's separate r2385 starting save. For a comparison to that independent party edition, the retained chapter's own `node route.mjs` exercises the cancellation-known conversation from its disposable r2385 copy.

## Crosswell to Nell on a disposable save

| Revision | Player action | Game result |
| --- | --- | --- |
| 4936 | Reread and reopen the Flood Archive notice | The original notice remains linked to the road release. |
| 4981 | Read the later cancellation in Drowned Records | The active protagonist learns the relief was canceled. |
| 5026 | Secure the return in the Valve Choir | The archive return is secured. |
| 5068 | Release the discharge at the Witness Platform | The reservoir approach opens. |
| 5395 | Ask Nell about the relief notice in Highfold | Nell asks whether the cancellation came after the relief notice. The protagonist can answer that the case stayed closed. |

In the archived party edition, the same chapter runs from r2385 through r2844. Replaying it reproduced the original ending file byte for byte. The integrated Crosswell route and that party chapter have separate journals.
