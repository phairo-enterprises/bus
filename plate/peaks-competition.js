import {data} from './peaks-field-data.js';
import {prepareJungleField,jungleRun,recordedRun,unpackField,playbackField} from './jungle-competition.js';
import {junglePlayer} from './jungle-schedule.js';

const invalid=()=>{throw Error('The recorded field does not match Peaks.');};
const profiles=new WeakMap();

// Each qualifier is a separate synthetic Jungle heat. Rotate entrants by
// the winning chair offset, so the previous winner defends from chair one.
// The same measured runs can describe all heats without copying 10,000
// bodies, crediting anyone from a forecast or writing a player result.
function qualifiers(jungle,defense){
  if(jungle.length!==100 || defense.number!==1)invalid();
  const lanes=[defense,...jungle.slice(1)];
  const [first,second]=lanes.slice().sort((a,b)=>a.finish-b.finish);
  if(first.finish===second.finish)invalid();
  const owner=(heat,number)=>'jungle-'+(1+((heat-1)*(first.number-1)+number-1+100)%100);
  const winners=lanes.map((_,heat)=>owner(heat,first.number));
  if(new Set(winners).size!==100)invalid();
  return {winners,heat(index){
    if(!Number.isInteger(index)||index<0||index>=winners.length)invalid();
    return lanes.map(run=>({owner:owner(index,run.number),run,origin:'synthetic'}));
  }};
}

function makeField(file,hub,level,jungle){
  if(level.id!==hub.sharedJungle.next || file.destination!==level.id || level.campaign!=='Rat Race' ||
      level.space || level.depthCourse || level.checkpoints?.length || level.coins?.length ||
      JSON.stringify([level.spawn,level.platforms,level.exit,level.next])!==JSON.stringify(file.courseShape))invalid();
  const qualifying=qualifiers(jungle,jungleRun(file.qualifier,file.vectors,hub));
  const rows=file.runs.map((row,i)=>{
    if(row.number!==i+1 || row.events.length)invalid();
    const run=recordedRun(row,file.vectors,level);
    const start=run.at(0),end=run.at(run.finish);
    if(start.x!==level.spawn[0] || start.y!==level.spawn[1] || start.z!==0 ||
        Math.abs(end.x-level.exit[0])>32 || Math.abs(end.y-level.exit[1])>60 || end.z!==0)invalid();
    const owner=qualifying.winners[i];
    return {owner,driver:owner,run:{...run,gates:[]}};
  });
  return {qualifying,rows};
}

export function preparePeaksField(hub,level){
  const course=hub.sharedJungle;
  const saved=profiles.get(level);
  if(saved?.course===course)return saved.loading;
  const loading=Promise.all([unpackField(data,hub),prepareJungleField(hub)])
    .then(([file,jungle])=>makeField(file,hub,level,jungle));
  profiles.set(level,{course,loading});
  loading.catch(()=>{if(profiles.get(level)?.loading===loading)profiles.delete(level);});
  return loading;
}

// The current two-dimensional Peaks course has a single spawn. The entry
// count is independent of physical grid numbers. All opponents start at
// the same measured point and follow accepted Runner commands.
export function peaksField(profile,ticket,holder){
  const {rows}=profile;
  if(ticket.kind==='spectator')return playbackField(rows,null,rows.length);
  if(ticket.kind!=='advance')invalid();
  const vacant=rows.find(r=>r.owner!==holder);
  return playbackField(rows.filter(r=>r!==vacant),junglePlayer,rows.length);
}
