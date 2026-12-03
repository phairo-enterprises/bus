import { PROTOCOL_ID, PROTOCOL_VERSION } from "./constants.js";
import { ERROR, ProtocolError } from "./errors.js";

const REQUIRED = [
  "actionId", "matchId", "expectedRevision", "rulesetId", "rulesetVersion",
  "accountId", "characterId", "seatId", "operatorId", "executionHostId",
  "type", "payload", "logicalTime"
];
const STRINGS = [
  "actionId", "matchId", "rulesetId", "rulesetVersion", "accountId",
  "characterId", "seatId", "operatorId", "executionHostId", "type"
];

function invalid(details) {
  throw new ProtocolError(ERROR.INVALID_ENVELOPE, details);
}

function isData(descriptor) {
  return descriptor && descriptor.enumerable && Object.hasOwn(descriptor, "value");
}

// Working profile: callers supply canonical plain data and valid current state.
// This is a required-envelope gate, not recursive schema/auth validation (§138).
export function validateEnvelope(state, action) {
  if (action === null || typeof action !== "object" ||
      (Object.getPrototypeOf(action) !== Object.prototype &&
       Object.getPrototypeOf(action) !== null)) {
    invalid({ field: "action" });
  }

  const protocolId = Object.getOwnPropertyDescriptor(action, "protocolId");
  const protocolVersion = Object.getOwnPropertyDescriptor(action, "protocolVersion");
  if (!isData(protocolId) || protocolId.value !== PROTOCOL_ID ||
      !isData(protocolVersion) || protocolVersion.value !== PROTOCOL_VERSION) {
    // Keep §138's joint identity/version diagnostic, including its field name.
    invalid({ field: "protocolId" });
  }

  for (const field of REQUIRED) {
    const descriptor = Object.getOwnPropertyDescriptor(action, field);
    if (!descriptor) invalid({ missing: field });
    if (!isData(descriptor)) invalid({ field });
  }
  for (const field of STRINGS) {
    if (typeof action[field] !== "string") invalid({ field });
  }
  for (const field of ["expectedRevision", "logicalTime"]) {
    if (!Number.isSafeInteger(action[field]) || action[field] < 0) {
      invalid({ field });
    }
  }
  if (action.payload === undefined) invalid({ field: "payload" });

  if (action.matchId !== state.matchId) invalid({ field: "matchId" });
  if (action.expectedRevision !== state.revision) {
    throw new ProtocolError(ERROR.REVISION_MISMATCH, {
      expected: state.revision,
      received: action.expectedRevision
    });
  }
  if (action.logicalTime < state.logicalTime) invalid({ field: "logicalTime" });
}
