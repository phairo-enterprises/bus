const checkpointLimit = 2 * 1024 * 1024;

export function localDemoCheckpoint(tx, expectedRevision, checkpoint) {
  const table = tx.db.worldLocalDemo;
  const previous = table.owner.find(tx.sender);
  const revision = previous?.revision ?? 0n;
  const current = {revision:revision.toString(), checkpoint:previous?.checkpoint ?? ''};
  if (!checkpoint) return current;
  if (checkpoint.length > checkpointLimit || new TextEncoder().encode(checkpoint).byteLength > checkpointLimit) {
    return {status:413, error:'The local demo checkpoint exceeds 2 MiB.'};
  }
  if (expectedRevision !== current.revision) {
    // The caller may have missed the confirmation for its last write.
    if (previous && expectedRevision === (revision-1n).toString() && checkpoint === current.checkpoint) return current;
    return {...current, conflict:true};
  }
  const row = {owner:tx.sender, revision:revision+1n, checkpoint};
  if (previous) table.owner.update(row);
  else table.insert(row);
  return {revision:row.revision.toString(), checkpoint};
}
