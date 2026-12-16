import {botSteps} from './bot-thoughts.js';
import {movementMacros,readMovementMacro} from './movement-macro.js';
import {openMovementMacros} from './movement-macro-commands.js';
import {PLATE_HZ} from './plate-movement.js';

const key=(id,label,run,short,extra)=>({id:'bot-'+id,label,run,short,...extra});
const explain=steps=>steps.map(s=>s.action+' × '+s.ticks).join(' → ');

// Bind taps, edits and delayed preparation to the original mounted page.
function page(ctx,id,title,description,items,back,content){
  let current=()=>false;
  const guard=run=>()=>{if(current())return run();};
  ctx.show({id:'bots-'+id,title,description,content,back:guard(back),
    items:items.map(item=>({...item,run:guard(item.run)}))});
  current=ctx.currentVisit();
  return current;
}

export function openBotMenu(ctx,lens,{resume,leave},browser=globalThis){
  const bots=lens.trial.bots;
  function dispatch(run){
    if(!bots.allowed()||!run())throw Error('Action unavailable. Check the current game and control.');
    resume();
  }
  function main(){
    const s=bots.status();
    page(ctx,'menu',s.owner+' · '+s.title,s.action+(s.pending?' · Next '+title(s.pending.target)+' · '+s.pending.urgency:''),
      [key('resume','Resume',resume),
       key('pilot',s.manual?'Hand back to bot':'Steal control · '+s.owner,()=>dispatch(()=>bots.pilot(!s.manual)),s.manual?'Hand back':'Steal control'),
       key('game','Choose a game and urgency',games,'Games'),
       ...(s.manual&&s.game===21?[key('never',lens.trial.r.goal.active?'Turn off Neverbrake':'Turn on Neverbrake',
         ()=>dispatch(lens.trial.toggleNeverbrake),'Neverbrake',{pressed:lens.trial.r.goal.active})]:[]),
       key('jump','Jump',()=>dispatch(()=>bots.act([{action:'jump',ticks:1}])),'Jump',{disabled:s.manual}),
       key('actions','Actions and suggestions',actions,'Actions',{disabled:s.manual}),
       key('world','Return to World’s Fastest',leave,'Return')],resume);
  }
  const title=n=>bots.status().options.find(o=>o.level===n)?.name;
  function games(urgency){
    const s=bots.status(),doc=browser.document;
    const dial=doc.createElement('input'),line=doc.createElement('label'),readout=doc.createElement('span');
    dial.type='range';dial.min='0';dial.max='100';dial.step='1';
    dial.value=String(urgency??s.pending?.urgency??s.commitment);
    dial.setAttribute('aria-label','Urgency');
    function adjust(delta=0){
      dial.value=String(Math.max(0,Math.min(100,Number(dial.value)+delta)));
      const immediate=Number(dial.value)>s.commitment;
      readout.textContent='Urgency '+dial.value+(immediate?' · Leave and start now':' · Finish and walk');
      dial.setAttribute('aria-valuetext',readout.textContent);
    }
    dial.addEventListener('input',()=>adjust());adjust();
    line.append(readout,dial);
    const items=s.options.filter(o=>o.level!==s.game).map(o=>key('choose-'+o.level,o.name+(o.immediate?' · Immediate only':''),
      ()=>dispatch(()=>bots.request(o.level,Number(dial.value))),o.name.split(' ')[0]));
    items.push(key('less','Decrease urgency',()=>adjust(-1),'− 1'),
      key('more','Increase urgency',()=>adjust(1),'+ 1'),
      ...(s.junction?[key('stop',s.stop?'Walk straight through':'Pause at the road junction',()=>{if(bots.rest(!s.stop))games(Number(dial.value));},
        'Stop',{pressed:s.stop,disabled:s.walking})]:[]),
      key('back','Back',main));
    page(ctx,'games',s.title,'Set urgency, then choose the next trial. Immediate starts leave the current game.',items,main,line);
  }
  function actions(){
    const s=bots.status(),next=s.suggestions[0];
    const items=[key('left','Suggest left',()=>dispatch(()=>bots.act([{action:'left',ticks:PLATE_HZ/4}],true)),'Left'),
      key('right','Suggest right',()=>dispatch(()=>bots.act([{action:'right',ticks:PLATE_HZ/4}],true)),'Right'),
      key('responses','When suggested',responses,'Response'),
      key('library','Find a saved action',library,'Find'),
      key('create','Program, import or export actions',()=>openMovementMacros(ctx,actions,browser),'Program')];
    if(next)items.push(key('accept','Run saved suggestion',()=>dispatch(()=>bots.accept()),'Accept'));
    items.push(key('back','Back',main));
    page(ctx,'actions','Actions · '+s.owner,'Suggestion rule · '+s.response+(next?'\nWaiting · '+explain(next):''),items,main);
  }
  function responses(){
    const s=bots.status();
    const choices=[['keep','Keep for review','Keep'],['command','Treat as a command','Follow'],['opposite','Go the opposite way','Opposite']];
    page(ctx,'responses','When suggested','This bot applies the rule to new suggestions. Direct control stays yours.',
      choices.map(([mode,label,short])=>key(mode,label,()=>{if(bots.respond(mode))actions();},short,{pressed:mode===s.response})),actions);
  }
  function library(){
    const records=movementMacros(browser.localStorage).list().filter(row=>row.version===1);
    const items=records.map(row=>key('action-'+row.id,row.name,()=>review(row)));
    items.push(key('back','Back',actions));
    page(ctx,'library','Saved actions',records.length?'Select controls to inspect.':'Use Program to make or import a Gravy macro.',items,actions);
  }
  function review(row){
    const data=readMovementMacro(row),steps=botSteps(data.sequence),heat=lens.heat;
    page(ctx,'review',data.name+' · '+bots.status().title,
      'Copy just these controls once at '+PLATE_HZ+' Hz. The live trial determines the result.\n'+explain(steps),
      [key('approve','Approve and run once',()=>dispatch(()=>{
        const current=movementMacros(browser.localStorage).open(data.id);
        if(JSON.stringify(current)!==JSON.stringify(data))throw Error('Action changed. Review it again.');
        return lens.heat===heat&&bots.act(steps);
      }),'Run once'),
       key('reject','Discard',library)],library);
  }
  main();
}
