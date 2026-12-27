import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const src=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
function clock(hidden){
  let child=null,changes=0,replacements=0;
  const output={
    get firstChild(){return child;},
    get textContent(){return child?.data??'';},
    set textContent(value){
      replacements++;
      child=value?{nodeType:3,nextSibling:null,get data(){return value;},set data(s){changes++;value=s;}}:null;
    }
  };
  const panel={hidden,children:[{textContent:' Track '},output]};
  const env={spiralPortals:{active:null},globPracticeFile:false,$:id=>({race:output,playhud:panel}[id])};
  const fn=name=>src.match(new RegExp('function '+name+'\\([^]*?\\n\\}'))[0];
  const update=runInNewContext(fn('raceTime')+'\n'+fn('updateRaceLine')+'\nupdateRaceLine',env);
  const read=src.match(/const lines=(\[\.\.\.\$\('playhud'\)\.children\][^;]+);/)[1];
  return {update,output,env,status:()=>Array.from(runInNewContext(read,env)),counts:()=>[replacements,changes]};
}

for(const hidden of [true,false])test('the '+(hidden?'hidden':'visible')+' race clock retains one node and reports the current tick',()=>{
  const c=clock(hidden),race={elapsedTicks:0,bestTicks:8640,gateIndex:1,gateCount:3,coins:5};
  const state={race,monkey:{equipped:true,boosted:false}};
  c.update(state,false);
  const node=c.output.firstChild;
  assert.deepEqual(c.status(),['Track','0:00.00   ·   Best 1:12.00   ·   Gates 1/3   ·   Coins 5   ·   Monkey Ball']);
  for(let i=1;i<=120;i++){race.elapsedTicks=i;c.update(state,false);}
  assert.equal(c.output.firstChild,node);
  assert.deepEqual(c.counts(),[1,100]);
  state.monkey.boosted=true;
  race.gateIndex++;
  c.update(state,false);
  assert.deepEqual(c.status(),['Track','0:01.00   ·   Best 1:12.00   ·   Gates 2/3   ·   Coins 5   ·   Monkey Ball boost']);
  c.update(state,false);
  assert.deepEqual(c.counts(),[1,101]);
  c.update({},true);
  c.update({},true);
  assert.deepEqual(c.status(),['Track']);
  assert.deepEqual(c.counts(),[2,101]);
  assert.equal(c.output.firstChild,null);
});

test('an unranked Peaks handoff shows the running clock without changing other races',()=>{
  const c=clock(true),state={race:{elapsedTicks:360,ranked:false,bestTicks:240}};
  c.update(state,false,'',true);
  const node=c.output.firstChild;
  assert.equal(c.output.textContent,'0:03.00   ·   Unranked   ·   Best 0:02.00');
  state.race.elapsedTicks+=120;
  c.update(state,false,'',false);
  assert.equal(c.output.textContent,'0:04.00   ·   Best 0:02.00');
  assert.equal(c.output.firstChild,node);
});

test('the spiral and glob practice keep the same line through changes and clear on exit',()=>{
  const c=clock(true);
  c.env.spiralPortals.active={from:{level:1},to:{level:5},started:null};
  c.update({},true);
  assert.equal(c.output.textContent,'Dev Spiral · 1 → 5 · Reach start');
  c.env.spiralPortals.active.started=60;
  c.update({tick:240},true);
  assert.equal(c.output.textContent,'Dev Spiral · 1 → 5 · 0:01.50');
  c.env.globPracticeFile=true;
  c.update({globRun:{found:2,total:8,elapsedTicks:300},equipment:{magnetShield:true}},false);
  assert.equal(c.output.textContent,'Practice · Gravy Globs 2/8 · 0:02.50 · Magnet Shield');
  assert.deepEqual(c.counts(),[1,2]);
  c.update({},false);
  assert.equal(c.output.textContent,'');
});

test('a compact countdown follows the actual simulation second and leaves the Go notice intact',()=>{
  const c=clock(true);
  const messages=[],toast={textContent:'',classList:{remove:()=>{toast.textContent='';}}};
  const jungle={ticket:{kind:'race',number:1,phase:'reserved'},active:()=>true,countdown:30};
  const env={world:{jungle},integrated:true,commandBoard:true,statusVisible:true,$:()=>toast,
    toast:text=>{toast.textContent=text;messages.push(text);}};
  const fn=name=>src.match(new RegExp('function '+name+'\\([^]*?\\n\\}'))[0];
  const status=runInNewContext("let announcedStart='',offeredStart=null;\n"+fn('ticketLine')+'\n'+fn('ticketStatus')+'\nticketStatus',env);
  const state={map:{worldFoundation:true},ratRaceActive:true,race:{elapsedTicks:0}};
  for(let i=0;i<3600;i++){
    jungle.countdown=Math.ceil((3600-i)/120);
    c.update(state,false,status(state));
  }
  assert.equal(messages.length,30);
  assert.equal(messages[0],'Level One · Block 1 · Go in 30 s');
  assert.equal(messages.at(-1),'Level One · Block 1 · Go in 1 s');
  assert.deepEqual(c.counts(),[1,29]);
  jungle.ticket.phase='racing';
  toast.textContent='Go';
  c.update(state,false,status(state));
  assert.equal(c.output.textContent,'0:00.00');
  assert.equal(toast.textContent,'Go');
});

test('a ticket action and the first HUD update announce the same countdown only once',async()=>{
  const fn=name=>src.match(new RegExp('function '+name+'\\([^]*?\\n\\}'))[0];
  for(const [kind,key,resume,compact] of [
    ['race','KeyU',false,true],['race','KeyU',true,true],
    ['spectator','KeyO',false,true],['advance','KeyI',false,true],
    ['race','KeyU',false,false]
  ]){
    const messages=[],buttons=[],state={mode:'play',map:{worldFoundation:true},mapId:'backup-strats'};
    const issued={phase:'reserved',number:1,kind};
    const jungle={active:()=>true,prepare:async()=>{},pendingResume:resume,
      status:{ticket:resume?issued:null,globs:1,banked:0,claims:1},countdown:resume?1:30,
      request(choice){assert.equal(choice,kind);return jungle.ticket=issued;},
      resume(){jungle.ticket=issued;return true;}};
    const env={game:{getState:()=>state},world:{jungle},integrated:compact,commandBoard:compact,statusVisible:true,
      hubId:state.mapId,demoSave:null,currentDialog:'jungle-tickets',panel:{open:true},panelBody:{contains:()=>true},
      button:(label,click)=>{const b={dataset:{},click};buttons.push(b);return b;},
      closeDialog:()=>{},openWorld:()=>{},list:()=>{},tex:()=>{},toast:msg=>messages.push(msg)};
    const code=['canBookJungle','ticketLine','buildJungleTickets','presentJungleTickets','ticketStatus'].map(fn).join('\n');
    const status=runInNewContext("let announcedStart='',offeredStart=null;\n"+code+'\nbuildJungleTickets(()=>{});ticketStatus',env);
    await buttons.find(b=>b.dataset.ticketKey===key).click();
    assert.equal(messages.length,1);
    for(let i=0;i<4;i++)assert.equal(status(state),messages[0]);
    assert.equal(messages.length,1,kind+' '+jungle.countdown);
    if(jungle.countdown>1){
      jungle.countdown--;
      assert.match(status(state),/Go in 29 s$/);
      assert.equal(messages.length,compact?2:1);
    }
  }
});
