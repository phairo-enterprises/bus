import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {buildNewsroomTable,newsroomPlaceAt,newsroomPointAt} from '../plate/newsroom-table.js';
import {NEWSROOM_TABLE as table,newsroomArrival} from '../plate/starting-district.js';
import {PLATE_HZ} from '../plate/plate-movement.js';
import {createPlateRenderer} from '../plate/plate-render.js';
import {createFallbackRenderer} from '../plate/render-fallback.js';
import {newsroomInspection} from '../plate/newsroom-controls.js';
import {newsroomForecast} from '../plate/newsroom-forecast.js';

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

test('the compact map fits distant routes and the chart shows measured plates, actual readers and forecast damage once',()=>{
  const contexts=[];
  const doc={createElement(){
    const ctx={ops:[],path:[],beginPath(){this.path=[];},
      moveTo(...p){this.path.push(['move',...p]);},lineTo(...p){this.path.push(['line',...p]);},
      rect(...p){this.path.push(['rect',...p]);},arc(...p){this.path.push(['arc',...p]);},
      closePath(){},stroke(){this.ops.push([this.strokeStyle,this.path]);},
      fill(){this.ops.push([this.fillStyle,this.path]);},fillText(){},fillRect(){},
      clearRect(){this.ops=[];},drawImage(){},save(){},restore(){},clip(){}};
    contexts.push(ctx);
    return {getContext:()=>ctx};
  }};
  const city={id:'test',type:'district',exampleId:'featured-game',landmarkType:'district',name:'Example',x:300,z:500,
    target:{x:300,z:-250000},projected:{x:320,z:510},
    cityTectonics:{halfWidth:8,halfDepth:4,damage:0,bounds:{minX:-20,maxX:140,minZ:-40,maxZ:40}},projectedTectonics:{damage:1}};
  const chart=buildNewsroomTable(T,new T.Group(),res=>res,doc,{worldLayout:{places:[city]}});
  const [overview,base,,symbols]=contexts;
  const route=overview.ops.find(([ink,path])=>ink==='#ffd27c' && path[0]?.[0]==='move');
  assert.ok(route);
  for(const [,x,z] of route[1])assert.ok(x>=6+4&&x<=378-4&&z>=41+4&&z<=153-4);
  const end=route[1][1];
  assert.ok(overview.ops.some(([ink,path])=>ink==='#ffd27c' && path[0]?.[0]==='arc' &&
    path[0][1]===end[1] && path[0][2]===end[2]));
  const data={places:[city],readers:[{position:{x:310,z:505}}],terrain:[],horizonTicks:PLATE_HZ,
    bounds:{minX:0,maxX:600,minZ:0,maxZ:600}};
  chart({newsroom:data,newsroomExpanded:true,newsroomSelected:city.id});
  const footprints=base.ops.filter(([ink,path])=>ink==='#79ffca'&&path[0]?.[0]==='rect');
  assert.equal(footprints.length,2);
  for(const [,[rect]] of footprints)assert.equal(rect[3]/rect[4],2);
  const readers=base.ops.filter(([ink,path])=>ink==='#e6b2ff' && path[0][2]<330);
  assert.equal(readers.length,2);
  const rings=base.ops.filter(([ink,path])=>ink==='#f3f6e8'&&path[0]?.[3]===8);
  assert.equal(rings.length,2);
  for(const [i,[,[reader]]] of readers.entries()){
    const [,left,,width]=footprints[i][1][0];
    const scale=width/160;
    const [,cx,cz]=rings[i][1][0];
    assert.ok(Math.abs(left-(cx-20*scale))<1e-9,'the assembly extends farther east of its anchor');
    assert.ok(Math.abs(reader[1]-(cx+10*scale))<1e-9);
    assert.ok(Math.abs(reader[2]+4-(cz+5*scale))<1e-9);
  }
  assert.equal(base.ops.filter(([ink,path])=>ink==='#ff8a74' && path[0][2]<330).length,2);
  assert.equal(symbols.ops.length,0,'a district has neither a tower relief nor a duplicate raised copy of its pins');

  // Two selected rooms lie east of the berth with a 40-unit gap. Keep
  // their individual outlines at Now and at the seven-day destination.
  const foundation={minX:-80,maxX:80,minZ:-40,maxZ:40};
  const doors=[{minX:80,maxX:480,minZ:-20,maxZ:0},{minX:520,maxX:1080,minZ:-20,maxZ:0}];
  const bounds={minX:-80,maxX:1080,minZ:-40,maxZ:40};
  const shapes=[{bounds,footprint:[foundation,...doors]},{footprint:bounds,attachments:doors}];
  for(const shape of shapes){
    const destination={x:630,z:510};
    const place={...city,driftTarget:destination,
      cityTectonics:{halfWidth:80,halfDepth:40,damage:0,...shape}};
    const map={space:{minX:300,minZ:500,width:301,maxZ:501,plates:[]},worldLayout:{places:[place]}};
    const forecast=newsroomForecast(map,{horizonTicks:7*24*3600*PLATE_HZ});
    assert.deepEqual(forecast.places[0].projected,destination);
    assert.deepEqual(forecast.bounds,{minX:220,maxX:1710,minZ:460,maxZ:550});
    base.ops=[];
    chart({newsroom:forecast,newsroomExpanded:true,newsroomSelected:city.id});
    for(const color of ['#79ffca','#ffd27c']){
      const paths=base.ops.filter(([ink,path])=>ink===color && path[0]?.[0]==='rect').map(([,path])=>path);
      assert.equal(paths.length,2,'shape is drawn in both the world and detail panes');
      for(const path of paths){
        assert.equal(path.length,3,'no mirrored wing or surrounding envelope');
        const [floor,inner,outer]=path,scale=floor[3]/160;
        assert.ok(Math.abs(inner[1]-floor[1]-floor[3])<1e-8);
        assert.ok(Math.abs(outer[1]-inner[1]-inner[3]-40*scale)<1e-8,'the 40-unit gap stays open');
        assert.ok(Math.abs(outer[3]-560*scale)<1e-8);
      }
      const local=paths[1];
      assert.ok(local[0][1]>=466 && local[2][1]+local[2][3]<=758,'whole wing stays in the detail pane');
    }
  }
});
