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
// Only the engine-tutorial map now queues manual Gravy taps. Remeasuring
// every World route and comparing the 180-tick saved sweep found no change
// to the World rows. Keep the tutorial itself outside that equivalence.
const tutorialInput='69874af897f8225c0164ed681971339db0e112191485a014c69e2d85b5f53286';
// Only the World recording reader can select the earlier program for
// imported proofs. The retired network has its own unchanged measured key.
const signedDrive='6379c34be76443401942993089ebb695a3310a218c200c9a825adf6ce2288fa2';
// Timed Rat Race presses change the runtime digest. The same signed drive
// still steps the admitted inputs. Keep other maps and writers distinct.
const timedTurns='405f14df564ef0a9ab5ae8b72d0dec6b5ba2801f3bb05d596fe50a5b0b62ee0e';
// The optional earned move and the Subgame Zero visit change the scene
// stamp. Ordinary World inputs matched both signed writers for 180 steps
// and 1,280 surveyed ground and air samples. No other writer is inferred.
const studioVisit='10c676a7c6d02ed945b0c8e8f67c264833b4bf8b208aabe2b754be9edecdf3f4';
// Carrying the same rider through the registered game cabinets changes
// the source stamp again. The ordinary World sweeps and survey proofs
// matched all three signed writers, including the parked Studio build.
const cabinetVisit='b3b7799051d6ebdb3669ed99c52ed3dacaf9e98451fbcef3b33364c96cd2b260';
// A direct tutorial return keeps the original actor. Optional phone gait
// supplies ordinary recorded input. With no phone the 180-step World sweep
// retained every body and every exact movement step.
const phoneVisit='b99553ae8eacb66f06c0dab20cc884e83846ed76b7437059b66291e7ea4ef36b';
// This website retains registered v14 controls. Choose the signed
// drive only for writers measured with that distinct ground response.
const webVisit='b09b8d90c6dc896886091c2bcc30d4d65148fdb380df2db618b7b35e737ed4bd';
// Geometry and default v14 replay are unchanged. Only explicitly tagged
// continuous-World steps use the distinct component in the native reader.
const continuousVisit='669d9b5f59817d3c5eb7da0b0a5af0a0e3d6243d2581fbd87381e67e438cb291';
export function usesSignedGround(writer){
  return writer===signedDrive || writer===timedTurns || writer===studioVisit ||
    writer===cabinetVisit || writer===phoneVisit;
}
export function usesWorldDriveProgram(current,writer){
  if(current===continuousVisit)return writer===continuousVisit || usesWorldDriveProgram(webVisit,writer);
  if(current===webVisit)return writer===webVisit || writer===tutorialInput || writer===mainAtlas;
  if(current===phoneVisit && usesWorldDriveProgram(cabinetVisit,writer))return true;
  return current===writer || (current===timedTurns && writer===signedDrive) ||
    (current===studioVisit && (writer===timedTurns || writer===signedDrive)) ||
    (current===cabinetVisit && (writer===studioVisit || writer===timedTurns || writer===signedDrive));
}
export function measuredScene({mapId,revision}){
  return mapId==='backup-strats' && (revision===continuousVisit || revision===webVisit || usesWorldDriveProgram(revision,signedDrive)) ? tutorialInput : revision;
}
export function priorEnvironments({mapId,revision}){
  if(revision===continuousVisit && mapId==='backup-strats'){
    const previous={mapId,revision:webVisit};
    return [...priorEnvironments(previous),previous];
  }
  if(revision===webVisit && mapId==='backup-strats'){
    const previous={mapId,revision:phoneVisit};
    return [...priorEnvironments(previous),previous];
  }
  if(revision===phoneVisit && mapId==='backup-strats'){
    const previous={mapId,revision:cabinetVisit};
    return [...priorEnvironments(previous),previous];
  }
  if(revision===cabinetVisit && mapId==='backup-strats'){
    const previous={mapId,revision:studioVisit};
    return [...priorEnvironments(previous),previous];
  }
  if((revision===studioVisit || revision===timedTurns) && mapId==='backup-strats'){
    const previous={mapId,revision:revision===studioVisit?timedTurns:signedDrive};
    return [...priorEnvironments(previous),previous];
  }
  if(revision===signedDrive && mapId==='backup-strats'){
    const previous={mapId,revision:tutorialInput};
    return [...priorEnvironments(previous),previous];
  }
  if(revision===tutorialInput && mapId!=='engine-tutorial'){
    const previous={mapId,revision:mainAtlas};
    return [...priorEnvironments(previous),previous];
  }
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
