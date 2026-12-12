import {maximumReplayIntervalMs,replayResidual} from './character-path-replay.js';

const finite=Number.isFinite;
const known=value=>value??'unknown';
const detail=value=>JSON.stringify(value)??'missing';
const sourceKey=row=>row.point?.sourceLineage??row.point?.lineage??row.metadata?.sourceLineage??
  row.metadata?.lineage??row.metadata?.sourceId??null;
const declaration=row=>[row.source??'source unknown',row.metadata && detail(row.metadata)].filter(Boolean).join(' · ');

function differences(a,b,path='') {
  if (a===b) return [];
  if (!a || !b || typeof a!=='object' || typeof b!=='object')
    return [path+' '+detail(a)+' → '+detail(b)];
  return [...new Set([...Object.keys(a),...Object.keys(b)])].flatMap(k=>differences(a[k],b[k],path?path+'.'+k:k));
}

export function inspection(raw,row) {
  if (!row) throw Error('Select an observation first.');
  const lines=['Selected offset '+row.index+' · '+row.point.tMs+' ms · '+detail(row.point)];
  // Keep repeated declarations visible without counting a copied observation
  // as independent agreement. Distinct offsets can share the same timestamp.
  const lineages=new Map();
  function group(key,index) {
    const lineage=key==null?'offset '+index+' · origin unknown':detail(key);
    if (!lineages.has(lineage)) lineages.set(lineage,[]);
    return lineages.get(lineage);
  }
  for (const original of raw) {
    for (const candidate of [original,...original.alternatives??[]]) {
      if (original.index!==row.index && candidate.point.tMs!==row.point.tMs) continue;
      const key=sourceKey(candidate);
      const fields=differences(row.point,candidate.point);
      const values=group(key,original.index);
      values.push('Offset '+original.index+' · '+declaration(candidate)+' · '+(fields.join(', ')||'matching fields'));
      for (const corroboration of candidate.corroborations??[])
        group(sourceKey(corroboration)??key,original.index).push('Corroboration · '+declaration(corroboration));
    }
  }
  for (const [lineage,values] of lineages) lines.push('Lineage · '+lineage,...new Set(values));
  return lines.join('\n');
}

export function driveBoundaries(record,raw,problems=[]) {
  const result=new Map(),firstAt=new Map();
  function add(t,index,kind,reason) {
    const id=t+'/'+index;
    if (!result.has(id)) result.set(id,{time:t,index,kinds:new Set(),reasons:new Set()});
    const entry=result.get(id);
    entry.kinds.add(kind);
    entry.reasons.add(reason);
  }
  const conflicts=new Set(raw.filter(row=>row.alternatives?.length).map(row=>row.index));
  let prior;
  for (const [index,t] of record.sampleTimes.entries()) {
    if (!firstAt.has(t)) firstAt.set(t,index);
    const row=record.sampleRow(index);
    if (!row) continue;
    const note=(kind,reason)=>add(t,index,kind,reason);
    if (row.gapAfter!=null) note('gap',(row.index-row.gapAfter-1)+' missing offsets after '+row.gapAfter);
    if (prior) {
      const ms=t-prior.point.tMs,delta=(row.order??row.index)-(prior.order??prior.index);
      const limit=prior.source==='Comma capture' && row.source==='Comma capture'?749:maximumReplayIntervalMs;
      if (delta>1) note('gap',(delta-1)+' missing offsets after '+prior.index);
      if (delta<1 && !(ms===0 && row.order!=null && delta===0))
        note('gap','Nonconsecutive source order · cause unknown');
      if (ms>limit) note('gap',ms+' ms between observations · continuity limit '+limit+' ms');
      if (!ms) note('conflict','Repeated observation clock');
    }
    if (row.alternatives?.length || conflicts.has(row.index)) note('conflict','Competing observations at offset '+row.index);
    if (!finite(row.point.xMm) || !finite(row.point.yMm)) note('gap','Missing horizontal position');
    for (const reason of [row.metadata?.gapReason,row.point.gapReason,row.metadata?.breakReason,row.point.breakReason])
      if (reason) note('gap','Declared · '+detail(reason));
    prior=row;
  }
  const boundary=(t,kind,reason)=>add(t,firstAt.get(t)??null,kind,reason);
  let end;
  for (const fit of record.fitIntervals) {
    if (end!=null && fit.first>end) boundary(fit.first,'gap','Fit discontinuity · cause unknown');
    boundary(fit.first,'fit','Fit start · '+fit.hash.slice(0,12));
    boundary(fit.end,'fit','Fit end · '+fit.hash.slice(0,12));
    end=fit.end;
  }
  for (const problem of problems) {
    const time=Number(/^(\d+) ms/.exec(problem)?.[1]);
    if (firstAt.has(time)) boundary(time,'gap',problem);
  }
  if (record.forecast) {
    boundary(record.forecast.fromMs,'forecast','Forecast start');
    boundary(record.forecast.predicted.tMs,'forecast','Forecast end');
  }
  return [...result.values()].sort((a,b)=>a.time-b.time || a.index-b.index);
}

const errorText=e=>'horizontal '+known(e.horizontalMm)+' mm · height '+known(e.verticalMm)+' mm · heading '+known(e.headingMrad)+' mrad';
export function residualTrace(record) {
  const result=[];
  for (const [index,time] of record.sampleTimes.entries()) {
    const row=record.sampleRow(index);
    if (!row) continue;
    const {fitted,derivedInput}=record.at(time,index);
    const error=replayResidual(fitted,row.point);
    if (!error || Object.values(error).every(v=>v===null)) continue;
    result.push({time,index,offset:row.index,error,input:derivedInput?.input});
  }
  return result;
}

export function driveInspector(snapshot,playback,announce) {
  let last,events,trace,filter=0;
  const filters=['all','gap','conflict','fit','forecast'];
  function jump(list,direction) {
    const {frame}=snapshot();
    if (!list.length || !frame) throw Error('No matching positions in the selected segment.');
    const ahead=entry=>(entry.time-frame.time || entry.index-(frame.selectedIndex??0))*direction>0;
    const entry=direction>0?list.find(ahead)??list[0]:list.findLast(ahead)??list.at(-1);
    playback.repeat(null);
    if (entry.index!=null) playback.select(entry.index);
    else playback.seek(entry.time);
    return entry;
  }
  function refresh() {
    const next=snapshot();
    if (last!==next.record) {last=next.record;trace=events=null;}
    return next;
  }
  return {
    inspect(){
      const {frame,raw}=refresh();
      announce(inspection(raw,frame?.state.observation));
    },
    filter(){
      filter=(filter+1)%filters.length;
      announce('Boundary filter · '+filters[filter]);
    },
    boundary(direction){
      const {record,raw,problems}=refresh();
      events??=driveBoundaries(record,raw,problems);
      const match=jump(filter?events.filter(e=>e.kinds.has(filters[filter])):events,direction);
      announce(match.time+' ms · '+[...match.reasons].join(' · '));
    },
    mismatch(direction){
      const {record}=refresh();
      trace??=residualTrace(record);
      const rows=trace.filter(e=>Object.values(e.error).some(value=>value>0));
      const hit=jump(rows,direction),i=trace.indexOf(hit);
      const lines=['CMC residuals · '+rows.length+(rows.length===1?' discrepancy':' discrepancies')+' / '+trace.length+' paired observations'];
      for (const entry of trace.slice(Math.max(0,i-2),i+3))
        lines.push((entry===hit?'▶ ':'')+'#'+entry.offset+' · '+entry.time+' ms · '+errorText(entry.error)+
          ' · input '+(entry.input?.join(' / ')??'unavailable'));
      announce(lines.join('\n'));
    }
  };
}
