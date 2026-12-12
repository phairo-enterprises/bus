import {resolveMark} from './pass-app-marks.js';

function ranges(offsets) {
  const result=[];
  for (const offset of offsets) {
    const last=result.at(-1);
    if (last && offset===last[1]+1) last[1]=offset;
    else result.push([offset,offset]);
  }
  return result;
}

// Record offsets are absolute. A corrected clock can run between two earlier
// offsets and a single slot can contain declarations at different clocks.
export function evidenceExcerpt({trip,segment},mark,{record,raw,pages,revision,rangeInfo}) {
  if (mark.trip!==trip || mark.segment!==segment || mark.ends.length!==2)
    throw Error('Select an interval in the current segment.');
  const [first,last]=resolveMark(mark,record,raw);
  if (last<=first) throw Error('Invalid excerpt interval.');
  const fromMs=mark.ends[0].tMs,toMs=mark.ends[1].tMs;
  const selections=[],selected=new Set();
  for (let i=first;i<=last;i++) {
    const row=record.sampleRow(i);
    if (!row) continue;
    selections.push({offset:row.index,tMs:row.point.tMs});
    selected.add(row.index+'/'+row.point.tMs);
  }
  const displayed=new Set();
  for (const [i,t] of record.sampleTimes.entries()) {
    if ((t===fromMs || t===toMs) && record.sampleRow(i)) displayed.add(record.sampleRow(i).index+'/'+t);
  }
  const observations=[],omitted=[],partial=[];
  for (const {index,alternatives,...primary} of raw) {
    const candidates=[];
    for (const [slot,source] of [primary,...alternatives??[]].entries()) {
      const time=source.point.tMs;
      // Include competing declarations at an interior clock, but respect the
      // exact endpoint of an unmerged duplicate timestamp.
      if (selected.has(index+'/'+time) || time>fromMs && time<toMs ||
          (time===fromMs || time===toMs) && !displayed.has(index+'/'+time))
        candidates.push({slot,source});
    }
    if (candidates.length) {
      observations.push({index,candidates});
      if (candidates.length!==1+(alternatives?.length??0)) partial.push(index);
    } else omitted.push(index);
  }
  const included=new Set(record.fitIntervals.filter(span=>span.end>=fromMs && span.first<=toMs).map(span=>span.hash));
  const replay=pages.filter(page=>included.has(page.artifact.hash)).map(({start,artifact})=>({
    start,revision:artifact.hash,parent:artifact.parentHash,component:artifact.component
  }));
  return {schema:'wf.max.passapp.excerpt.v1',completeTrip:false,trip,segment,sourceRevision:revision,revisionScope:rangeInfo?'loaded range':'segment',
    interval:mark.ends,omitted:{otherSegments:true,unreadRangesInclusive:rangeInfo?[
      [rangeInfo.first,rangeInfo.start-1],[rangeInfo.end+1,rangeInfo.last]].filter(([a,b])=>a<=b):[],
      offsetRangesInclusive:ranges(omitted),partialOffsets:partial},
    selections,observations,replay};
}

export function downloadExcerpt(vehicle,mark,snapshot) {
  const data=evidenceExcerpt(vehicle,mark,snapshot);
  const blob=new Blob([JSON.stringify(data)],{type:'application/json'});
  const link=document.createElement('a'),url=URL.createObjectURL(blob);
  link.download='max-excerpt-'+data.trip+'-'+data.segment+'-'+mark.id.slice(0,12)+'.json';
  link.href=url;
  try { link.click(); } finally { setTimeout(()=>URL.revokeObjectURL(url),60000); }
  return data.observations.length;
}
