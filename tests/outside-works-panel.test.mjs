import test from 'node:test';
import assert from 'node:assert/strict';
import {cataloguedCityWorks,openOutsideWorks} from '../plate/outside-works-panel.js';
import {createNewsroomControls} from '../plate/newsroom-controls.js';
import {openGameMuseum} from '../plate/game-museum.js';
import {NEWSROOM_TABLE} from '../plate/starting-district.js';
import {outsideWorks,functionalAxes} from '../axiom-gauge/works-lexicon.js';
import {outsideNewsEdition} from '../axiom-gauge/works-news.js';
import {outsideAssessmentTerm} from '../plate/museum-assessments.js';
import {readMuseumComparison} from '../plate/museum-comparisons.js';

function reader(initialId,overrides={}){
  let current,session='device',subscribed=false,assessment;
  const changes=[];
  const row=()=>({id:'jojo',subscribers:Number(subscribed),subscribed,scope:'device'});
  openOutsideWorks({
    openDialog(id,title,items){current={id,title,items};},
    tex:(tag,textContent)=>({tag,textContent}),button:(textContent,click)=>({textContent,click}),
    link:(textContent,href)=>({textContent,href}),list:(...items)=>items,
    back:()=>{current=null;},placeFor:()=>null,getScope:()=>session,
    assessments:(axis,work,back)=>{assessment={axis,work,back};},
    attention:{
      async read(ids){return new Map(ids.map(id=>[id,{...row(),id}]));},
      async subscribe(id,enabled){changes.push([id,enabled]);subscribed=enabled;return {scope:'device',rows:[{...row(),id}]};}
    },...overrides
  },initialId);
  return {
    get page(){return current;},get assessment(){return assessment;},changes,
    click(text){const control=current.items.find(item=>item.textContent===text);assert.ok(control,text);return control.click();},
    contains(text){return current.items.some(item=>String(item.textContent).includes(text));},
    changeScope(){session='elsewhere';}
  };
}

test('outside works lists numeric ranks and opens evidence and community assessments for the selected edition',()=>{
  const ui=reader();
  ui.click('Games');ui.click('Compare by function');
  const axis=functionalAxes.find(a=>a.id==='tire-contact-samples');
  ui.click(axis.name);
  assert.ok(ui.contains('#1 · Forza Motorsport · 8'));
  assert.ok(ui.contains('#2 · Forza Motorsport 7 · 1'));
  assert.ok(ui.contains('Unassessed'));
  ui.click('Halo: Combat Evolved');assert.ok(ui.contains('no assessment'));
  ui.click('Assess this work');
  assert.equal(ui.assessment.axis,axis);assert.equal(ui.assessment.work.id,'halo');
  ui.assessment.back();ui.click('Back');ui.click('#1 · Forza Motorsport · 8 '+axis.unit);
  assert.ok(ui.page.items.some(item=>item.href?.includes('forza.net')));
});

test('Metacritic discovery groups link to labeled editions and functional comparisons for games',()=>{
  const ui=reader();ui.click('Anime');assert.ok(!ui.contains('Metacritic groupings'));
  ui.click('All outside works');ui.click('Games');ui.click('Browse Metacritic groupings');ui.click('JRPG');
  assert.ok(ui.contains('Super Mario RPG'));assert.ok(!ui.contains('Dark Souls'));
  ui.click('Super Mario RPG');
  assert.ok(ui.page.items.some(item=>item.href?.includes('metacritic.com/game/super-mario-rpg/')));
  ui.click('Back');assert.equal(ui.page.title,'JRPG');ui.click('Compare by function');
  assert.ok(ui.contains(functionalAxes.find(axis=>axis.id==='timed-command').name));
});

test('genre questions lead to edition evidence and leave unresolved definitions open for review',()=>{
  const ui=reader();
  ui.click('Games');ui.click('Genre questions');ui.click('Racing and Vector Traversal');
  ui.click('Vector Traversal');ui.click('#1 · Mario Kart 8');
  assert.ok(ui.contains('Wii U · 2014'));
  assert.ok(ui.page.items.some(item=>item.href?.includes('manual-WiiU-Mario_Kart_8')));
  ui.click('Back');ui.click('Back');ui.click('Compare elapsed times');ui.click('#1 · Mario Kart 8');
  assert.ok(ui.contains('Time Trials'));
  ui.click('Back');ui.click('Back');ui.click('All genre questions');
  ui.click('What is an RPG?');assert.ok(ui.contains('awaits the architect’s review'));
  ui.click('Choose party actions in turns');assert.ok(ui.contains('#1 · Super Mario RPG'));
  ui.click('Back');ui.click('All genre questions');ui.click('What is a roguelike?');
  assert.ok(ui.contains('awaits the architect’s review'));ui.click('Restart a run after defeat');
  assert.ok(ui.contains('Unassessed'));assert.ok(ui.contains('No documented matches'));
  ui.click('Dark Souls');assert.ok(ui.contains('no assessment'));ui.click('Assess this work');
  assert.equal(ui.assessment.axis.id,'run-reset');assert.equal(ui.assessment.work.id,'dark-souls');
  assert.deepEqual(ui.changes,[]);
});

test('the franchise headline names the reported work and resident passes, and only the explicit subscription changes points',async()=>{
  const current=outsideNewsEdition(),ui=reader('jojo');
  await Promise.resolve();
  const work=outsideWorks.find(w=>w.id==='jojo'),record=current.byWork.jojo;
  assert.equal(ui.page.title,work.title);
  assert.ok(ui.contains('Plate points · '+record.points));
  ui.click('Inspect resident decisions');
  assert.ok(ui.page.items.some(item=>item.textContent.includes('Subscribed')));
  assert.ok(ui.page.items.some(item=>item.textContent.includes('Passed')));
  ui.click(record.bulletin.title);
  assert.ok(ui.contains(record.bulletin.subject));
  assert.equal(ui.page.items.find(item=>item.href).href,record.bulletin.source.url);
  ui.click('Back');ui.click('Back');
  await Promise.resolve();assert.deepEqual(ui.changes,[]);
  await ui.click('Subscribe to this work');
  assert.ok(ui.contains('Plate points · '+(record.points+1)));
  assert.deepEqual(ui.changes,[['jojo',true]]);
  ui.changeScope();
  await ui.click('Unsubscribe from this work');
  assert.deepEqual(ui.changes,[['jojo',true]],'host switch prevents a stale action');
});

test('one in-flight toggle survives a lost receipt and an unknown reread recovers in the same panel',async()=>{
  let release,reads=0,writes=0,subscribed=false;
  const ui=reader('jojo',{attention:{
    async read(){reads++;
      if(reads===2)throw Error('Shared counts interrupted');
      return new Map([['jojo',{id:'jojo',scope:'shared',subscribed,subscribers:Number(subscribed)}]]);
    },
    async subscribe(id){
      assert.equal(id,'jojo');writes++;
      await new Promise(resolve=>{release=resolve;});subscribed=true;throw Error('Lost reply');
    }
  }});
  await Promise.resolve();
  const first=ui.click('Subscribe to this work');await ui.click('Subscribe to this work');
  assert.equal(writes,1);release();await first;
  assert.ok(ui.contains('Plate points · unknown'));
  assert.ok(ui.contains('Subscription status unavailable'));
  ui.click('Refresh activity');await Promise.resolve();
  assert.ok(ui.contains('Unsubscribe from this work'));assert.equal(writes,1);
  assert.ok(ui.contains('Participant subscriptions in this world · 1'));
});

test('a pending host read, scope switch or retired map placement never travels to a stale city',async()=>{
  let finish,location={name:'JoJo',exampleId:'jojo',exampleActive:true},travels=0;
  const ui=reader('jojo',{atDesk:true,placeFor:()=>location,locate:()=>travels++,attention:{
    read:()=>new Promise(resolve=>{finish=resolve;})
  }});
  location={...location,exampleActive:false};ui.click('Show on forecast table');
  assert.equal(ui.page.title,outsideWorks.find(work=>work.id==='jojo').title);
  assert.ok(ui.contains('This work has left the displayed selection.'));assert.equal(travels,0);
  ui.changeScope();
  finish(new Map([['jojo',{id:'jojo',scope:'shared',subscribers:99,subscribed:true}]]));
  await Promise.resolve();
  assert.ok(ui.contains('Plate points · unknown'));assert.ok(!ui.contains('99'));
  assert.ok(ui.contains('The session changed. Refresh activity.'));
});

test('a subscription followed by roster promotion reveals travel in the open detail without recording a visit',async()=>{
  let place={exampleId:'jojo',name:'JoJo city',exampleActive:false},travels=0;
  const ui=reader('jojo',{placeFor:()=>place,locate:()=>travels++});
  await Promise.resolve();
  const body=ui.page.items,button=body.find(item=>item.textContent==='Visit JoJo city');
  assert.equal(button.hidden,true);
  await ui.click('Subscribe to this work');
  assert.equal(button.hidden,true,'the subscription receipt must not predict a berth');
  place={...place,exampleActive:true};body.refreshPlacement();
  assert.equal(ui.page.items,body);assert.equal(button.hidden,false);
  assert.deepEqual(ui.changes,[['jojo',true]]);assert.equal(travels,0);
  ui.click('Visit JoJo city');assert.equal(travels,1);
});

test('a documented absence is distinct in the source ranking and eligible for a community review',async()=>{
  const axis=functionalAxes.find(item=>item.id==='real-time-combat');
  const ui=reader();ui.click('Games');ui.click('Compare by function');ui.click(axis.name);
  assert.ok(ui.contains('Documented absence'));ui.click('Super Mario RPG');
  assert.ok(ui.contains('Documented absence.'));ui.click('Assess this work');
  const definition={id:'criterion',type:'category',subject:'museum:function/'+axis.id};
  const subject='museum:game/'+ui.assessment.work.id;
  const {reports}=await readMuseumComparison({term:outsideAssessmentTerm(ui.assessment.axis),category:definition,call:packet=>{
    const reviews=packet.subject===subject?[{type:'review',id:'observed',categoryId:definition.id,subject,
      timely:0,timeless:null,source:{outlet:'Playtest',reference:'Recorded turn boundary'}}]:[];
    return {scope:'shared',categoryId:definition.id,subject:packet.subject,total:reviews.length,reviews,nextOffset:null};
  }});
  const entry=reports.find(result=>result.game.id===ui.assessment.work.id);
  assert.equal(entry.report.timely.mean,0);assert.equal(entry.report.timeless.mean,null);
});

class Element extends EventTarget {
  children=[];textContent='';
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
}

test('forecast and museum open the same outside catalog; selecting a rotating city uses its work identity',()=>{
  const opened=[],place={id:'halo',name:'One Piece',type:'city',exampleId:'one-piece',x:160,z:100,y:0};
  const actor={x:NEWSROOM_TABLE.x,z:NEWSROOM_TABLE.z,y:NEWSROOM_TABLE.y};
  const state={actor,mapId:'backup-strats',map:{worldLayout:{places:[place]},space:{plates:[]}}};
  const desk=createNewsroomControls({readFeed:()=>'local',readSupport:()=>2,
    openOutside:id=>opened.push(id),doc:{createElement:()=>new Element()}});
  const controls=desk.open(state,0);
  const buttons=root=>[root,...root.children.filter(node=>node instanceof Element).flatMap(buttons)];
  function press(text){const el=buttons(controls).find(item=>item.textContent===text);assert.ok(el,text);el.dispatchEvent(new Event('click'));}
  press('Inspect One Piece');press('Outside works · Games and anime');
  state.map.worldLayout.places=[{...place,name:'Gears',exampleId:'gears'}];desk.view(state,300);
  press('Inspect Gears of War');
  assert.deepEqual(opened,['one-piece',null,'gears']);
  assert.equal(desk.selectExample('one-piece'),false);assert.equal(desk.selectExample('gears'),true);
  assert.equal(desk.selected,'halo');desk.close();assert.equal(desk.selectExample('gears'),false);
  assert.deepEqual(cataloguedCityWorks({id:'halo'}),[]);
  assert.deepEqual(cataloguedCityWorks({exampleId:'gauge-new',exampleRow:{members:[{id:'jojo'},{id:'one-piece'}]}}).map(w=>w.id).sort(),['jojo','one-piece']);
  let items,back;
  openGameMuseum({openDialog:(_id,_title,rows)=>{items=rows;},list:(...rows)=>rows,
    button:(label,click)=>({label,click}),outside:(id,previous)=>{opened.push(id);back=previous;}});
  items.find(item=>item.label==='Outside works · Games and anime').click();
  assert.equal(opened.at(-1),null);back();assert.ok(items.some(item=>item.label==='Browse by player action'));
});
