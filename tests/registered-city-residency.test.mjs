import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createLocalPlates} from '../plate/local-link-plates.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createPlateRenderer} from '../plate/plate-render.js';
import {createFallbackRenderer} from '../plate/render-fallback.js';
import {createRenderBorders} from '../plate/render-borders.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
for(const [name,create] of [['WebGL',createPlateRenderer],['Canvas',createFallbackRenderer]]){
  test(name+' retains only compatible registered city visits and refreshes the close stepping origin',t=>{
    const groups=[];
    const context=new Proxy({measureText:()=>({width:32}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      getImageData:()=>({data:new Uint8ClampedArray(4)}),createLinearGradient:()=>({addColorStop(){}})},
      {get:(target,key)=>target[key]??(()=>{})});
    const doc={createElement(){return Object.assign(new EventTarget(),{style:{},dataset:{},append(){},remove(){},setAttribute(){},replaceChildren(){},getContext:()=>context});}};
    const canvas=Object.assign(doc.createElement(),{ownerDocument:doc,clientWidth:960,clientHeight:540,after(){}});
    const gl={MAX_VIEWPORT_DIMS:1,MAX_RENDERBUFFER_SIZE:2,getParameter:key=>key===1?[8192,8192]:8192};
    const engine={...T,Group:class extends T.Group {constructor(){super();groups.push(this);}},
      TextureLoader:class{load(){return new T.Texture();}},WebGLRenderer:class{capabilities={isWebGL2:true};getContext(){return gl;}}};
    const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
    t.after(()=>game.destroy());
    for(const [key,value] of Object.entries({THREE:engine,document:doc,window:new EventTarget(),localStorage:{getItem:()=>null,setItem(){}}})){
      const old=Object.getOwnPropertyDescriptor(globalThis,key);Object.defineProperty(globalThis,key,{value,configurable:true});
      t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
    }
    const renderer=create(canvas),stop=new Error('camera reached');
    function draw(state=game.getState()){
      assert.throws(()=>renderer.draw(state,{wakeMap:true,observeCabinet(){throw stop;}}),error=>error===stop);
      return groups.findLast(g=>g.parent?.isScene && g.children.some(c=>c.userData.cabinetId));
    }
    const machine=stage=>stage.children.find(o=>o.userData.cabinetId);
    const cities=createLocalPlates(),site=cities.places.find(p=>p.exampleId);
    const first=machine(draw());
    game.setWorldLayout(cities.layout,true);
    const stage=draw(),cabinet=machine(stage);
    assert.ok(cabinet!==first,'initial catalogue installation');
    const root=o=>o.userData.plateId===site.id || o.userData.landmarkId?.replace(/^restaurant-/,'')===site.id;
    const members=stage.children.filter(root),tile=members.find(o=>o.userData.plateId===site.id);
    assert.ok(tile && members.length>=2);
    assert.ok(members.every(o=>!o.userData.driftingCity),'keep stationary lighting until a receipt');
    const borders=createRenderBorders(T);
    borders.index(stage,new Set(stage.children.filter(o=>!o.userData.driftingCity)));
    for(const arrivalTick of [2329,2378,2561]){
      cities.advance(arrivalTick);
      assert.ok(cities.recordNewsArrival({readerId:'reader-'+arrivalTick,readTick:0,arrivalTick,
        plateId:site.id,compilationId:site.exampleId}));
      game.setWorldLayout(cities.layout,false,null,false,false,true);
      const live=game.getState(),current=draw(live);
      assert.ok(machine(current)===cabinet);
      const slab=live.map.jungleGround.exterior.plates.find(p=>p.id===site.id);
      assert.deepEqual([tile.scale.x,tile.scale.z],[slab.maxX-slab.minX,slab.maxZ-slab.minZ]);
      assert.deepEqual([tile.position.x,tile.position.z],[(slab.minX+slab.maxX)/2,(slab.minZ+slab.maxZ)/2]);
      borders.refresh([tile.position.clone()],128);
      for(const o of members){
        assert.ok(current.children.includes(o) && o.userData.driftingCity);
        assert.deepEqual(new T.Vector3().setFromMatrixPosition(o.matrixWorld),o.position);
      }
      borders.restore();
    }
    const live=game.getState();
    assert.ok(machine(draw({...live,devices:live.devices.map(d=>({...d}))}))===cabinet);
    const exterior=live.map.jungleGround.exterior;
    const copy={...exterior,plates:[...exterior.plates]};
    const map={...live.map,jungleGround:{...live.map.jungleGround,exterior:copy},
      worldLayout:{...live.map.worldLayout,space:copy}};
    const restored=machine(draw({...live,map}));
    assert.ok(restored!==cabinet,'a copied map cannot authorize a local receipt');
    const returned=machine(draw());
    assert.ok(returned!==restored);
    const changed=live.devices.map(d=>({...d}));
    changed[0].x+=1;
    assert.ok(machine(draw({...live,devices:changed}))!==returned);
    const current=machine(draw());
    cities.vote(site.id,2562);game.setWorldLayout(cities.layout);
    assert.ok(machine(draw())!==current,'an authored edit requires a new stage');
  });
}
