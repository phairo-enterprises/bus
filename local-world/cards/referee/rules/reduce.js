import { validateEnvelope } from "../protocol/validate-envelope.js";
import { ERROR, ProtocolError } from "../protocol/errors.js";
import { canonicalJson } from "../state/canonical-json.js";
import { HASH_PROFILE, hashValue } from "../state/hash-state.js";
import { deepFreeze } from "../state/freeze.js";
import { assertBaseInvariants } from "./assert-invariants.js";
import { getRuleset } from "./registry.js";

// Validate before cloning: structuredClone alone can discard unsupported data.
function snapshot(value) {
  canonicalJson(value);
  return deepFreeze(structuredClone(value));
}

const VERSION_FIELDS = [
  "protocolId", "protocolVersion", "schemaVersion", "rulesetVersion",
  "reducerVersion", "projectionVersion", "presentationContractVersion",
  "replayFormatVersion", "inputProfileVersion", "renderProfileVersion"
];

function unchanged(before, after, field, path = field) {
  if (Object.hasOwn(before, field) !== Object.hasOwn(after, field) ||
      (Object.hasOwn(before, field) &&
       canonicalJson(before[field]) !== canonicalJson(after[field]))) {
    throw new ProtocolError(ERROR.INVARIANT_FAILED, {
      name: "VERSION_FIELD_UNCHANGED", field: path
    });
  }
}

// Selected local mechanics profile, not full §16 provenance or a runtime.
// Trusted synchronous hooks must be deterministic and have no external effects;
// nested context is borrowed, not cloned, frozen, sandboxed or rolled back.
// Callers/plugins supply expected-shape canonical data; plugins preserve the
// match/pile aggregate identity. Only selected version fields are guarded here.
export function reduce(currentState, submittedAction, context = {}) {
  const state = snapshot(currentState);
  // Retain the accepted envelope diagnostics before the canonical-data check.
  validateEnvelope(state, submittedAction);
  const action = snapshot(submittedAction);

  if (action.rulesetId !== state.ruleset.id ||
      action.rulesetVersion !== state.ruleset.version) {
    throw new ProtocolError(ERROR.INVALID_ENVELOPE, { field: "ruleset" });
  }
  const ruleset = getRuleset(state.ruleset.id, state.ruleset.version);
  const handler = Object.hasOwn(ruleset.actions, action.type)
    ? ruleset.actions[action.type] : undefined;
  if (typeof handler !== "function") {
    throw new ProtocolError(ERROR.UNKNOWN_ACTION, { type: action.type });
  }

  const previousStateHash = hashValue(state);
  const actionHash = hashValue(action);
  const result = handler(state, action, { ...context, ruleset });
  canonicalJson(result.state);
  const nextState = snapshot({
    ...result.state,
    revision: state.revision + 1,
    logicalTime: action.logicalTime,
    previousStateHash,
    lastActionId: action.actionId
  });

  for (const field of VERSION_FIELDS) unchanged(state, nextState, field);
  // A removed ruleset still reports the first affected identity path.
  for (const field of ["id", "version", "bundleHash"]) {
    unchanged(state.ruleset, nextState.ruleset ?? {}, field, `ruleset.${field}`);
  }
  assertBaseInvariants(nextState);
  ruleset.assertInvariants(nextState);

  const nextStateHash = hashValue(nextState);
  canonicalJson(result.events);
  const events = snapshot(result.events.map((event, index) => ({
    ...event,
    matchId: state.matchId,
    revision: nextState.revision,
    eventIndex: index,
    rulesetId: state.ruleset.id,
    rulesetVersion: state.ruleset.version
  })));
  const facts = ruleset.deriveFacts({ previousState: state, nextState, action, events });

  return {
    nextState,
    events,
    facts,
    receipt: {
      protocolVersion: state.protocolVersion,
      actionId: action.actionId,
      matchId: state.matchId,
      revision: nextState.revision,
      previousStateHash,
      actionHash,
      nextStateHash,
      eventBatchHash: hashValue(events),
      rulesetVersion: state.ruleset.version,
      hashProfile: HASH_PROFILE
    }
  };
}
