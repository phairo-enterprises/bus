import {isDeepStrictEqual as same} from 'node:util';
const levelId='rat-001/safe-side-2/atlas-2';
function check(ok,reason){if(!ok)throw Error(reason);}
const validNumber=s=>/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s)&&Number.isFinite(Number(s));
function find(level,name){
  name=String(name).toLowerCase();
  if(name==='old hall')name='hall';
  check(level?.map===levelId,'This command needs the Level One Stage package.');
  for(const row of level.consoles)if(name===row.id||name===row.id.slice('arrival-'.length))
    return {kind:'cabinet',id:row.id,row};
  for(const row of level.plates)if(row.id===name)return {kind:'plate',id:row.id,row};
  for(const row of level.starts)if('start-'+row.number===name)return {kind:'mark',id:name,row};
  throw Error('Use one cabinet ID, measured plate ID or start-N. Use inspect for the current scene.');
}
export function adjust(document,target,fields){
  const next=structuredClone(document);
  const {kind,row}=find(next.level,target);
  check(kind!=='mark'||row.number!==1,'Green start is fixed.');
  check(Array.isArray(fields)&&fields.length>0,'Supply explicit typed fields.');
  if(kind==='cabinet'&&fields.length===1&&fields[0]==='remove'){
    check(row.mode!=='removed','Already absent.');
    Object.assign(row,{mode:'removed',support:null,x:null,z:null,yaw:null});
  }else{
    const allowed={cabinet:['x','z','dx','dz','yaw','turn','support'],
      plate:['dx','up','dz','first','last'],mark:['x','z','dx','dz','fx','fz','support']}[kind];
    const used=new Set();
    for(const arg of fields){
      const [key,value,...rest]=arg.split('=');
      check(!rest.length&&allowed.includes(key)&&value,'Use '+allowed.join(', ')+' with field=value.');
      const field=kind==='plate'?key:({dx:'x',dz:'z',turn:'yaw'}[key]??key);
      check(!used.has(field),'Use either absolute or relative input once per field.');
      used.add(field);
      if(field==='support'){
        check(next.level.plates.some(p=>p.id===value),'Use a registered support from this room.');
        row.support=value;continue;
      }
      check(validNumber(value),'Use finite MAX units.');
      const relative=field!==key;
      check(!relative||Number.isFinite(row[field]),'A missing transform needs absolute coordinates and yaw.');
      const n=Number(value)+(relative?row[field]:0);
      check(Math.abs(n)<=(kind==='plate'?2048:65536)&&
        (['fx','fz','yaw'].includes(field)||Number.isSafeInteger(n)),'Outside the native range or not whole MAX units.');
      row[field]=n;
    }
    if(kind==='cabinet'){
      check([row.x,row.z,row.yaw].every(Number.isFinite)&&row.support,'Give x, z, yaw and support for an absent cabinet.');
      check(!same(row,find(document.level,target).row),'No change to preview.');
      row.mode='placed';
    }
    if(kind==='mark')check(row.fx||row.fz,'Use a nonzero mark direction.');
  }
  check(!same(row,find(document.level,target).row),'No change to preview.');
  return next;
}

// Only the source revision may differ between the proposal and its new checkout.
// Restore the original row on the NEW envelope, retaining the new source stamp.
export function inverse(current,before,proposed,target){
  const prior=find(before.level,target),next=structuredClone(current);
  check(same(before.plate,proposed.plate)&&same(current.plate.document,proposed.plate.document)
    &&same(current.level,proposed.level),'The shared proposal changed. Inspect before undoing.');
  const row=find(next.level,target).row;
  Object.assign(row,prior.row);
  check(same(next.level,before.level)&&!same(next.level,current.level),'Undo must affect just the selected row.');
  return next;
}
