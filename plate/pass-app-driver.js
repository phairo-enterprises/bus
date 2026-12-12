import {canonicalJson} from '../local-world/cards/referee/state/canonical-json.js';
import {replayDigest} from './replay-digest.js';

// A bounded baseline personality fitted to the current driver's recent inputs.
// Reverse and gear transitions start a new control regime.
export const recentDriver={
  id:'max.driver.recent-controls.v1',
  revision:1, parameters:{recentWindow:4}, label:'Weighted recent',
  propose(inputs,horizonMs){
    if(!inputs.length)return null;
    const current=inputs.at(-1),gear=current[1];
    const sums=[0,0,0,0];
    let weight=0;
    for(let i=inputs.length-1;i>=Math.max(0,inputs.length-4);i--){
      const row=inputs[i];
      if(row[1]!==gear)break;
      const importance=(4-(inputs.length-1-i))*row[0];
      for(let k=0;k<sums.length;k++)sums[k]+=row[k+2]*importance;
      weight+=importance;
    }
    return [horizonMs,gear,...sums.map(sum=>Math.round(sum/weight)||0)];
  }
};

// Only virtual inputs already admitted by the fitted CMC enter a proposal.
export const strawmanDriver = {
  id:'max.driver.hold-last.v1', revision:1, parameters:{recentWindow:1}, label:'Strawman · hold last',
  propose(inputs,horizonMs) {
    return inputs.length ? [horizonMs,...inputs.at(-1).slice(1)] : null;
  }
};

export const localDrivers = [recentDriver, strawmanDriver];

function identity(id, revision, parameters) {
  return {id, revision, parameters, parameterHash:replayDigest(canonicalJson(parameters))};
}

export function selectDriver(id = recentDriver.id) {
  const provider = localDrivers.find(driver=>driver.id===id);
  if (!provider) throw Error('Unsupported MAX driver · '+id);
  return provider;
}

export function pairing(component, driverId) {
  if (component.kind !== 'wf.ground-vehicle.v1') throw Error('Unsupported vehicle CMC · '+component.kind);
  const provider = selectDriver(driverId);
  return {
    cmc:identity(component.kind,1,component),
    driver:identity(provider.id,provider.revision,provider.parameters)
  };
}
