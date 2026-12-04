import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {buildNewsroomTable,newsroomPlaceAt,newsroomPointAt} from '../plate/newsroom-table.js';
import {NEWSROOM_TABLE as table,newsroomArrival} from '../plate/starting-district.js';
import {PLATE_HZ} from '../plate/plate-movement.js';
import {createPlateRenderer} from '../plate/plate-render.js';
import {createFallbackRenderer} from '../plate/render-fallback.js';
import {newsroomInspection} from '../plate/newsroom-controls.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

for(const [name,create] of [['WebGL',createPlateRenderer],['Canvas',createFallbackRenderer]]){
  test(name+' returns the original camera pose and station orbit after inspecting the table',t=>{
    const context={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},drawImage(){}};
    const doc={createElement:()=>Object.assign(new EventTarget(),{style:{},setAttribute(){},replaceChildren(){},getContext:()=>context})};
    const canvas=Object.assign(doc.createElement(),{ownerDocument:doc,clientWidth:960,clientHeight:540,after(){}});
    const gl={MAX_VIEWPORT_DIMS:1,MAX_RENDERBUFFER_SIZE:2,getParameter:key=>key===1?[8192,8192]:8192};
    const engine={...T,WebGLRenderer:class{capabilities={isWebGL2:true};getContext(){return gl;}},
      TextureLoader:class{load(){return new T.Texture();}}};
    let time=0;
    for(const [key,value] of Object.entries({document:doc,window:new EventTarget(),THREE:engine,
      localStorage:{getItem:()=>null,setItem(){}},performance:{now:()=>time}})){
      const old=Object.getOwnPropertyDescriptor(globalThis,key);
      Object.defineProperty(globalThis,key,{value,configurable:true});
      t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
    }
    const renderer=create(canvas),map={id:'camera-room',spawn:[0,0],
      room:{width:80,depth:80,floor:0,landmarks:[],barriers:[]}};
    const state={actor:{...newsroomArrival,lookPitch:.16,facing:1},map,mapId:map.id,devices:[],mode:'play',tick:1};
    const captured=new Error('camera captured');
    function frame(inspect){
      time+=100;
      let pose;
      const view=inspect?newsroomInspection(state,960,540):state;
      // Both renderers expose the actual positioned lens before rasterization.
      assert.throws(()=>renderer.draw(view,{newsroomExpanded:inspect,displayGap:100,observeCabinet(_,camera){
        pose=[...camera.position.toArray(),...camera.quaternion.toArray(),...renderer.viewAngles().slice(1,4)];
        throw captured;
      }}),error=>error===captured);
      return pose;
    }
    for(const mode of ['director','follow']){
      renderer.setView(mode);renderer.setZoom(.5);
      frame(false);renderer.orbit(17,19,false);
      state.tick+=2000;
      const before=frame(false);
      state.tick+=30;
      assert.notDeepEqual(frame(true),before);
      assert.deepEqual(frame(false),before);
    }
  });
}

test('the physical chart opens above the same desk and paints each forecast at world and city scale',()=>{
  const doc={createElement(){
    const ctx={text:[],points:[],footprints:[],clearRect(){this.text=[];this.points=[];this.footprints=[];},
      fillText(s){this.text.push(s);},fillRect(...rect){this.footprints.push(rect);},arc(...p){this.points.push(p);},
      drawImage(){},
      beginPath(){},closePath(){},lineTo(){},moveTo(){},stroke(){},fill(){},save(){},restore(){},clip(){},rect(){}};
    return {getContext:()=>ctx};
  }};
  const place={id:'halo',name:'Halo city',type:'city',x:100,z:400,
    target:{x:400,z:100},projected:{x:220,z:280}};
  const neighbor={id:'gears',name:'Gears of War city',type:'city',x:100,z:400,projected:{x:100,z:400}};
  const forecast={places:[place,neighbor],horizonTicks:PLATE_HZ,bounds:{minX:-100000,maxX:100000,minZ:-90000,maxZ:90000},
    terrain:[{minX:-200,maxX:0,minZ:40,maxZ:200,floor:table.y},{minX:100,maxX:175,minZ:220,maxZ:260,floor:table.y-80}]};
  const stage=new T.Group(),resources=[];
  const draw=buildNewsroomTable(T,stage,res=>{resources.push(res);return res;},doc,{worldLayout:{places:forecast.places}});
  stage.updateMatrixWorld(true);
  const surfaces=[];
  stage.traverse(o=>{if(o.userData.newsroomChart)surfaces.push(o);});
  const compact=surfaces[0],open=surfaces.slice(1);
  const deskEye=new T.Vector3(newsroomArrival.x,16-newsroomArrival.y,newsroomArrival.z);
  function hit(surface){
    const aim=surface.getWorldPosition(new T.Vector3()).sub(deskEye).normalize();
    return new T.Raycaster(deskEye,aim).intersectObject(stage,true).find(({object})=>object.visible)?.object;
  }
  assert.equal(hit(compact),compact);
  assert.ok(compact.material.map.image.getContext().text.includes('Expand map'));
  draw({newsroom:forecast,newsroomExpanded:true,newsroomSelected:'halo'});
  assert.ok(!compact.visible&&open.every(o=>o.visible));
  assert.equal(hit(open[1]).userData.landmarkId,table.id);
  assert.ok(open[1].position.y>open[0].position.y);
  const relief=[];
  stage.traverse(o=>{if(o.isMesh && o.userData.newsroomRelief)relief.push(o);});
  assert.equal(relief.length,1);
  const cityModel=relief[0],geometry=cityModel.geometry;
  geometry.computeBoundingBox();
  assert.equal(geometry.getAttribute('position').count/3,82);
  assert.ok(cityModel.visible && geometry.boundingBox.max.z>2);
  const forecastPosition=cityModel.position.clone();
  // Cast from the real inspection eye through every vertex of the miniature
  // onto the base glass. All seven towers must stay inside the detail pane.
  for(const [w,h] of [[390,844],[960,540],[3440,1440],[3840,2160]]){
    const {actor,newsroomScale}=newsroomInspection({actor:newsroomArrival},w,h);
    draw({newsroom:forecast,newsroomExpanded:true,newsroomSelected:'halo',newsroomScale});
    stage.updateMatrixWorld(true);
    const eye=new T.Vector3(actor.x,16-actor.y,actor.z),p=new T.Vector3(),ray=new T.Raycaster();
    const points=geometry.getAttribute('position');
    for(let i=0;i<points.count;i++){
      p.fromBufferAttribute(points,i).applyMatrix4(cityModel.matrixWorld);
      ray.set(eye,p.sub(eye).normalize());
      const uv=ray.intersectObject(open[0])[0]?.uv;
      assert(uv && uv.x*768>=466 && uv.x*768<=758 && (1-uv.y)*384>=54 && (1-uv.y)*384<=330);
    }
  }
  const [low,high]=open.map(o=>o.material.map.image.getContext());
  assert.ok(high.footprints.length>=2);
  assert.ok(low.text.includes('Halo city')&&low.text.includes('+1 s'));
  assert.equal(open.filter(o=>o.userData.newsroomChartBase).length,1);
  const selectedRings=low.points.filter(([,,r])=>r===8);
  assert.equal(selectedRings.length,2);
  assert.ok(selectedRings[0][0]<selectedRings[1][0]);
  for(const [x,z] of selectedRings){
    const u=x/768,v=z/384;
    assert.equal(newsroomPlaceAt(forecast,'halo',u,v),'gears');
    if(x<444)assert.equal(newsroomPlaceAt(forecast,'gears',u,v),'halo');
  }
  const versions=open.map(o=>o.material.map.version);
  draw({newsroom:forecast,newsroomExpanded:true,newsroomSelected:'halo'});
  assert.deepEqual(open.map(o=>o.material.map.version),versions);
  draw({newsroom:forecast,newsroomExpanded:true,newsroomSelected:'gears',newsroomScale:.5});
  assert.equal(open[0].parent.scale.x,.5);
  assert.ok(low.text.includes('Gears of War city'));
  assert.notDeepEqual(cityModel.position.toArray(),forecastPosition.toArray());
  const far=newsroomPointAt(forecast,'gears',150/768,100/384);
  assert.ok(far && far.x<0 && far.z<0);
  assert.equal(newsroomPlaceAt(forecast,'gears',150/768,100/384),null);
  for(const [u,v] of [[-1,0],[.5,0],[1,1],[NaN,0],[10/768,60/384]]){
    assert.equal(newsroomPointAt(forecast,'gears',u,v),null);
  }
  draw({newsroom:forecast,newsroomExpanded:true,newsroomPoint:far});
  assert.equal(cityModel.visible,false);
  assert.ok(low.text.includes('Map detail'));
  const [px,py]=low.points.filter(([,,r])=>r===8).at(-1);
  const closer=newsroomPointAt(forecast,null,px/768,py/384,far);
  assert.deepEqual([closer.x,closer.z],[far.x,far.z]);
  assert.ok(closer.radius<far.radius);
  draw({});
  assert.ok(compact.visible&&open.every(o=>!o.visible));
  for(const item of resources)item.dispose();
});
