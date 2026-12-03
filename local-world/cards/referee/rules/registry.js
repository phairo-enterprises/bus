import { ERROR, ProtocolError } from "../protocol/errors.js";

// Callers supply the working manifest's primitive string id/version fields.
// Nested Maps preserve exact opaque pairs, including delimiter-bearing strings.
const registry = new Map();

export function registerRuleset(plugin) {
  const { id, version } = plugin;
  const versions = registry.get(id);
  if (versions?.has(version)) {
    throw new Error(`Ruleset already registered: ${id}@${version}`);
  }
  const frozen = Object.freeze(plugin);
  if (versions) versions.set(version, frozen);
  else registry.set(id, new Map([[version, frozen]]));
}

export function getRuleset(id, version) {
  const versions = registry.get(id);
  if (!versions?.has(version)) {
    throw new ProtocolError(ERROR.RULESET_UNAVAILABLE, { id, version });
  }
  return versions.get(version);
}
