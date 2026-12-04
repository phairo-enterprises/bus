# Frankenstein GPT in the courtyard

The arena asks a practical question. Does spending more calls to choose a prompt or hear competing intentions produce a better answer for this player, in this situation? The player can use a direct response as the baseline. The game owns the observation, permissions and settlement. A model contributes a line of advice.

## Open the companion

Start the installed engine with **Play with Frankenstein GPT.cmd**, enter the courtyard and choose **Apps → Frankenstein GPT**. Select an arrangement, enter a request and choose **Run turn**. With the registered `fgpt` agent, the launcher uses the installed OpenClaw CLI. Each role gets its own session. The arena loads when opened and sends model requests when a turn runs.

To use a hosted model, give the World host process `FGPT_URL` (the full HTTPS chat-completions URL), `FGPT_MODEL` and the provider's `FGPT_TOKEN` if required. The launcher respects those settings. A host speech service uses `FGPT_SPEECH_URL`, `FGPT_SPEECH_MODEL` and optional `FGPT_SPEECH_VOICE` and `FGPT_SPEECH_TOKEN`. Choose speech on an accepted answer to request audio. The browser and host provider each select the device available to them. [Host adapters](../local-world/fgpt/provider.mjs)

The compatible HTTP adapter uses JSON Schema for selection, ballots, reviews and structured proposals. Set `FGPT_JSON_MODE=object` for a provider that supports JSON objects only. The Conductor validates the returned card IDs, votes and proposals in both modes.

## Rendering and speech

For the two-GPU setup, select the lower-power option in Graphics under **GPU preference on next load**, reload the game, and read the active renderer in the panel. Configure the inference or speech service on the dedicated GPU. An NVIDIA speech host running Kokoro-FastAPI can expose the speech endpoint on loopback. Set `FGPT_SPEECH_URL=http://127.0.0.1:8880/v1/audio/speech`, `FGPT_SPEECH_MODEL=kokoro` and `FGPT_SPEECH_VOICE=af_bella` before launching the game. **Listen with host voice** sends the accepted line there. The browser's voice button uses the browser speech service. Hardware utilization must be measured on the target machine. [Kokoro-FastAPI device and voice setup](https://github.com/remsky/Kokoro-FastAPI)

Give the OpenClaw `fgpt` agent a tool policy of `tools.deny: ["*"]` for text-only role sessions. The same policy applies when supplying a gateway HTTP URL. If the host sets OpenClaw's `skipBootstrap` option, keep the agent's instructions in an `AGENTS.md` file in its registered workspace. The launcher reads its configuration when the World host starts. Close an existing local World launcher before restarting with different provider settings. A completed turn and its exact role packets live in the World data folder under `fgpt/arena.sqlite`; the browser's private profile cookie selects its journal.

## Follow one turn

For a wallet or queue answer that must match exactly, select an **Answer format** in the panel. The World host freezes the observed number and checks the full response, including the suffix and punctuation. Raw drafts, corrections and votes stay in the turn evidence. Ordinary speech uses the existing free-response mode.

For a Bot-Bot investigation, a worker proposes a structured bot and owner or a hold. The engine renders the spoken line from that choice and the quoted fee. Voting, review, audio and the apply button refer to the same proposal. A worker's original rationale stays with the role receipt. Previously accepted turns retain their original wording. A loss or an unconfirmed identification remains a result for the arena statistics.

| Arrangement | Work performed |
| --- | --- |
| Direct | A worker drafts from the request and the observed game state. The Pen checks the line, then Exodus prepares the next Genesis after acceptance. |
| Selector | A separate worker compares the available prompt cards against the situation and past results. It records its choice, a distinct challenger and its reason. The selected card guides the draft. |
| Government | Both cards produce a candidate. Each occupied seat represents one intention and gives a reason for its vote or abstention. The declared weights decide which line reaches the Pen. A tie leaves the turn unresolved. |

A seat is a job for one turn. The egregore is the persistent institution whose objective, obligations and success signals pass through changes of cabinet or model. Genesis is the brief inherited by the next turn. Keeping the request, observations, role instructions and exact returned text lets an operator identify which choice changed a later answer. A player rating and a game settlement are different observations and should retain their sources.

## Set the charter and cabinet

Save the following as a JSON file and set the host environment variable `FGPT_CHARTER_FILE` to its full path before launch. The World host reads it when the arena first opens. Each field is optional. The available prompts and arrangements are the same for every cabinet.

```json
{
  "egregore": {
    "id": "courtyard-guides",
    "objective": "Help visitors decide when to join a room.",
    "obligations": ["Carry forward any promise to wait for another player."],
    "successSignals": ["The player marks the advice useful."]
  },
  "genesis": "Begin with the visitor's stated plan and current room permissions.",
  "seats": [
    {"id": "guide", "intention": "Explain the next available action.", "weight": 1},
    {"id": "timekeeper", "intention": "Respect promises to wait.", "weight": 2}
  ]
}
```

To change the government, edit the seat list or weights and reopen the arena after restarting the World host. Use one to nine distinct seats with positive integer weights up to 1000. Each new government turn takes the current seats. A resumed vote uses the seats and weights recorded when it began. Existing profiles retain their original egregore and carry the last accepted Genesis forward. New profiles start with the charter and opening Genesis in the current file.

The profile's `GET /api/fgpt/state` exposes the egregore, seats for the next cabinet, current Genesis and the ID of the turn that produced it. For a past vote, `GET /api/fgpt/receipt?id=TURN_ID` returns its frozen seats under `turn.request.cabinet`, its original `turn.genesis`, and the predecessor ID in `turn.genesisFrom`. An accepted receipt also records the successor Genesis.

For example, a player waiting outside a room asks whether to go in. The room's current admission and speech permissions make a useful input to the pace card. A cabinet member may prefer a resource-focused answer, but a balance alone cannot establish permission to enter. The player can rate the advice immediately. A later receipt from the room host can establish whether admission actually occurred. The Axiom Gauge separately records reviews, support and resource coverage under its own rules. [Room permissions](../plate/wait-rooms.js) · [Gauge and economy rules](../axiom-gauge/REVIEW.md)

## Compare arrangements

Choose **Review in Axiom Gauge** on a turn, select the category for your experiment, then open **Draft review**. Use the same category and comparison subject for all three arrangements. The draft includes the arrangement, selected prompt, call count, provider time and any recorded format check, rating or settlement. You can edit the draft before sharing it.

1. Pick an observable outcome in advance, such as an accurate account of whether a queued player can speak. Freeze the request, game snapshot, model and starting Genesis. Give each arrangement its own copy so one candidate's handoff cannot coach the next.
2. Run the same cases against each arrangement through a hosted API. Count every attempted turn, including ties, provider failures and rejected answers. Rotate the order when repeating cases. Include cases where the cheapest route should succeed and cases where intentions conflict.
3. Report accepted turns per attempted turn and useful ratings per rated turn, alongside the number of unrated turns. Record referee-confirmed outcomes separately. Compare model calls, elapsed provider time and reported token usage. Missing token counts stay unknown. A token count becomes a monetary cost only with a known provider tariff. A Gravy Glob settlement needs the world's own receipt.
4. Read a losing example alongside the counts. If the selector keeps choosing the resource card for room permissions, inspect its input, the exact card and the resulting line. Record a card revision before another trial. Sparse results describe the cases played. Player preference, verifier success and financial cost each answer different questions.

## Where the design came from

| Archive locator | Design carried into the arena |
| --- | --- |
| *Project Design: C Manager & LLM API*, architect turn 43 | The original asks for two passes. A generated answer can introduce a claim the incoming request never mentioned. The Pen checks the actual output. Full second-pass source discovery remains a wider design. |
| *AI Mosh Pit: Agent-Based Idea Generation*, architect's opening; July 12 and August 31, 2026 government accounts indexed in *Frankenstein GPT*, build FGPT-2026-11-29.1 | Give competing intentions distinct work, retain reasons and select what the next worker receives. The July and August source records available for this build are indexed excerpts. |
| *high level(v8)*, Data Flow §§3.1–3.2, October 16, 2025 | The Blueprint Selector starts from intentions, checks applicable precedents and chooses a subset of instructions. The three cards and default cabinet in the courtyard are experiment settings. |
| Architect's *need a foundation*, October 14, 2025, and *adding pen and archive and ST*, “lifecycle manager,” October 16, 2025 | Size the handoff to the task. The architect gives an example of a long, coherent video placing less strain on a worker than a shorter request with many topic changes. An outgoing worker can brief or check a successor. Keep both the original exchange and the compact working context. |
| *Director to Pro Master Transfer*, October 11, 2026, §§5, 11 and 14 | The Axiom Gauge retains the reasons behind measurements. A temporary model proposes, a persistent character or institution carries obligations, and the game referee records economic outcomes. |

Separate role calls can use the same model. A hosted protocol check can establish that the code completed a turn. Claims about better advice require comparative outcomes. Speech hardware acceleration and the division of graphics and inference between physical GPUs require observations on the target hardware.
