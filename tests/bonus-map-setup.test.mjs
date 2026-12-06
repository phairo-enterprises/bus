import assert from 'node:assert/strict';
import test from 'node:test';
import {bonusRoute} from '../plate/bonus-route.js';
import {compilationMaps} from '../plate/bonus-map-catalog.js';
import {addGalleryFloor,galleryPose,openBonusMap,routeEras} from '../plate/bonus-map-panel.js';
import {DEV_SPIRAL_LEVELS} from '../plate/dev-spiral-path.js';
import {createPieceLibrary,createWorkshop} from '../plate/plate-workshop.js';
import {physicalWorkshopPart} from '../plate/community-workshop-geometry.js';
import {court} from '../plate/arcade-court.js';
import {unitsPerMetre} from '../plate/community-geometry.js';

test('the historical route keeps its opening, rewinds once and reserves seventy distinct 3D stations',()=>{
  const chapters = bonusRoute.chapters;
  assert.equal(chapters.length,70);
  assert.equal(new Set(chapters.map(c=>c.id)).size,70);
  assert.equal(new Set(chapters.map(c=>c.game)).size,70);
  assert.deepEqual(chapters.slice(0,3).map(c=>[c.id,c.year]),[['painting',1996],['dragon',1998],['battlezone',1980]]);
  assert.equal(chapters.at(-1).id,'clair-obscur-expedition-33');
  assert.equal(chapters.at(-1).year,2025);
  const objectives = chapters.flatMap(c=>c.objectives);
  assert.equal(objectives.length,140);
  assert.equal(new Set(objectives).size,140);
  for(const [i,c] of chapters.entries()){
    assert.equal(c.beats.length,2);
    assert.ok(c.beats.every(b=>b.title && b.action && b.result));
    assert.ok(i===0 || c.board>chapters[i-1].board,c.id);
    assert.ok(i<=2 || c.year>=chapters[i-1].year,c.id);
  }
});

test('the local gallery is one editable placement above its real spiral board and survives a second insertion',()=>{
  const saves = new Map();
  const storage = {getItem:k=>saves.get(k),setItem:(k,v)=>saves.set(k,v)};
  const open = ()=>createWorkshop({storage,library:createPieceLibrary([],null)});
  const first = open();
  addGalleryFloor(first);
  const restored = open();
  addGalleryFloor(restored);
  assert.equal(restored.document.placements.length,1);
  const pieces = restored.projected();
  assert.equal(pieces.length,3);
  const [lower,ramp,upper] = pieces.map(p=>physicalWorkshopPart(p,court.floor).plates[0]);
  assert.equal(lower.maxX,ramp.minX);
  assert.equal(ramp.maxX,upper.minX);
  assert.equal(ramp.floor+ramp.gradeX,upper.floor);
  const chapter = bonusRoute.chapters[0], board = DEV_SPIRAL_LEVELS[chapter.board-1].start;
  assert.equal(board.y-lower.floor,chapter.heightMetres*unitsPerMetre);
  assert.equal(galleryPose().x,board.x);
  assert.equal(restored.budget().vertices,24);
  for (const c of bonusRoute.chapters) {
    assert.ok(DEV_SPIRAL_LEVELS[c.board-1]);
    assert.equal(c.beats.length,c.objectives.length);
    assert.ok(c.carryOut);
  }
});

test('creator navigation lists actual excerpts, community mounts and unequipped editions separately',()=>{
  let page, visited, played;
  const tex = (tag,text)=>({tag,text,setAttribute(){},style:{},getContext:()=>null});
  const button = (text,click)=>({text,click});
  const click = text=>{const control=page.items.find(x=>x.text===text);assert.ok(control,text);control.click();};
  openBonusMap({openDialog:(id,title,items)=>{page={id,title,items};},tex,button,list:(...items)=>items,
    workshop:{document:{name:'Practice'}},mounted:()=>[{title:'My own map',destination:'workshop/one'}],
    visit:id=>{visited=id;},compilations:()=>[],playable:id=>id==='shenmue',playChapter:id=>{played=id;}});
  click('Game supercuts');
  click('Safeside Jungle');assert.equal(visited,'course-safeside-jungle');
  assert.ok(page.items.some(x=>x.text==='Super Jump Adventure · excerpt pending' && !x.click));
  click('Map index');click('Community plates');click('My own map');assert.equal(visited,'workshop/one');
  click('Map index');click('Subgame Zero Bonus · '+bonusRoute.title);
  for (const [i,c] of bonusRoute.chapters.entries()) {
    const era=routeEras(bonusRoute.chapters).find(e=>e.chapters.includes(c));
    click(era.label+' · '+era.chapters.length+' stops');
    if (c.year) click(c.year+' · '+era.chapters.filter(chapter=>chapter.year===c.year).length+' stops');
    click((i+1)+' · '+c.game+' · '+c.title);
    assert.ok(c.beats.every(beat=>page.items.some(x=>x.text===beat.result)));
    if(c.id==='shenmue'){click('Play this chapter');assert.equal(played,'shenmue');}
    else assert.ok(!page.items.some(item=>item.text==='Play this chapter'));
    const next=bonusRoute.chapters[i+1];
    if(next){click('Next stop · '+next.game);assert.equal(page.title,next.title);}
    click('Time-travel route');
  }
  const entries=compilationMaps();
  assert.equal(new Set(entries.map(x=>x.id)).size,entries.length);
  assert.equal(entries.some(entry=>entry.id==='drive-rat-race' || entry.id==='drive-revive'),false);
  assert.ok(entries.find(entry=>entry.id==='subgame-2').visits.length);
  assert.ok(entries.find(entry=>entry.id==='subgame-3').visits.length);
  assert.equal(entries.find(x=>x.id==='hollow-soul').visits.length,2);
});

test('the full route elevation plots one marker per stop and labels just the two axis ends',()=>{
  const marks=[],labels=[];
  const point=(...values)=>assert.ok(values.every(Number.isFinite));
  const ctx={beginPath(){},stroke(){},fill(){},fillRect:point,lineTo:point,moveTo:point,
    arc(...numbers){point(...numbers);marks.push(numbers);},
    fillText(label,...numbers){point(...numbers);labels.push(label);}};
  let items;
  openBonusMap({openDialog:(id,title,content)=>{items=content;},list:(...nodes)=>nodes,
    tex:(tag,text)=>({tag,text,setAttribute(){},style:{},getContext:()=>ctx}),button:(text,click)=>({text,click})});
  items.find(item=>item.text==='Subgame Zero Bonus · '+bonusRoute.title).click();
  assert.equal(marks.length,bonusRoute.chapters.length);
  assert.equal(labels.length,2);
  assert.ok(labels.every(label=>label.startsWith('Board ')));
});

test('the route offers its playable entry only when the build mounts the opening scenario',()=>{
  const opening=bonusRoute.chapters[0];
  let played=0;
  function routePage(playable){
    let items;
    openBonusMap({openDialog:(id,title,content)=>{items=content;},list:(...nodes)=>nodes,
      tex:(tag,text)=>({tag,text,setAttribute(){},style:{},getContext:()=>null}),button:(text,click)=>({text,click}),
      play:()=>played++,playable});
    items.find(item=>item.text==='Subgame Zero Bonus · '+bonusRoute.title).click();
    return items;
  }
  assert.ok(!routePage(()=>false).some(item=>item.text==='Play as AiAi'));
  const mounted=routePage(id=>id===opening.id);
  assert.ok(mounted.some(item=>item.text==='1 of '+bonusRoute.chapters.length+' scenarios mounted in this build.'));
  mounted.find(item=>item.text==='Play as AiAi').click();
  assert.equal(played,1);
});
