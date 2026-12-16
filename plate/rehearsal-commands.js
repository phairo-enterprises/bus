import {MOVEMENT_COMPONENTS,PLATE_SCALE} from './plate-movement.js';
import {rehearsalComponent,rehearsalDraft,rehearsalPoint,rehearsalSeed} from './rehearsal-actor.js';

const key=(id,label,run,disabled=false)=>({id,label,run,disabled});
const point=p=>[p.x,p.z].map(n=>n/PLATE_SCALE).join(' ');
const pose=p=>[p.x,p.y,p.z].map(n=>n/PLATE_SCALE).join(' ');
function coordinates(text,n){
  const fields=text.trim().split(/\s+/);
  if(fields.length!==n||!fields.every(f=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(f)))
    throw Error('Use '+n+' space-separated coordinates per point.');
  return fields.map(Number);
}
const label=c=>typeof c.source==='string'?MOVEMENT_COMPONENTS[c.source].name:c.source.id==='world-flight'?'Flight':c.source.name;

export function openRehearsalCommands(ctx,back,browser=window){
  const {world,game,movementLibrary:library}=ctx,r=world.rehearsals;
  let selected=null,draft=null;
  const view=()=>game.getState();
  function visit(present){
    let current;
    const guard=run=>(...args)=>{if(current?.())return run(...args);};
    present(guard);
    current=ctx.currentVisit();
    return current;
  }
  function show(id,title,description,items,parent,extra={}){
    return visit(guard=>ctx.show({id:'rehearsal-'+id,title,description,back:guard(parent),...extra,
      items:items.map(item=>({...item,run:guard(item.run)}))}));
  }
  function edit(title,value,accept,cancel){
    visit(guard=>ctx.edit(title,value,guard(accept),guard(cancel)));
  }
  function choose(id,title,items,cancel,offset=0){
    const shown=items.slice(offset,offset+8);
    if(offset)shown.push(key('previous','Previous',()=>choose(id,title,items,cancel,offset-8)));
    if(offset+8<items.length)shown.push(key('next','More',()=>choose(id,title,items,cancel,offset+8)));
    show(id,title,items.length?'':'No saved routes on device.',shown,cancel);
  }
  function directory(){
    const items=r.list().map(({id,name,revision,error})=>key(id,error?id.slice(-8)+' · '+error:
      name+' · r'+revision+' · '+id.slice(-8),()=>{
        const row=r.open(id);
        if(row.revision!==revision)throw Error('Rehearsal changed. Reopen the directory.');
        selected=row;draft=null;home();
      },Boolean(error)));
    choose('list','Saved rehearsal routes',items,()=>home());
  }
  function components(){
    const pick=source=>{draft.component=rehearsalComponent(source);editor();};
    const files=library?.list()??[],owned=new Set(files.map(e=>e.source));
    choose('components','Rehearsal component',[
      key('equipped','Equipped component',()=>pick(game.getMovementSource())),
      ...Object.keys(MOVEMENT_COMPONENTS).filter(id=>id!=='teleport'&&(!['janky','dicey'].includes(id)||owned.has(id)))
        .map(id=>key('preset-'+id,MOVEMENT_COMPONENTS[id].name,()=>pick(id))),
      ...files.filter(e=>typeof e.source==='object').map((row,i)=>
        key('stored-'+i,row.name+(row.revision?' · r'+row.revision:''),()=>pick(row.preset??row.source)))
    ],editor);
  }
  function describe(row){
    return [row.name+(row.revision?' · r'+row.revision:''),row.component?
      label(row.component)+' · '+row.component.reference.revision.slice(0,12):'Choose a movement component.',
      'Start X Y Z '+pose(row.seed),'Waypoints X Z · '+(row.route.map(point).join(', ')||'None')].join('\n');
  }
  function name(){
    edit('Rehearsal name',draft.name,value=>{
      if(!value.trim()||value.trim().length>80)throw Error('Enter a name of 1–80 characters.');
      draft.name=value.trim();editor();
    },editor);
  }
  function editor(){
    show('edit','Edit local rehearsal',describe(draft),[
      key('name','Name',name),
      key('component','Choose movement component',components),
      key('capture','Capture current start pose',()=>{
        const state=view();
        draft.seed=rehearsalSeed(state.map,state.actor);editor();
      }),
      key('seed','Enter start X Y Z',()=>edit('Start X Y Z',pose(draft.seed),text=>{
        const [x,y,z]=coordinates(text,3);
        draft.seed=rehearsalSeed(view().map,{...draft.seed,x,y,z});editor();
      },editor)),
      key('add','Append current position',()=>{
        const {map,actor}=view();
        draft.route.push(rehearsalPoint(map,actor.x,actor.z));editor();
      }),
      key('route','Enter waypoints',()=>edit('Waypoints · X Z, X Z',draft.route.map(point).join(', '),text=>{
        const map=view().map;
        const points=text.split(',').map(pair=>rehearsalPoint(map,...coordinates(pair,2)));
        draft.route=points;editor();
      },editor)),
      key('save','Save rehearsal',()=>{
        selected=r.save(draft,draft.revision?selected:null);
        draft=null;home('Saved on device.');
      })
    ],()=>{draft=null;home();});
  }

  function home(note=''){
    const status=r.status(),current=selected&&selected.id===status.id&&selected.revision===status.revision;
    const content=browser.document.createElement('p');
    function update(){
      const s=r.status(),actor=s.actor;
      const desc=actor?[s.name+' · '+(s.paused?'Paused':s.waiting?'Waiting for courtyard terrain':'Running'),
        'Simulation tick '+s.ticks+' · waypoint '+(s.waypoint+1)+' · '+s.blocked+' ticks without horizontal motion',
        'Position '+[actor.x,actor.y,actor.z].join(' ')]:[];
      const text=[...desc,s.issue].filter(Boolean).join('\n');
      if(content.textContent!==text)content.textContent=text;
    }
    update();
    const items=[
      key('new','New rehearsal',()=>{
        const state=view();
        if(!world.canCapture() || state.mapId!=='backup-strats'||world.recorder.frozen)
          throw Error('Return to local courtyard play first.');
        const source=game.getMovementSource();
        draft=rehearsalDraft(state,source==='teleport'?null:source);
        name();
      }),
      key('choose','Choose saved route',directory)
    ];
    if(selected)items.push(
      key('edit','Edit saved route',()=>{draft=structuredClone(selected);editor();}),
      key('start',current?'Restart from saved seed':'Start from saved seed',()=>{r.start(selected);home();})
    );
    if(current)items.push(
      key('pause',status.paused?'Resume':'Pause',()=>{r.pause(selected,!status.paused);home();}),
      key('remove','Remove actor',()=>{r.remove(selected);home('Actor removed. Saved route retained.');})
    );
    items.push(key('play','Return to play',()=>ctx.returnTo3D()));
    let timer;
    const here=show('home','Local rehearsal actor',[note,selected?describe(selected):'Choose a saved route or create a local rehearsal.'].filter(Boolean).join('\n'),
      items,back,{content,onClose(){if(timer!==undefined)browser.clearInterval(timer);}});
    if(here()&&status.actor)timer=browser.setInterval(update,200);
  }
  const status=r.status();
  if(status.id)selected=r.open(status.id);
  home();
}
