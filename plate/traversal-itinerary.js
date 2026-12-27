import {library} from './pass-app-library.js';
import {listDriveObservations} from './pass-app-observations.js';
import {listDrivingSegments} from './comma-replay-client.js';
import {listPhoneRoutes,readPhoneRoute} from './traversal-catalog.js';
import {alignmentPage} from './traversal-alignment.js';

const item=(id,label,run)=>({id,label,run});
const movement={phone:'Phone',observed:'Drive · original',fitted:'Drive · fitted'};
const summary=leg=>movement[leg.kind]+' · '+leg.name+' · segment '+leg.segment;
const interval=leg=>leg.firstMs+'–'+leg.lastMs+' ms';
function driveLeg(row,kind,labels){
  const {trip,segment,firstMs,lastMs}=row,original=kind==='observed';
  return {kind,trip,segment,firstMs,lastMs,clock:'vehicle segment',modes:['vehicle'],
    count:original?row.count:row.next,firstIndex:original?row.firstIndex:0,lastIndex:original?row.lastIndex:row.next-1,
    name:labels.find(label=>label.trip===trip&&label.segment===segment)?.name||trip.slice(0,12),
    replayHash:original?null:row.replayHash??null};
}
function phoneLeg(row,segment,samples){
  const modes=[...new Set(samples.map(point=>point.mode))];
  return {kind:'phone',source:row.id,name:row.filename,segment,clock:'phone segment',modes,
    count:samples.length,firstIndex:0,lastIndex:samples.length-1,firstMs:samples[0].t,lastMs:samples.at(-1).t};
}

// Only references and the declared order belong to the itinerary. Leg IDs
// distinguish repeated use of the same recording without joining endpoints.
export async function itineraryMenu(ctx,home){
  const show=(id,title,description,items,back)=>ctx.show({id:'itinerary-'+id,title,description,items,back});
  const menu=()=>itineraryMenu(ctx,home);
  const current=ctx.currentVisit();
  const rows=await library('itineraries',null);
  if(!current())return;
  async function create(name){
    if(!name.trim()||name.trim().length>80)throw Error('Enter an itinerary name of 1–80 characters.');
    const visit=ctx.currentVisit(),id=crypto.randomUUID();
    const row=await library('itineraries',id,()=>({id,name:name.trim(),revision:1,legs:[],matches:[]}),visit);
    if(visit()&&row)open(row);
  }
  function open(row){
    const {legs}=row,refresh=()=>open(row);
    async function save(edit){
      const active=ctx.currentVisit();
      const next=await library('itineraries',row.id,prior=>{
        if(prior?.revision!==row.revision)throw Error('Itinerary changed. Reopen the saved revision.');
        const changed=edit(prior);
        return {...changed,revision:prior.revision+1};
      },active);
      if(active()&&next)open(next);
    }
    function chooseLeg(list){
      let active;
      async function append(leg){
        if(!active())return;
        if(leg.kind==='fitted'){
          const rows=await listDrivingSegments();
          if(!active())return;
          const current=rows.find(r=>r.trip===leg.trip&&r.segment===leg.segment);
          if(!current||current.next!==leg.count||current.replayHash!==leg.replayHash)
            throw Error('Fitted vehicle revision changed. Reopen the drive list.');
        }
        return save(prior=>({...prior,legs:[...prior.legs,{...leg,id:crypto.randomUUID()}]}));
      }
      show('segments','Choose a segment','Separate source clocks · zero-based segment numbers',
        list.map((leg,i)=>item('segment-'+i,summary(leg)+' · '+interval(leg)+' · '+leg.modes.join(', '),()=>append(leg))),refresh);
      active=ctx.currentVisit();
    }
    async function drive(){
      const visit=ctx.currentVisit();
      const [raw,fit,labels]=await Promise.allSettled([listDriveObservations(),listDrivingSegments(),library('labels',null)]);
      if(!visit())return;
      const list=[...(raw.value||[]).map(r=>driveLeg(r,'observed',labels.value||[])),
        ...(fit.value||[]).filter(r=>r.next).map(r=>driveLeg(r,'fitted',labels.value||[]))];
      if(!list.length)throw Error(raw.reason?.message||fit.reason?.message||'Import a drive in PassApp first.');
      chooseLeg(list);
    }
    async function phone(){
      const visit=ctx.currentVisit(),routes=await listPhoneRoutes();
      if(!visit())return;
      show('phones','Choose a phone recording',routes.length?'Android originals · SHA-256 prefix':'Import an Android route in Vector Traversal first.',
        routes.map(row=>item(row.id,row.filename+' · '+row.id.slice(6,18),async()=>{
          const active=ctx.currentVisit(),source=await readPhoneRoute(row.id);
          if(active())chooseLeg(source.observations.map(({samples},i)=>phoneLeg(row,i,samples)));
        })),refresh);
    }
    function legPage(leg,index){
      const move=step=>save(prior=>{
        const [selected]=prior.legs.splice(index,1);
        prior.legs.splice(index+step,0,selected);
        return prior;
      });
      const items=[];
      if(leg.kind==='phone'){
        const drives=legs.filter(l=>l.kind!=='phone');
        for(const [kind,label,note] of [['clock','Align clocks','Use matched events in independent clocks.'],
          ['frame','Register coordinates','Use matched positions in independent coordinate frames.']])
        items.push(item(kind,label,()=>show('vehicles','Select a vehicle segment',
          drives.length?note:'Append a drive first.',
          drives.map(drive=>{
            const same=m=>m.phone===leg.id&&m.drive===drive.id&&m.kind===kind;
            const prior=row.matches.find(same);
            const replace=next=>save(saved=>{
              saved.matches=saved.matches.filter(m=>!same(m));
              if(next)saved.matches.push(next);
              return saved;
            });
            return item(drive.id,(legs.indexOf(drive)+1)+'. '+summary(drive)+(prior?' · '+prior.anchors.length+' matches':''),
              ()=>alignmentPage(ctx,leg,drive,prior,replace,()=>legPage(leg,index),kind));
          }),()=>legPage(leg,index))));
      }
      if(index)items.push(item('up','Move earlier',()=>move(-1)));
      if(index+1<legs.length)items.push(item('down','Move later',()=>move(1)));
      items.push(item('remove','Remove reference',()=>show('remove','Remove reference',
        'Remove the itinerary leg and related alignments. Source files stay on device.',[
          item('confirm','Remove leg',()=>save(prior=>({...prior,legs:prior.legs.filter(l=>l.id!==leg.id),
            matches:prior.matches.filter(m=>m.drive!==leg.id&&m.phone!==leg.id)})))
        ],()=>legPage(leg,index))));
      show('leg',summary(leg),[leg.source??leg.trip,leg.replayHash,leg.modes.join(' / '),
        leg.clock+' · '+interval(leg),leg.count+' samples · offsets '+leg.firstIndex+'–'+leg.lastIndex,
        'Connection to adjacent legs unknown. No path inferred.'].filter(Boolean).join('\n'),items,refresh);
    }
    const items=[item('drive','Append drive',drive),item('phone','Append phone segment',phone)];
    for(const [i,leg] of legs.entries())items.push(item('leg-'+leg.id,(i+1)+'. '+summary(leg)+' · '+leg.modes.join('/'),()=>legPage(leg,i)));
    show('detail',row.name,legs.length+' legs · local revision '+row.revision+
      '\nOrder only · clocks remain separate and connecting paths are unknown.',items,menu);
  }
  show('list','Itineraries','Local recording references · original movement modes and clocks',
    [item('new','New itinerary',()=>ctx.edit('Itinerary name','',create,menu)),
      ...rows.map(row=>item(row.id,row.name+' · '+row.legs.length+' legs',()=>open(row)))],home);
}
