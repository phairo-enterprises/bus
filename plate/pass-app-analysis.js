import {canonicalJson} from '../local-world/cards/referee/state/canonical-json.js';
import {createForecastSampler,replayResidual} from './character-path-replay.js';
import {localDrivers,pairing} from './pass-app-driver.js';
import {library} from './pass-app-library.js';
import {sameDeclaration} from './pass-app-observations.js';
import {consumedEvent,restoreEvent} from './pass-app-predictions.js';
import {replayDigest} from './replay-digest.js';

const digest=value=>replayDigest(canonicalJson(value));
const same=(a,b)=>canonicalJson(a)===canonicalJson(b);
const clocks=['timeOrigin','timeBase','clock'];
const frames=['frame','referenceFrame','coordinateFrame'];
const units={tMs:'ms',xMm:'mm',yMm:'mm',zMm:'mm',yawMrad:'mrad'};

// A saved segment uses the Comma local basis by default. Explicitly incompatible
// declarations disqualify the observation. No inferred epoch or interpolation.
function compatible(row,origin) {
  const basisFrame=frames.map(name=>origin?.point?.[name]??origin?.metadata?.[name]).find(f=>f!=null);
  for (const source of [row.metadata,row.point,origin?.metadata,origin?.point]) {
    if (!source) continue;
    if (source.units && (typeof source.units!=='object' ||
      Object.keys(units).some(k=>source.units[k]!=null && source.units[k]!==units[k]))) return false;
    for (const name of frames) {
      const f=source[name];
      if (f==null) continue;
      if (f.scope!=='segment' || JSON.stringify(f.axes)!=='["forward","right","up"]' ||
          basisFrame && !sameDeclaration(f,basisFrame)) return false;
    }
    for (const name of clocks) {
      const basis=origin?.point?.[name]??origin?.metadata?.[name];
      if (source[name]!==undefined && !sameDeclaration(source[name],basis)) return false;
    }
  }
  return true;
}

export function scorePrediction(vehicle,event,observations) {
  const predictor=restoreEvent(vehicle,event),from=event.forecast.fromMs,end=event.forecast.predicted.tMs;
  const origin=observations.find(row=>row.point.tMs===from);
  const scores=[];
  for (const row of observations) {
    const t=row.point.tMs;
    if (t<=from || t>end) continue;
    const error=compatible(row,origin)?replayResidual(predictor.at(t),row.point):null;
    scores.push({horizon:t-from,offset:row.index,error:error && Object.values(error).some(v=>v!==null)?error:null});
  }
  const covered=new Set(scores.filter(row=>row.error).map(row=>row.horizon));
  return {id:event.id,from,horizon:event.horizonMs,covered:covered.size,scores,endpoint:covered.has(event.horizonMs)};
}

function pathOf(predictor) {
  const points=[],{fromMs,predicted}=predictor.forecast;
  for (let t=fromMs;t<predicted.tMs;t+=100) points.push(predictor.at(t));
  points.push(predictor.at(predicted.tMs));
  return points;
}

export function compareDrivers(vehicle,event) {
  // The existing confirmed event selects the exact seed and limits, independent
  // of the live provider or the current corrected fit.
  restoreEvent(vehicle,event);
  const body={schema:'wf.max.passapp.comparison.v1',basis:event.id,
    alternatives:localDrivers.map(driver=>{
      const proposal=createForecastSampler(event.page,driver,event.horizonMs);
      if (!proposal || !same(proposal.seed,event.seed)) throw Error('No compatible proposal · '+driver.id);
      const candidate=consumedEvent(vehicle,{...proposal,page:event.page,modules:pairing(event.page.component,driver.id)},event.observations);
      return {candidate,path:pathOf(proposal)};
    })};
  return {...body,id:digest(body)};
}

export function verifyComparison(vehicle,comparison,basis) {
  const {id,...body}=comparison;
  if (digest(body)!==id || body.schema!=='wf.max.passapp.comparison.v1' || body.basis!==basis?.id || body.alternatives.length<2)
    throw Error('Comparison or retained source unavailable.');
  restoreEvent(vehicle,basis);
  for (const {candidate,path} of body.alternatives) {
    const restored=restoreEvent(vehicle,candidate);
    if (candidate.page.hash!==basis.page.hash || candidate.observations!==basis.observations ||
        !same(basis.seed,candidate.seed) || candidate.horizonMs!==basis.horizonMs || !same(path,pathOf(restored)))
      throw Error('Comparison requires a common seed, revision and horizon.');
  }
  return comparison;
}

export function driveAnalysis(vehicle,snapshot,announce,current) {
  const key=[vehicle.trip,vehicle.segment];
  let index=-1,ticket=0;
  function basis() {
    const event=snapshot().selected;
    if (!event) throw Error('Select a retained prediction first.');
    return event;
  }
  function display(data) {
    const event=snapshot().events?.find(e=>e.id===data.basis);
    const {alternatives}=verifyComparison(vehicle,data,event);
    const lines=['Counterfactual · source '+event.page.hash.slice(0,12)+' · '+event.horizonMs+' ms · seed '+event.seed.time+' ms',
      'Path · local forward/right/up (mm) every 100 ms plus endpoint'];
    for (const {candidate,path} of alternatives) lines.push(
      candidate.modules.driver.id+' r'+candidate.modules.driver.revision+' · control '+candidate.returned.join(' / '),
      path.map(p=>[p.xMm,p.yMm,p.zMm].join('/')).join(' → '));
    announce(lines.join('\n'));
  }
  return {
    score(){
      const {observations}=snapshot(),event=basis();
      const computed=scorePrediction(vehicle,event,observations);
      const lines=['Prediction '+event.id.slice(0,12)+' · '+computed.covered+' observed horizon'+(computed.covered===1?'':'s')+' / '+computed.horizon+
        ' integer milliseconds · endpoint '+(computed.endpoint?'scored':'unscored'),
        'Errors · horizontal mm / height mm / heading mrad · absent horizons unscored'];
      for (const {horizon,offset,error} of computed.scores)
        lines.push('+'+horizon+' ms · #'+offset+' · '+(error?Object.values(error).map(x=>x??'unknown').join(' / '):'unscored'));
      announce(lines.join('\n'));
    },
    async compare(){
      const token=++ticket,data=compareDrivers(vehicle,basis());
      const list=await library('comparisons',key,(prior=[])=>prior.some(c=>c.id===data.id)?prior:[...prior,data],current);
      if (!current() || ticket!==token) return;
      index=list.findIndex(c=>c.id===data.id);
      display(list[index]);
    },
    async reopen(){
      const token=++ticket,list=await library('comparisons',key);
      if (!current() || ticket!==token) return;
      if (!list?.length) throw Error('No saved comparisons for the segment.');
      index=(index+1)%list.length;
      display(list[index]);
    }
  };
}
