import { createHash } from "node:crypto";
import { canonicalJson } from "./canonical-json.js";

export const HASH_PROFILE = "sha256/canonical-json-v1";

export function hashValue(value) {
  const bytes = Buffer.from(canonicalJson(value), "utf8");
  return `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
}
