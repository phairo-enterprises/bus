import test from 'node:test';
import assert from 'node:assert/strict';
import {appendHollowSoulJournalArt,appendHollowSoulState} from '../plate/hollow-soul-evidence.js';

function createRoot() {
  const doc={createElement(tag) {
    return {tag,ownerDocument:doc,children:[],append(...children){this.children.push(...children);},addEventListener(){}};
  }};
  return doc.createElement('section');
}

test('stored and riding bike views use guest locations and retain an empty resource count',()=>{
  const bike={room:'node:J1',x:200,y:126};
  const parked=createRoot();
  appendHollowSoulState(parked,{room:'starter:K0',mode:'on-foot',bike,resourceUnits:0});
  assert.equal(parked.children[0].textContent,'Bike parked at Mill Verge (200, 126) · Bike resource 0 units');
  const riding=createRoot();
  appendHollowSoulState(riding,{room:'node:J1',roomLabel:'Mill Verge',mode:'riding',bike,resourceUnits:1});
  assert.equal(riding.children[0].textContent,'Riding in Mill Verge (200, 126) · Bike resource 1 unit');
  const exploration=createRoot();
  appendHollowSoulState(exploration,{nativeMapWalk:true,room:'node:J1'});
  assert.deepEqual(exploration.children,[]);
});

test('the named piece follows the machine while each T1 view follows the actor’s inspection',()=>{
  const piece={id:'T2',condition:'intact',phase:'running',progress:.5};
  for (const [intact,damaged] of [[false,false],[false,true],[true,false],[true,true]]) {
    const root=createRoot();
    appendHollowSoulState(root,{returnWorks:{piece,cycleNumber:2,inspectionViews:{intact,damaged}}});
    const [current,...figures]=root.children;
    assert.equal(current.textContent,'T2 · Run 2 · Intact edge · On the return · 50%');
    const observed=figures.map(figure=>figure.children[0].className.split(' ').at(-1));
    assert.deepEqual(observed,[...(intact?['hollow-inspection-intact']:[]),...(damaged?['hollow-inspection-damaged']:[])]);
    for (const figure of figures) {
      assert.equal(figure.children[0].children[0].src,'/plate/hollow-soul-assets/T1_Inspection_Plate.png');
    }
  }
});

test('only the Highfold visit earns its journal image',()=>{
  const root=createRoot();
  for (const id of ['READ_KILNREACH_BOARD','ASK_BRIN','TOVAN_HOME_DOOR']) appendHollowSoulJournalArt(root,{id});
  assert.deepEqual(root.children.map(node=>[node.tag,node.src]),[['img','/plate/hollow-soul-assets/highfold-door.webp']]);
});
