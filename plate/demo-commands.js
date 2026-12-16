import {routines} from './demo-traffic.js';
import {stands,demoLenses} from './demo-camera.js';

const codes='QERTYUIOPFGHJKL';
const lenses=new Map(demoLenses);
const titles={target:'Destination',go:'Go here',watch:'Stand watch',then:'Then go here',routines:'Routines',
  bots:'Bots',cast:'Follow',camera:'Camera',stands:'Fixed cameras',audit:'Circuit audit'};
const label=r=>r.name+(r.group?' ×'+r.group:'');
const actionLabel={go:'Go here',watch:'Stand watch',then:'Then go here'};

// Commands are just another face of MAXCommandBoard. A target is consumed
// on confirmation. Invalid taps never clear the running plan or queued work.
export function createDemoCommands(traffic,camera,{change,exit,celebrate,hasActivePins=()=>false}){
  let page='main',parent='main',batch=0,pick=null,split=false,reach=4,message='',until=0;
  // Preserve the saved names for compatibility. Show bot numbers on the controls.
  const labels=new Map(traffic.roster().map((a,i)=>[a.id,'Bot '+(i+1)]));
  const displayName=id=>labels.get(id)??'Bot';
  const pageSize=6;
  function show(text){
    message=text;until=traffic.clock+300;
  }
  function open(id,from='main'){
    page=id;parent=from;
    if(id!=='target')pick=null;
    message='';change();
  }
  function back(){
    if(page==='main'){if(split)map();return;}
    open(parent);
  }
  function map(){
    split=!split;open('main');
  }
  function range(delta){
    reach=Math.min(5,Math.max(3,reach+delta));
    change();
  }
  function pause(){
    traffic.pause(!traffic.paused);
    change();
  }
  function order(action,point=pick){
    if(!point){open(action);return;}
    const task=traffic.order(point,action);
    open('main');
    if(!task)show('No safe connection to the selected spot');
    else if(!traffic.paused)show(action==='then'?'Next destination queued':actionLabel[action]);
    change();
  }
  function tap(hit){
    if(!hit){
      show('Choose a clear spot on the T or numbered slope');change();return;
    }
    if(Object.hasOwn(actionLabel,page)){order(page,hit);return;}
    pick=hit;open('target');
  }
  function run(id){
    const group=traffic.run(id);
    if(!group){show('No safe return to the current task');change();return;}
    open('main');
    if(group.length>1){
      show(group.map(displayName).join(' · '));
      change();
    }
  }
  function follow(id){
    if(traffic.follow(id))open('bots');
    else{show('Bot unavailable');change();}
  }
  function lens(id){
    if(camera.select(id))open('main');
  }
  function nextLens(){
    const ids=[...lenses.keys()];
    lens(ids[(ids.indexOf(camera.selection())+1)%ids.length]);
  }
  function fidelity(kind,all=false){
    if(!traffic.fidelity(kind,all))show('An active observer still requires exact movement');
    change();
  }
  function inspect(witness){
    const proof=traffic.audit(witness);
    open('main');
    if(proof.ok){
      show(displayName(traffic.status().id)+' · '+proof.count);
      celebrate(proof);
    }else show(proof.reason);
    change();
  }
  function face(){
    const a=traffic.status(),mark=a.mark,keys=[],path=['Demo'];
    const add=(id,label,run,pressed,active=false,code=codes[keys.length])=>
      keys.push({id:'demo.'+id,code:'Key'+code,label,run,pressed,active});
    const nav=(id,text=titles[id],from)=>add(id,text,()=>open(id,from));
    const move=(action,active)=>add(action,actionLabel[action],()=>order(action),undefined,active);
    const end=()=>{
      add('pause',traffic.paused?'Resume':'Pause',pause,traffic.paused,false,'I');
      add('exit','Exit Demo',exit,undefined,false,'O');
    };
    if(parent!=='main')path.push(titles[parent]);
    if(page!=='main')path.push(titles[page]);
    if(page==='main'||page==='target'){
      move('go',!!a.key);
      move('watch',a.activity==='Stand watch');
      if(page==='target'){
        move('then');
        add('back','Back',back);
        end();
      }else{
        add('routines','Routines',()=>open('routines'),undefined,routines.some(r=>r.name===a.taskName));
        nav('bots');nav('camera');
        add('map',split?'Full view':'Large map',map,split);
        end();
        if(split&&!hasActivePins()){
          add('less','− Reach',()=>range(-1));
          add('more','+ Reach',()=>range(1));
        }
        if(mark&&!mark.proved)nav('audit','Audit');
      }
    }else if(Object.hasOwn(actionLabel,page)){
      add('cancel','Cancel',back);
      end();
    }else{
      add('back','Back',back);
      if(page==='routines'){
        for(const r of routines)add('run-'+r.id,label(r),()=>run(r.id),undefined,a.taskName===r.name);
      }else if(page==='bots'){
        nav('cast','Choose bot','bots');
        add('direct',a.control?'Hand back':'Take over',()=>{traffic.direct(a.id);change();},a.control);
        for(const key of ['exact','strawman','auto'])
          add(key,key[0].toUpperCase()+key.slice(1),()=>fidelity(key),a.requested===key&&!traffic.metrics().allProxy);
        const all=traffic.metrics().allProxy;
        add('all',all?'Auto group':'All proxy',()=>fidelity(all?'auto':'strawman',true),all);
        if(mark&&!mark.proved)nav('audit','Audit','bots');
      }else if(page==='cast'){
        const all=traffic.roster(),total=Math.ceil(all.length/pageSize);
        path.push((batch+1)+' / '+total);
        for(const bot of all.slice(batch*pageSize,(batch+1)*pageSize))
          add('see-'+bot.id,displayName(bot.id),()=>follow(bot.id),a.id===bot.id);
        add('prev','Previous',()=>{batch=(batch+total-1)%total;change();});
        add('next','Next',()=>{batch=(batch+1)%total;change();});
      }else if(page==='camera'){
        for(const [id,name] of demoLenses)add('lens-'+id,name,()=>lens(id),camera.selection()===id);
        nav('stands','Stands','camera');
      }else if(page==='stands'){
        for(const [id,name] of stands)add('lens-'+id,name,()=>lens(id),camera.selection()===id);
      }else if(page==='audit'&&mark&&!mark.proved){
        add('review-'+mark.witness,'Replay & audit',()=>inspect(mark.witness));
      }
    }
    return {id:page,keys,path,back};
  }
  function caption(a){
    if(message&&until>traffic.clock)return message;
    if(page==='audit')return displayName(a.id)+' · local input check';
    if(page==='target')return 'Choose a task for the marked spot';
    if(Object.hasOwn(actionLabel,page))return actionLabel[page]+' · click ground with Mouse';
    if(page==='cast')return 'Follow a demo bot';
    if(page==='bots'){
      const pending=traffic.paused&&a.requested!=='auto'&&a.requested!==a.mode;
      const role=pending?(a.requested==='strawman'?'Strawman':'Exact')+' on resume':a.control?'Directing':'Following';
      return role+' · '+a.path.slice(0,4).join(' → ');
    }
    if(page==='camera'||page==='stands')return 'Drag to turn the camera';
    if(a.mark&&!a.mark.proved)return displayName(a.id)+' · Audit';
    if(split)return hasActivePins()?'Placed pins · saved reach and direction':'Point pin · '+reach+'× reach';
    if(a.queued.length)return 'Next · '+a.queued.join(' → ');
    return a.path.length>1?a.path.slice(0,3).join(' → '):'Click to direct · drag to orbit';
  }
  return {face,caption,displayName,tap,pause,nextLens,get split(){return split;},get reach(){return reach;},
    snapshot:()=>({split,reach}),
    restore(value){split=value?.split===true;if([3,4,5].includes(value?.reach))reach=value.reach;},
    get pick(){return pick;},get page(){return page;}};
}
