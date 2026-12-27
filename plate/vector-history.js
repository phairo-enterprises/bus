// Reader for VectorJournal.export. Never align car trip time to a phone clock
// or infer a sensor time from a rounded number, a callback or a sample ID.
export const vectorSchema='wf.max.vector-traversal.v1';
const modes={car:'Car',walk:'Human on Foot · Walk',run:'Human on Foot · Run',uncertain:'Uncertain'};
const validMode=m=>typeof m==='string' && Object.hasOwn(modes,m);
const integer=(n,low=0,high=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n) && n>=low && n<=high;
const nonnegative=n=>Number.isFinite(n) && n>=0;
function check(ok,what){
  if(!ok)throw Error('Invalid Vector Traversal '+what+'.');
}

// JSON.parse already checked the grammar. Read the original integer tokens
// even on WebViews without reviver context.source. Skip quoted values, reject
// duplicate or aliased keys and keep ns as decimal strings in the projection.
function* sensorTimes(text){
  const stack=[];
  for(const [token,key,colon,n] of text.matchAll(/[{}]|"((?:[^"\\]|\\.)*)"(\s*:\s*)?([0-9.eE+-]+)?/g)){
    if(token==='{'){check(stack.length<16,'nesting');stack.push(new Set());}
    else if(token==='}')stack.pop();
    else if(colon){
      const names=stack.at(-1);
      check(!key.includes('\\') && !names.has(key),'field');
      names.add(key);
      if(key==='observedElapsedNs'){
        check(/^(0|[1-9]\d{0,18})$/.test(n) && BigInt(n)<=9223372036854775807n,'sensor nanoseconds');
        yield n;
      }
    }
  }
}

function checkCar(e,start){
  const {trip,segment,index,point,requestedElapsedMs:sent,receivedElapsedMs:received,ageMs:age}=e;
  check(typeof trip==='string' && /^[a-f0-9]{32}$/.test(trip) && integer(segment,0,0xffffffff) &&
    integer(index,0,0xfffffffe) && e.sampleId===trip+'/'+segment+'/'+index && integer(point?.tMs) &&
    [point.xMm,point.yMm,point.zMm].every(n=>integer(n,-2147483648,2147483647)) &&
    integer(point.yawMrad,-3142,3142),'car sample');
  if(e.clock==='live'){
    check(integer(sent,start,received) && (age===undefined?sent-start>=1500:integer(age,0,1499)) &&
      received-sent+(age??0)<1500 && sent-start-(age??0)===e.ms,'live car clock');
  }else check(e.clock==='between-anchors' && sent===undefined && age===undefined,'archive clock');
}

function checkSensor(e,data,ns){
  check(ns!==undefined && typeof e.observedElapsedNs==='number' &&
    e.sampleId===data.frame+'/'+e.kind+'/'+ns &&
    BigInt(ns)/1000000n-BigInt(data.startElapsedMs)===BigInt(e.ms),'sensor identity or clock');
  e.observedElapsedNs=ns;
  if(e.kind==='step'){
    check(['detector','counter','accelerometer'].includes(e.source) && integer(e.count,1),'step');
  }else{
    check(integer(e.spanMs) && nonnegative(e.accuracyM) && nonnegative(e.distanceM) &&
      Number.isSafeInteger(e.dxMm) && Number.isSafeInteger(e.dyMm) && typeof e.mock==='boolean' &&
      (e.speedMps===undefined || nonnegative(e.speedMps)) &&
      (e.eastMm===undefined && e.northMm===undefined ||
        Number.isSafeInteger(e.eastMm) && Number.isSafeInteger(e.northMm)),'GPS observation');
  }
}

export function readVectorHistory(data,text){
  const {frame,segments,corrections,observations,durationMs:end,startElapsedMs:start}=data;
  check(data.schema===vectorSchema && typeof frame==='string' &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(frame) &&
    data.source==='recorded' && data.visibility==='private' && data.humanLeague==='unverified' &&
    data.humanLeagueEligible===false && data.ranked===false && typeof data.complete==='boolean' &&
    integer(start) && integer(data.startEpochMs) && integer(end,0,Number.MAX_SAFE_INTEGER-start) &&
    integer(data.missing) && [segments,observations,corrections].every(Array.isArray),'header');
  for(const [i,edit] of corrections.entries()){
    check(edit?.frame===frame && edit.revision===i+1 && integer(edit.editedEpochMs) &&
      integer(edit.fromMs) && integer(edit.toMs,edit.fromMs+1,end) &&
      (validMode(edit.mode) || edit.mode==='auto'),'correction');
  }
  const times=sensorTimes(text),ids=new Set();
  for(const e of observations){
    check(integer(e?.ms,0,end-1) && integer(e.receivedElapsedMs,start+e.ms),'observation time');
    if(e.kind==='link'){
      check(['connected','waiting','disconnected','permission','stale'].includes(e.state) &&
        e.receivedElapsedMs-start===e.ms,'link');
      continue;
    }
    if(e.kind==='car')checkCar(e,start);
    else if(e.kind==='step' || e.kind==='gps')checkSensor(e,data,times.next().value);
    else throw Error('Unknown Vector Traversal observation.');
    check(!ids.has(e.sampleId),'duplicate sample');
    ids.add(e.sampleId);
  }
  check(times.next().done,'sensor timestamp count');

  // Backfill arrives after live tips. Sort a copy by the recorder's session
  // projection, leaving the observation order and the original bytes intact.
  const ordered=observations.slice().sort((a,b)=>a.ms-b.ms);
  const gaps=[],holes=[],anchors=[],links=[],retired=new Set();
  let last,missing=0,changes=0;
  for(const e of ordered){
    if(e.kind==='link')links.push(e);
    if(e.kind!=='car')continue;
    const same=last && e.trip===last.trip && e.segment===last.segment;
    const changed=!!last && !same;
    check((e.sourceChanged??false)===changed && !retired.has(e.trip) && (!last || e.ms>last.ms),'car sequence');
    if(same){
      check(e.index>last.index && e.point.tMs>last.point.tMs,'car order');
      if(e.index>last.index+1){
        missing+=e.index-last.index-1;
        const range=e.trip+'/'+e.segment+'/'+(last.index+1)+(e.index===last.index+2?'':'–'+(e.index-1));
        const gap={ms:last.ms,until:e.ms,label:'Missing car samples '+range+
          ' · between '+last.ms+' and '+e.ms+' session ms'};
        holes.push(gap);gaps.push(gap);
      }
    }else{
      check(e.clock==='live' && (!last || last.clock==='live') &&
        (e.trip!==last?.trip || e.segment>last.segment),'car source');
      if(last && last.trip!==e.trip)retired.add(last.trip);
      if(changed)changes++;
    }
    last=e;
  }
  check((!last || last.clock==='live') && changes===data.sourceChanges &&
    (!data.complete || missing===data.missing),'coverage counts');

  // VectorTimeline.count arms an exit on Car and consumes it on the
  // first Walk/Run even across Uncertain spans. A label alone supplies no fix.
  let cursor=0,at=0,armed=false,car,previous,running=false,bouts=0;
  for(const span of segments){
    check(span?.fromMs===at && integer(span.toMs,at+1,end) && validMode(span.mode) &&
      typeof span.corrected==='boolean' &&
      span.domain===(['walk','run'].includes(span.mode)?'human-on-foot':span.mode),'interval');
    const {mode,toMs}=span;
    if(mode==='car' && previous!=='car')car=undefined;
    previous=mode;
    let step;
    while(cursor<ordered.length && ordered[cursor].ms<toMs){
      const event=ordered[cursor++];
      if(mode==='car' && event.kind==='car')car=event;
      if(event.kind==='step' && (!step || BigInt(event.observedElapsedNs)<BigInt(step.observedElapsedNs)))step=event;
    }
    if(mode==='uncertain'){
      gaps.push({ms:at,label:'Uncertain · ['+at+', '+toMs+') session ms'});
      if(toMs-at>4000)running=false;
    }else if(mode==='car'){
      armed=true;running=false;
    }else{
      if(armed)anchors.push({ms:step?.ms??at,car,step,span});
      armed=false;
      if(mode==='run' && !running)bouts++;
      running=mode==='run';
    }
    at=toMs;
  }
  check(at===end && data.exits===anchors.length && data.runningBouts===bouts &&
    data.current===(segments.at(-1)?.mode??'uncertain'),'timeline totals');
  return {data,anchors,links,missing,holes,gaps:gaps.sort((a,b)=>a.ms-b.ms)};
}

// A time cursor over recorded intervals. Coordinates stay in their original
// frames. Neither the car nor the person moves across a gap by interpolation.
function atTime(rows,time,key='ms'){
  let lo=0,hi=rows.length;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(rows[mid][key]<=time)lo=mid+1;else hi=mid;
  }
  return lo-1;
}

export function vectorHistoryPanel({data,anchors,gaps,links,missing,holes},filename){
  const {segments,durationMs:end}=data,content=document.createElement('div');
  const line=()=>{
    const p=document.createElement('p');
    p.style.cssText='white-space:pre-line;overflow-wrap:anywhere';
    content.append(p);
    return p;
  };
  const label=line(),bar=document.createElement('progress');
  bar.max=end || 1;bar.setAttribute('aria-label','Session replay');content.append(bar);
  const readout=line(),exits=line(),coverage=line();
  label.textContent=filename+' · Private · Unverified · Unranked'+(data.complete?'':' · Interrupted')+
    '\nEstimated exits '+anchors.length+' · Running bouts '+data.runningBouts+' · Missing car samples '+missing+
    (data.missing===missing?'':' · Last checkpoint reported '+data.missing);
  let time=0,index=0,exitPage=-1,gapPage=-1;
  function paint(ms,playing){
    time=ms;bar.value=time;
    index=atTime(segments,time,'fromMs');
    const current=segments[index],link=links[atTime(links,time)],hole=holes[atTime(holes,time)];
    readout.textContent=(playing?'Playing':'Paused')+' · Session '+ms+' / '+end+' ms · '+
      (current?modes[current.mode]+(current.corrected?' · Corrected':''):'No intervals')+
      (link?' · Link '+link.state:'')+(hole && ms>hole.ms && ms<hole.until?' · Car sample gap':'');
    const a=Math.floor(Math.max(0,atTime(anchors,time))/2)*2;
    const g=Math.floor(Math.max(0,atTime(gaps,time))/4)*4;
    if(a!==exitPage)exits.textContent=anchors.slice(a,a+2).map(({car,step,span})=>[
      'Car → '+modes[span.mode]+' · inferred'+(span.corrected?' · corrected label':''),
      car?car.sampleId+' · '+car.point.tMs+' trip ms · '+car.ms+' session ms ('+
        (car.clock==='between-anchors'?'archive estimate':car.ageMs===undefined?'request time':'live estimate')+')':'Car sample unavailable',
      step?'Step '+step.observedElapsedNs+' phone elapsed ns · '+step.ms+' session ms':'Step time unavailable'
    ].join('\n')).join('\n');
    if(g!==gapPage)coverage.textContent=gaps.slice(g,g+4).map(row=>row.label).join('\n');
    exitPage=a;gapPage=g;
  }
  function actions(jump){
    const items=[];
    if(segments.length>1){
      for(const direction of [-1,1]){
        const next=direction>0;
        items.push({id:next?'next-segment':'prev-segment',label:next?'Next interval':'Previous interval',
          run:()=>jump(segments[Math.max(0,Math.min(segments.length-1,index+direction))].fromMs)});
      }
    }
    function cycle(rows,id,label){
      if(rows.length)items.push({id,label,run:()=>jump(rows[(atTime(rows,time)+1)%rows.length].ms)});
    }
    cycle(anchors,'handoff','Next Car → Foot');
    cycle(gaps,'coverage','Next coverage gap');
    return items;
  }
  return {content,paint,actions};
}
