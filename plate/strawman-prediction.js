// One track belongs to one admitted actor in one coordinate space. Observed
// positions and measured controls use separate streams. A prediction never
// enters the observation window, even when a receiver redraws it many times.
const version='wf.strawman/1';
const axes=['x','y','z'];
const windowSize=64, scoreWindow=12, maxPeriod=8;
const validTick=t=>Number.isSafeInteger(t) && t>=0;
const clamp=(v,limit)=>Math.max(-limit,Math.min(limit,v));
const round=(n,d)=>Math.sign(n)*Math.floor((Math.abs(n)+Math.floor(d/2))/d) || 0;

// A provider proposes the next control, expressed as a signed displacement
// and duration for a sparse pose or as a discrete axis for a race command.
// Fit and score only against earlier samples. Shorter explanations win ties.
// An old winning pattern loses its advantage as soon as the recent data turns.
function selectControl(samples,measured) {
  const end=samples.length;
  if(!end)return {provider:'rest/1',cycle:[[0,1]],loss:0};
  const first=Math.max(1,end-scoreWindow);
  let winner,loss=Infinity;
  // A stationary pose can be the final sparse report. Score only rest so
  // the reported loss belongs to the forecast actually used.
  const stopped=!measured && samples.at(-1)[0]===0;
  // A new periodic hypothesis needs two cycles. Every contender is tested
  // across the same suffix, falling back to the previous input before warmup.
  const periodLimit=stopped?0:Math.min(maxPeriod,Math.max(1,Math.floor(end/2)));
  for(let period=0;period<=periodLimit;period++){
    // Only continue/1 can win a tie. Later periods cannot beat zero loss.
    if(period>1 && loss===0)break;
    let score=0;
    for(let i=first;i<end;i++){
      const [value,span]=samples[i];
      const [delta,dt]=period ? samples[i>=period?i-period:i-1] : [0,1];
      // A sparse report may arrive after several turns of the proposed
      // cycle. Replay only earlier intervals, exactly as repeat/2 projects.
      const expected=measured ? delta : period>1 && i>=period && span>dt
        ? poseDisplacement(samples.slice(i-period,i),span) : round(delta*span,dt);
      score+=Math.abs(value-expected);
      if(period>1 && score>=loss)break;
    }
    if(score<loss || score===loss && period===1){
      loss=score;
      winner=period;
    }
  }
  return {provider:winner===0?'rest/1':winner===1?'continue/1':measured?'repeat/1':'repeat/2',
    cycle:winner?samples.slice(-winner):[[0,1]],loss};
}

function fit(rows,rules){
  const latest=rows.at(-1), measured=rules.kind==='controls';
  const samples=[];
  let status=measured?'measured':'unknown';
  // The first scored sample looks back at most maxPeriod intervals.
  // Retain all rows for late observations and rewind, but fit only this
  // suffix. A pose delta still reads the row just before the suffix.
  const first=Math.max(measured?0:1,rows.length-scoreWindow-maxPeriod);
  for(let i=first;i<rows.length;i++){
    const row=rows[i];
    if(measured){
      if(i && rows[i-1].tick!==row.tick-1)samples.length=0;
      samples.push([row.value,1]);
      continue;
    }
    const span=row.tick-rows[i-1].tick, delta=row.value-rows[i-1].value;
    // This is a bound for the cheap representation, not a legality ruling.
    // A relocation or an unobserved gap starts a fresh model at the actual
    // report. No fictitious walk is fitted across the discontinuity.
    if(span>rules.horizon*2 || Math.abs(delta)>span*rules.rate){
      samples.length=0;
      status=span>rules.horizon*2?'gap':'mismatch';
    }else{
      samples.push([delta,span]);
      status='compatible';
    }
  }
  return {...latest,status,...selectControl(samples,measured)};
}

// Sparse reports can span different numbers of ticks. Sum whole cycles
// first, then interpolate only the final unfinished interval.
function poseDisplacement(cycle,age){
  let duration=0,travel=0;
  for(const [delta,span] of cycle){duration+=span;travel+=delta;}
  let distance=Math.floor(age/duration)*travel;
  let remaining=age%duration;
  for(const [delta,span] of cycle){
    if(remaining<=span)return distance+round(delta*remaining,span);
    distance+=delta;
    remaining-=span;
  }
  return distance;
}

// A decision contains the actual versioned provider outputs. Replay never
// calls the provider, re-fits a model, or depends on later observations.
export function projectStrawman(decision,tick){
  if(decision?.version!==version || !validTick(tick))return null;
  const value={};
  for(const key of axes){
    const f=decision.fields[key];
    if(!f || tick<f.tick)continue;
    const age=tick-f.tick;
    if(age===0 || age>decision.horizon){value[key]=f.value;continue;}
    if(decision.kind==='controls'){
      value[key]=f.cycle[(age-1)%f.cycle.length][0];
    }else if(f.provider==='repeat/2'){
      value[key]=clamp(f.value+poseDisplacement(f.cycle,age),decision.limit);
    }else{
      // Archived repeat/1 poses extended only the first interval.
      const [delta,span]=f.cycle[0];
      const elapsed=f.duration===undefined?age:Math.min(age,f.duration);
      value[key]=clamp(f.value+round(delta*elapsed,span),decision.limit);
    }
  }
  return value;
}

// Ordered room reports can include a short measured horizontal displacement,
// expressed as travel over one horizon. Score both coordinates together so
// a turn cannot combine unrelated directions from different providers.
export function createRoomPredictor({actor,horizon,rate,limit}){
  const baseline=createStrawmanUpdater({actor,kind:'pose',horizon,rate,limit});
  const scores=[],offsets=[];
  let prior,selected,offset;
  function durationForMotion(){
    if(!scores.length)return null;
    let best=scores.reduce((sum,row)=>sum+row.baseline,0),winner=null;
    for(let duration=horizon;duration>=0;duration--){
      let sum=0;
      for(const row of scores)sum+=row.losses[duration];
      if(sum<best){best=sum;winner=duration;}
    }
    return winner;
  }
  function observe(tick,pose,motion,received){
    const {x,y,z}=pose;
    if(prior && tick<=prior.tick)return;
    if(baseline.observe(actor,tick,{x,y,z})!=='accepted')return;
    selected=baseline.decision();
    const {fields}=selected;
    const continuous=fields.x.status==='compatible' && fields.z.status==='compatible';
    const stationary=prior && x===prior.x && z===prior.z;
    if(!continuous)offsets.length=0;
    offsets.push(received-tick);
    if(offsets.length>scoreWindow)offsets.shift();
    offset=Math.min(...offsets);
    if(!motion || !prior?.motion || !continuous){
      scores.length=0;
    }else{
      // Compare only predictions available on the preceding report. Never
      // fit the preceding decision again using the newly arrived position.
      const age=Math.min(tick-prior.tick,horizon);
      const p=projectStrawman(prior.decision,prior.tick+age);
      const losses=new Float64Array(horizon+1);
      for(let duration=0;duration<=horizon;duration++){
        const t=Math.min(duration,age);
        const dx=clamp(prior.x+round(prior.motion[0]*t,horizon),limit)-x;
        const dz=clamp(prior.z+round(prior.motion[1]*t,horizon),limit)-z;
        losses[duration]=Math.hypot(dx,dz);
      }
      scores.push({losses,baseline:Math.hypot(p.x-x,p.z-z)});
      if(scores.length>scoreWindow)scores.shift();
    }
    prior={tick,x,z,motion,decision:selected};
    if(!motion || !continuous || stationary)return;
    // The sender and receiver clocks have unrelated origins. If delivery
    // varies by a whole report interval, keep the sparse forecast instead.
    if(Math.max(...offsets)-offset>=horizon)return;
    // A measured stop needs no training period. A moving candidate must
    // beat the incumbent on the same measured intervals.
    const duration=motion[0] || motion[1]?durationForMotion():0;
    if(duration===null)return;
    const velocity=(f,delta)=>({...f,provider:'velocity/1',cycle:[[delta,horizon]],duration,loss:null});
    selected={...selected,fields:{...fields,x:velocity(fields.x,motion[0]),z:velocity(fields.z,motion[1])}};
  }
  return {observe,get offset(){return offset;},decision:()=>structuredClone(selected),at:tick=>projectStrawman(selected,tick)};
}

export function createStrawmanUpdater({actor,kind,horizon,limit=1,rate=1}){
  if(typeof actor!=='string' || !actor || !['controls','pose'].includes(kind) ||
     !Number.isSafeInteger(horizon) || horizon<1 || horizon>1200 ||
     !Number.isSafeInteger(limit) || limit<1 || limit>1_000_000_000 ||
     !Number.isSafeInteger(rate) || rate<1 || rate>1_000_000 ||
     kind==='controls' && limit!==1)throw TypeError('Invalid Strawman stream.');
  const rules={actor,kind,horizon,limit,rate},history={x:[],y:[],z:[]};
  const fields={};
  let revision=0,proposal=null;
  function observe(id,tick,value){
    if(id!==actor || !validTick(tick) || !value || typeof value!=='object')return 'invalid';
    const keys=Object.keys(value),changed=[];
    if(!keys.length)return 'invalid';
    for(const key of keys){
      if(!axes.includes(key) || !Number.isSafeInteger(value[key]) || Math.abs(value[key])>limit)return 'invalid';
      const rows=history[key];
      if(rows.length===windowSize && tick<rows[0].tick)return 'expired';
      const pos=rows.findLastIndex(row=>row.tick<=tick);
      if(pos>=0 && rows[pos].tick===tick){
        if(rows[pos].value!==value[key])return 'conflict';
      }else changed.push({key,pos});
    }
    if(!changed.length)return 'duplicate';
    // Atomic admission. Rebuild only the corrected fields, in event order.
    // Delayed observations never make an unrelated field appear newer.
    for(const {key,pos} of changed){
      const rows=history[key];
      rows.splice(pos+1,0,{tick,value:value[key]});
      if(rows.length>windowSize)rows.shift();
      fields[key]=fit(rows,rules);
    }
    proposal=null;
    revision++;
    return 'accepted';
  }
  // Optional behavior modules consume a decision asynchronously and return
  // data, never executable code. Only a proposal for the current actor and
  // exact input revision can replace a forecast. It cannot replace a sample
  // or train on itself. The next correction reverts to the updated baseline.
  function propose(result){
    if(!result || result.actor!==actor || result.revision!==revision)return 'stale';
    const {provider,controls}=result;
    if(typeof provider!=='string' || !/^[a-z][-a-z0-9.]{0,47}\/[1-9][0-9]{0,7}$/.test(provider) ||
      ['rest/1','continue/1','repeat/1','repeat/2'].includes(provider) || !controls || typeof controls!=='object')return 'invalid';
    const keys=Object.keys(controls),next={...fields};
    if(!keys.length)return 'invalid';
    for(const key of keys){
      if(!axes.includes(key) || !fields[key])return 'invalid';
      const input=controls[key];
      if(!Array.isArray(input) || !input.length || input.length>(kind==='pose'?1:maxPeriod))return 'invalid';
      const cycle=[];
      for(const pair of input){
        if(!Array.isArray(pair) || pair.length!==2 || !Number.isSafeInteger(pair[0]) || !Number.isSafeInteger(pair[1]))return 'invalid';
        const [delta,span]=pair;
        if(kind==='pose'?span<1 || span>horizon || Math.abs(delta)>rate*span:span!==1 || Math.abs(delta)>1)return 'invalid';
        cycle.push([delta,span]);
      }
      next[key]={...fields[key],provider,cycle,loss:null};
    }
    proposal=next;
    revision++;
    return 'accepted';
  }
  function rewind(tick){
    if(!validTick(tick))return false;
    for(const key of axes){
      const rows=history[key];
      while(rows.length && rows.at(-1).tick>tick)rows.pop();
      if(rows.length)fields[key]=fit(rows,rules);
      else delete fields[key];
    }
    proposal=null;
    revision++;
    return true;
  }
  function decision(){
    // Fields contain scalars and one nested cycle of numeric pairs.
    // Detach both array levels so a retained decision owns its evidence.
    const source=proposal??fields,copy={};
    for(const key of Object.keys(source)){
      const field=source[key];
      copy[key]={...field,cycle:field.cycle.map(pair=>pair.slice())};
    }
    return {version,...rules,revision,fields:copy};
  }
  return {observe,rewind,decision,propose,at:tick=>projectStrawman({version,...rules,fields:proposal??fields},tick),
    get revision(){return revision;}};
}
