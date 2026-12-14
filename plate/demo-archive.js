import {recordedRunner} from './archived-runner.js';
import {PLATE_SCALE as unit,stepPlateBody} from './plate-movement.js';
import {digitalCommand,feet,registeredFooting} from './runner-forecast.js';
import {replayDigest} from './replay-digest.js';
import {alphabet,startBody,sameFoot} from './demo-paths.js';
import {recording} from './demo-archive-r11.js';

const digest='79af6896c5538cd40255008c4dff1f27c6d9ba63ab27071c843bc04bf2034c93';
export const previousSource=recording.source;
export function previousNetwork(key){
  return key===digest && replayDigest(JSON.stringify(recording))===key;
}
export function priorEdge(from,to){
  if(from===to)return [];
  const tape=recording.paths.find(row=>row[0]===from&&row[1]===to)?.[2];
  if(!tape)throw Error('Missing archived edge.');
  const rows=[];
  for(let i=0;i<tape.length;i+=2)
    rows.push(recording.moves[64*alphabet.indexOf(tape[i])+alphabet.indexOf(tape[i+1])]);
  return rows;
}

// Historical input reader only. Never selected by a live actor.
export function decodeStep(map,b,mask,tick){
  const out={};
  stepPlateBody(b,digitalCommand(mask),recordedRunner,map,map.space.width*unit,false,null,tick-1,tick,out);
  return !!out.contact;
}

// Finish a previously committed recording only to its next checkpoint.
// Reconstruct off-grid clips from their saved command and the fixed grid.
// Decode the frames here, never run the old component during live play.
export function reopenClip(map,graph,actor,leg,target){
  const start=leg.returning?target.point:graph.get(leg.from);
  const end=leg.returning?graph.get(leg.to):target?.point??graph.get(leg.to);
  const parts=target&&(leg.returning?target.inbound:target.outbound);
  const rows=parts?parts.flatMap(p=>Array.from({length:p.count},()=>[p.mask])):priorEdge(leg.from,leg.to);
  const b=startBody(map,start);
  let plate=start.support;
  const frames=[];
  function check(){
    if(!sameFoot(b,actor.body)||actor.plate!==plate)throw Error('Discontinuous archived position.');
  }
  for(let i=0;i<rows.length+leg.hold;i++){
    if(i===leg.cursor)check();
    const row=rows[i],mask=row?.[0]??0;
    const hit=decodeStep(map,b,mask,leg.start+i+1);
    if(b.grounded)plate=registeredFooting(map.space,feet(b));
    if(!plate || hit!==(row?.[8]??false) || b.inVoid || (row?.[7]&&row[7]!==plate))
      throw Error('Different archived contact.');
    frames.push([mask,{...b},plate]);
  }
  if(!sameFoot(feet(b),{...end,grounded:true}) || plate!==end.support || leg.cursor>=frames.length)
    throw Error('Incomplete archived leg.');
  return frames;
}
