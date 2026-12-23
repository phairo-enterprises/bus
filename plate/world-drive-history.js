// Exact World revisions only. The original pair differs by the Gravy
// selection on attached plates. The title, registration and surveyed
// crest fix changed the stamp. The registered routes remeasured exactly.
// Old collision windows keep their original semantics in the replay
// reader. Each step must still reproduce its own recorded body proof.
const parked='be190eff0974d954644b4cfbdfacf56864fb82fdbac134cc672e43e0bf0653bf';
const attached='06d560153107a8ff87d33fb214824bb045571be76c9ad684858ac8a3816ea8d1';
// World saves captured after title restoration, before the crest fix.
// Their 25 original movement proofs and remeasured routes also match.
const title='30710100b21ab541620c374b74c430ac570c2f3540937ec55683d419e3ecbe8e';
const restored='87b572d839ca8e113f53a2b1d35c2c43061f96eddeec6b5e5cd96ad3c690921e';
// The district lost only an unused aircraft builder and its cockpit branch.
// The measured World, controls, contacts and registered route rows are identical.
const polygonFleet='553360cc285d9fa61c6153aa3857d29820d0c97822282951390ea7b26e8f2b1b';
// Free spawn now lends the main body to the Atlas. The previous World
// registration remeasures with identical controls, strides and contacts.
const mainAtlas='f9b6a5bc6906ed5c24fc6d4a3c8f3af5789ec65e341e52cdc571b4f1e63322bd';
export function priorEnvironments({mapId,revision}){
  const revisions=revision===mainAtlas?[attached,parked,title,restored,polygonFleet]:
    revision===polygonFleet?[attached,parked,title,restored]:
    revision===restored?[attached,parked,title]:
    revision===attached?[parked]:revision===parked?[attached]:[];
  return revisions.map(revision=>({mapId,revision}));
}
export function pairedEnvironment(environment){
  return priorEnvironments(environment)[0];
}
export function matchesEnvironment(saved,current){
  if(!saved || saved.mapId!==current.mapId)return false;
  return saved.revision===current.revision ||
    priorEnvironments(current).some(prior=>saved.revision===prior.revision);
}
