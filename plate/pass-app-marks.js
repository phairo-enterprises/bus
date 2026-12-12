import {canonicalJson} from '../local-world/cards/referee/state/canonical-json.js';
import {replayDigest} from './replay-digest.js';
import {library} from './pass-app-library.js';
import {readDriveObservations} from './pass-app-observations.js';

// Use the stored point before supplementation. Neither a later measurement nor
// a repeated clock can silently substitute a different observation.
function ordered(value) {
  if (Array.isArray(value)) return value.map(ordered);
  if (value && typeof value==='object')
    return Object.fromEntries(Object.keys(value).sort().map(k=>[k,ordered(value[k])]));
  return value;
}

function anchor(row,raw) {
  const saved=raw.find(item=>item.index===row.index);
  const source=saved && [saved,...saved.alternatives??[]].find(item=>item.point.tMs===row.point.tMs);
  if (!source) throw Error('Original observation unavailable.');
  return {offset:row.index,tMs:row.point.tMs,digest:replayDigest(JSON.stringify(ordered(source.point)))};
}

export function resolveMark(mark,record,raw) {
  return mark.ends.map(end=>{
    const index=record.sampleTimes.findIndex((time,i)=>time===end.tMs && record.sampleRow(i)?.index===end.offset);
    if (index<0 || anchor(record.sampleRow(index),raw).digest!==end.digest)
      throw Error('Original selection unavailable · offset '+end.offset+' at '+end.tMs+' ms. Bookmark preserved.');
    return index;
  });
}

const caption=mark=>mark.ends.map(end=>'#'+end.offset+' at '+end.tMs+' ms').join(' → ');

export function driveMarks({trip,segment},snapshot,playback,announce,current,{selection={},navigate}={}) {
  const key=[trip,segment];
  let generation=0;
  // Share only anchors within this open segment. Prior renderers, samples and
  // simulation data must be released when the keyboard changes ranges.
  const outside=({offset},{rangeInfo})=>rangeInfo && (offset<rangeInfo.start || offset>rangeInfo.end);
  const complete='Open complete segment and simulation to loop or export the full interval.';
  async function verify(mark,valid){
    const state=snapshot();
    if(mark.trip!==trip || mark.segment!==segment)throw Error('Bookmark belongs to a different segment.');
    for(const end of mark.ends){
      if(!outside(end,state)){
        resolveMark({ends:[end]},state.record,state.raw);
        continue;
      }
      const [row]=await readDriveObservations(trip,segment,end.offset,1,1);
      if(!valid())return;
      if(!row||row.point.tMs!==end.tMs||anchor(row,[row]).digest!==end.digest)
        throw Error('Original selection unavailable · offset '+end.offset+'. Bookmark preserved.');
    }
  }
  function here() {
    const {frame,raw}=snapshot(),row=frame?.state.observation;
    if (!row || frame.time!==row.point.tMs) throw Error('Step to an original observation first.');
    return anchor(row,raw);
  }
  function select(mark,loop=false,restoring=false) {
    const state=snapshot(),partial=mark.ends.some(end=>outside(end,state));
    if(partial && !restoring && navigate){
      const [first,last]=mark.ends;
      return navigate({offset:first.offset,reverse:Boolean(last && last.offset<first.offset),exact:true,mark});
    }
    const indices=resolveMark(partial?{ends:[mark.ends[0]]}:mark,state.record,state.raw);
    if (loop) playback.repeat(...indices);
    else {playback.repeat(null);playback.select(indices[0]);}
    selection.active=mark;
    selection.cursor=mark.id;
    announce((loop?'Loop · ':'Bookmark · ')+caption(mark)+(partial?' · '+complete:''));
  }
  async function save(interval) {
    const {start}=selection;
    if (interval && !start) throw Error('Choose Start interval first.');
    const end=here();
    if (interval && start.tMs>=end.tMs) throw Error('Choose an observation later than the start.');
    const mark={trip,segment,ends:interval?[start,end]:[end]};
    mark.id=replayDigest(canonicalJson(mark));
    const token=++generation,valid=()=>current() && token===generation;
    await verify(mark,valid);
    if(!valid())return;
    await library('marks',key,(prior=[])=>prior.some(m=>m.id===mark.id)?prior:[...prior,mark],valid);
    if (!valid()) return;
    if (interval) selection.start=null;
    return select(mark);
  }
  async function browse(direction) {
    const token=++generation;
    const saved=await library('marks',key);
    if (!current() || token!==generation) return;
    if (!saved?.length) throw Error('No saved bookmarks for the segment.');
    let index=saved.findIndex(m=>m.id===selection.cursor);
    if (index<0) index=direction>0?-1:0;
    const mark=saved[(index+direction+saved.length)%saved.length];
    // A stale bookmark must not prevent browsing the next valid one.
    selection.cursor=mark.id;
    selection.active=null;
    const valid=()=>current() && token===generation;
    await verify(mark,valid);
    if(valid())return select(mark);
  }
  return {
    sample:()=>save(false),
    begin(){
      generation++;
      const start=here();
      selection.start=start;
      announce('Interval start · offset '+start.offset+' at '+start.tMs+' ms');
    },
    restore:mark=>select(mark,false,true),
    finish:()=>save(true),browse,
    interval(){
      const {active}=selection;
      if (active?.ends.length!==2) throw Error('Select a saved interval first.');
      const state=snapshot();
      if (active.ends.some(end=>outside(end,state)))throw Error(complete);
      resolveMark(active,state.record,state.raw);
      return active;
    },
    repeat(){
      generation++;
      if (snapshot().frame?.loop) { playback.repeat(null); announce('Loop off'); }
      else select(this.interval(),true);
    }
  };
}
