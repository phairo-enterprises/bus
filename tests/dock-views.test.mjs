import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {dockEye,createDockViews,fitsRearDeck,rearDeckHeight} from '../plate/dock-views.js';

const code=readFileSync(new URL('../plate/observation-map.js',import.meta.url),'utf8');
test('a dock fits only behind the cutoff with all four corners masked, independent of any previous height',()=>{
  const rearDeck=[[-200,0],[200,0],[200,-200],[-200,-200]].map(([x,z])=>({x,y:0,z}));
  const cameraBasis={eye:{x:0,y:35,z:-100},near:1,far:1000,
    right:{x:-1,y:0,z:0},forward:{x:0,y:0,z:1},up:{x:0,y:1,z:0},projection:{x:1,y:2,offsetX:0,offsetY:0}};
  const snapshot={rearDeck,cameraBasis};
  for(let i=0;i<200;i++){
    cameraBasis.projection.x=2*(i%2?645:720)/1280;
    assert.ok(fitsRearDeck(snapshot,1280,720,645));
    assert.equal(fitsRearDeck(snapshot,1280,720,575),false);
  }
  cameraBasis.eye.x=198;
  assert.equal(fitsRearDeck(snapshot,1280,720,645),false);
  cameraBasis.eye.x=0;cameraBasis.eye.z=0;
  assert.equal(fitsRearDeck(snapshot,1280,720,645),false);
});
test('old scales and mixed feeds keep their count and shared size until individual sizes are saved',()=>{
  const legacy='[1,0.55,"first","regular"]';
  const saved=new Map([['max.plate.minimaps.v1',legacy],['max.minimap-display-size','medium']]);
  function open(){
    const context={localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)}};
    runInNewContext(code,context);return context.ObservationMap;
  }
  const map=open();
  assert.deepEqual([...map.panes],[1,1,1,1]);
  assert.deepEqual([...map.paneSizes],['medium','medium','medium','medium']);
  assert.equal(map.setPaneSize(0,'other'),false);
  assert.equal(saved.has('max.plate.minimaps.v2'),false);
  assert.ok(map.addPane());
  map.setSize('small');
  assert.ok(map.setPaneSize(1,'large'));
  assert.ok(map.setPaneSize(4,'off'));
  const resumed=open();
  assert.deepEqual([...resumed.paneSizes],['small','large','medium','medium','off']);
  assert.equal(resumed.size,'large');
  assert.equal(resumed.mode,'cinematic');
  assert.equal(resumed.moved(),true);
  assert.equal(resumed.mode,'cinematic');
  resumed.cycle();
  assert.equal(resumed.mode,'second');
  assert.deepEqual([...resumed.paneSizes],['small','large','medium','medium','off']);
  assert.ok(resumed.removePane(1));
  const remaining=open();
  assert.deepEqual([...remaining.panes],[1,1,1,1]);
  assert.deepEqual([...remaining.paneSizes],['small','medium','medium','off']);
  assert.equal(remaining.size,'medium');
  assert.equal(saved.get('max.plate.minimaps.v1'),legacy);
  assert.equal(saved.get('max.minimap-display-size'),'medium');
});

test('the inset looks from the crown and follows pitch and roll independent of a detached display',()=>{
  const actor={x:30,y:55,z:80,lookX:1,lookZ:0,lookPitch:.42,lookRoll:.3};
  const e=dockEye(actor);
  assert.deepEqual([e.x,16-e.y,e.z],[30,-23,80]);
  assert.ok(Math.abs(e.lookX-Math.cos(.42))<1e-8 && Math.abs(e.lookZ)<1e-8);
  assert.ok(Math.abs(e.lookY-Math.sin(.42))<1e-8);
  assert.ok(Math.abs(e.up.x*e.lookX+e.up.y*e.lookY+e.up.z*e.lookZ)<1e-8);
  assert.ok(Math.abs(Math.hypot(e.up.x,e.up.y,e.up.z)-1)<1e-8);
});

test('duplicate camera slots share one sample, restore the ordinary feed, and release the sensor',()=>{
  const captures=[],images=[];
  let disposed=0;
  const views=createDockViews(()=>({draw:(_,opts)=>captures.push(opts.opticalEye),destroy:()=>disposed++}));
  const main={},inset={},pane={ownerDocument:{createElement:()=>inset}};
  const slots=['first','regular','first'].map(source=>({source,pane,width:240,height:120}));
  const run=()=>views.draw(slots,{actor:{x:40,y:60}},{frameSource:()=>main},{},(_,image)=>images.push(image));
  run();assert.deepEqual(images,[inset,main,inset]);assert.equal(captures.length,1);
  const gpu={width:200,height:100};
  slots[0].frame=gpu;run();
  assert.equal(images[3],gpu);assert.equal(images[4],main);assert.equal(images[5],gpu);
  assert.equal(captures.length,1);
  views.clear();assert.equal(disposed,1);
});

test('the full rear band agrees with independent ray/deck intersections across resize, bank and offset',()=>{
  const rearDeck=[[-450,0],[450,0],[450,-370],[-450,-370]].map(([x,z])=>({x,y:0,z}));
  for(const [width,height] of [[480,900],[1280,720],[320,640],[1536,864],[600,600],[480,900]]){
    for(const roll of [0,.05,-.16,.31])for(const pitch of [0,.15,-.2]){
      const a=Math.sin(roll),b=Math.cos(roll),c=Math.cos(pitch),s=Math.sin(pitch);
      const basis={eye:{x:14,y:35,z:-130},near:1,far:1000,
        right:{x:-b,y:a*c,z:-a*s},forward:{x:0,y:s,z:c},up:{x:a,y:b*c,z:-b*s},
        projection:{x:99,y:2,offsetX:-.15,offsetY:.07}};
      const target=rearDeckHeight({rearDeck,cameraBasis:basis},width,height);
      assert.ok(target>=0 && target<=height);
      for(let line=1;line<height;line++){
        const v=(2*line/height-1+.07)/2;
        const admitted=[-1,1].every(edge=>{
          const u=(edge-.15)*width/(height*2);
          const depth=-35/(s+u*a*c+v*b*c);
          const x=14+depth*(-u*b+v*a),z=-130+depth*(c-u*a*s-v*b*s);
          return depth>=1&&depth<=1000&&Math.abs(x)<=450&&z>=-370&&z<=0;
        });
        // The bottom edge itself must be inside for a continuous band.
        if(!admitted){assert.ok(target<line+1e-8);break;}
        if(!target)break;
        assert.ok(target>=line-1e-8);
      }
    }
  }
});
