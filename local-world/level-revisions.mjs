// Local room. A native Workshop plate and optional typed Level One edits share an immutable revision.
import {adjust,inverse} from './skydive.mjs';
import {levelClear,sourceLevel,validateLevel} from '../plate/live-level-stage.js';
import {mkdirSync,readFileSync,readdirSync,writeFileSync,linkSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {workshopPackage} from '../plate/workshop-package.js';
import {blank,parts,safeTransition} from '../plate/live-level-contact.js';
export const base='a40f694a797a507fd494e15e92b56f8653a653e5';
export const terrain='7ae4a028f3ea3c7b8dcf7b786540cdd1672d01a04af97f92d37c1268e0073048';
const verify=(ok,message)=>{if(!ok)throw Error(message);};

// Publish a completed record once. Two hosts pointing at the same folder
// cannot silently replace an earlier revision. Unlinked temp files are ignored.
function append(path,value){
  const temp=path+'.'+randomUUID()+'.tmp';
  writeFileSync(temp,JSON.stringify(value)+'\n',{flag:'wx',mode:0o600,flush:true});
  try{linkSync(temp,path);}finally{unlinkSync(temp);}
}
export function openLevelRevisions(dir,{cycleMs=null,now=Date.now}={}){
  verify(cycleMs===null || (Number.isSafeInteger(cycleMs)&&cycleMs>0),'Choose a positive cycle length in milliseconds.');
  mkdirSync(dir,{recursive:true,mode:0o700});
  const path=n=>join(dir,String(n).padStart(10,'0')+'.json');
  const records=readdirSync(dir).filter(n=>/^\d{10}\.json$/.test(n)).sort();
  const versions=new Map(),levels=new Map();
  let head;
  function remember(record){
    verify(record.base===base && record.terrain===terrain && record.serial===(head?head.serial+1:0),
      'The room history is incomplete or belongs to another MAX build.');
    if(record.file){
      verify(record.file.source.revision===record.serial,'Unexpected plate version.');
      parts(record.file);versions.set(record.serial,record.file);
      levels.set(record.serial,validateLevel(record.level??null));
    }
    verify(versions.has(record.active) && versions.has(record.draft) &&
      (!record.stage || record.stage.id===record.draft),'Missing local plate revision.');
    head=record;
  }
  for(const name of records)remember(JSON.parse(readFileSync(join(dir,name),'utf8')));
  if(!head){
    const first={base,terrain,serial:0,active:0,draft:0,stage:null,action:'initial',time:now(),file:workshopPackage(blank)};
    append(path(0),first);remember(first);
  }
  const previous=()=>{
    for(let n=head.serial-1;n>=0;n--){
      const id=JSON.parse(readFileSync(path(n),'utf8')).active;
      if(id!==head.active)return id;
    }
    return null;
  };
  let prior=previous(),blocked=false;
  // An operator must deliberately start a new clock after a host restart.
  // A sealed proposal must be staged again if its timing policy changed.
  const origin=now(),clock=()=>Math.floor((now()-origin)/cycleMs);
  const save=(action,delta)=>{
    const {file,level,command,...current}=head;
    const record={...current,serial:head.serial+1,time:now(),action,...delta};
    append(path(record.serial),record);
    if(record.active!==head.active)prior=head.active;
    remember(record);blocked=false;
  };
  if(head.stage)save('reopen',{stage:null});
  function advance(actors){
    const next=head.stage.id;
    if(!safeTransition(versions.get(head.active),versions.get(next),actors) ||
       !levelClear(levels.get(head.active),levels.get(next),actors)){
      blocked=true;return false;
    }
    save('activate',{active:next,stage:null});return true;
  }
  let last=0;
  return {
    get serial(){return head.serial;},
    get dueInMs(){return cycleMs?Math.max(0,origin+(clock()+1)*cycleMs-now()):null;},
    get blocked(){return blocked;},
    snapshot(){
      return {serial:head.serial,cycleMs,previous:prior,active:versions.get(head.active),
        activeLevel:levels.get(head.active),draftLevel:levels.get(head.draft),
        draft:versions.get(head.draft),stage:head.stage,blocked,terrain};
    },
    boundary(actors){
      if(!cycleMs || clock()<=last)return;
      last=clock();
      if(head.stage && last>=head.stage.cycle)advance(actors);
    },
    apply({op,expected,file,revision,level,target,fields},actors=[]){
      verify(expected===head.serial,'Room changed. Review its latest revision.');
      if(op==='advance'){
        verify(!cycleMs,'The host uses timed cycles.');
        verify(head.stage,'Stage a revision first.');
        verify(advance(actors),'Step clear of changed plates before advancing.');
        return;
      }
      if(op==='discard'){save('discard',{draft:head.active,stage:null});return;}
      verify(!head.stage,'The staged plate is sealed. Discard it before editing.');
      if(op==='stage'){
        verify(head.active!==head.draft,'No draft change to stage.');
        save('stage',{stage:{id:head.draft,cycle:cycleMs?clock()+1:null}});return;
      }
      if(op==='undo'){
        verify(prior!==null && head.active===head.draft,'Discard the current draft before undo.');
        const before={plate:versions.get(prior),level:levels.get(prior)??sourceLevel()};
        const current={plate:versions.get(head.active),level:levels.get(head.active)??sourceLevel()};
        // Replay the recorded Skydive command against its original source.
        // Composite changes and older journals already have a complete snapshot.
        const {command}=JSON.parse(readFileSync(path(head.active),'utf8'));
        if(command?.from===prior){
          const proposal=adjust(before,command.target,command.fields);
          inverse(current,before,proposal,command.target);
        }
        save('undo',{draft:prior,stage:{id:prior,cycle:cycleMs?clock()+1:null}});return;
      }
      let command;
      if(op==='adjust'){
        command={from:head.draft,target,fields};
        file=versions.get(head.draft);
        level=adjust({plate:file,level:levels.get(head.draft)??sourceLevel()},target,fields).level;
        op='draft';
      }
      if(op==='restore'){
        verify(head.active===head.draft && versions.has(revision) && revision!==head.active,
          'Discard the current draft or choose a different saved revision.');
        save('restore',{draft:revision});return;
      }
      verify(op==='draft' && file?.source?.revision===head.draft,'Wrong draft revision.');
      parts(file);
      const id=head.serial+1;
      const scene=level===undefined?levels.get(head.draft):validateLevel(level);
      save('draft',{draft:id,command,file:workshopPackage(file.document,id),...(scene?{level:scene}:{})});
    }
  };
}
