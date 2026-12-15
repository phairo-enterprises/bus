// Only the Gravy selection on attached World plates changed between
// these builds. The measured terrain, bounded collision kernel, presets
// and Demo routes are identical. No match for a third simulator revision.
const parked='be190eff0974d954644b4cfbdfacf56864fb82fdbac134cc672e43e0bf0653bf';
const attached='06d560153107a8ff87d33fb214824bb045571be76c9ad684858ac8a3816ea8d1';
export function pairedEnvironment({mapId,revision}){
  if(revision===parked)return {mapId,revision:attached};
  if(revision===attached)return {mapId,revision:parked};
}
export function matchesEnvironment(saved,current){
  if(!saved || saved.mapId!==current.mapId)return false;
  return saved.revision===current.revision ||
    (typeof saved.revision==='string' && saved.revision===pairedEnvironment(current)?.revision);
}
