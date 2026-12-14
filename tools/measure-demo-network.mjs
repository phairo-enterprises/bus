// Rebuild only when the measured World, Runner or authored connections change.
// The website release bake uses the checked-in table without a map rebuild.
import {writeFile,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {PLATE_SCALE as unit} from '../plate/plate-movement.js';
import {span} from '../plate/demo-steering.js';
import {crossSection} from '../plate/survey-support.js';
import {feet,registeredFooting} from '../plate/runner-forecast.js';
import {stride,alphabet,startBody,registration,measureBends,measureLine,straight,findPath,decodeRoutes,exactStep,forecastStep}
  from '../plate/demo-paths.js';

// Grid in native input strides, relative to the first landing. Every point
// names a different physical position on the installed R11 T and apron.
const defs={
 landing:[0,0],west:[-40,0],crest:[40,0],east:[90,0],
 rim:[-40,100],gallery:[0,100],cross:[40,100],bank:[90,100],
 rail:[-20,200],number:[0,200],middle:[40,200],hill:[50,200],stripe:[90,200],
 right:[90,260],bend:[60,260],sky:[60,200],hook:[50,240],turn:[30,240],upper:[30,300],
 left:[-20,300],north:[0,300],short:[0,360],tip:[10,360],arch:[10,380],bridge:[0,380],
 blue:[30,380],fork:[40,380],seam:[40,400],edge:[50,400],top:[50,420],low:[70,420],step:[70,460],view:[90,460],
 center:[40,460],corner:[10,440],cut:[30,440],ridge:[30,520],ramp:[40,520],link:[50,520],
 lane:[50,500],rise:[80,500],spur:[80,520],lower:[110,520],stone:[110,600],finish:[80,600],front:[110,640]
};

const both=[
 'stage tipT wingT lipT stage railT riseT tipT',
 'west landing crest east bank cross gallery rim west',
 'landing gallery number rail left north short bridge arch',
 'crest cross middle hill sky stripe bank',
 'rail number middle stripe right bend sky','hill hook','turn upper blue fork seam',
 'short tip arch corner cut ridge ramp link','seam edge top low step view',
 'finish stone front','finish spur rise lane'
];
const down=['number north','arch blue','seam center ramp','center step',
 'turn hook','link spur lower stone','lane link'];

const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
try{
  game.start({mode:'play'});
  game.setRatRaceActive(true);
  const {map}=game.getState(),seats=map.sharedJungle.lineup.seats;
  const stage={id:'stage',x:map.spawn[0],y:map.spawn[1],z:map.space.spawnZ,support:map.entryPlate.id,label:'Starting T'};
  const descent=measureLine(map,startBody(map,stage),1,180,true);
  const pivot=feet(descent.body),nodes=new Map([['stage',stage]]);
  for(const [id,i,j,label] of [['tipT',0,-31,'T lookout'],['wingT',-24,-31,'West wing'],['lipT',-24,0,'T lip'],
    ['riseT',24,-31,'East wing'],['railT',24,0,'T rail']]){
    const x=stage.x+i*stride/unit,z=stage.z+j*stride/unit;
    const hit=crossSection(map.space,x,z).find(q=>q.id===stage.support);
    nodes.set(id,{id,x,y:hit.top,z,support:stage.support,label});
  }
  for(const [id,[i,j]] of Object.entries(defs)){
    const x=pivot.x+i*stride/unit,z=pivot.z+j*stride/unit;
    const hit=crossSection(map.space,x,z).find(({id,top})=>
      ['s9-tee-02-001','s9-basin-04-001'].includes(id)&&registeredFooting(map.space,{x,y:top,z})===id);
    assert(hit,'Unclear junction '+id);
    const closest=[...seats].filter(s=>s.support===hit.id)
      .sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0];
    nodes.set(id,{id,x,y:hit.top,z,support:hit.id,label:'Near '+closest.number});
  }
  const paths=[],moves=[],indices=new Map(),pointFields=['id','x','y','z','support','label'];
  function encode(row){
    const key=JSON.stringify(row);
    if(!indices.has(key))indices.set(key,moves.push(row)-1);
    const k=indices.get(key);
    assert(k<4096);
    return alphabet[k>>6]+alphabet[k%64];
  }
  function connect(from,to,run){
    if(paths.some(p=>p[0]===from&&p[1]===to))return;
    const a=nodes.get(from),b=nodes.get(to),src=startBody(map,a);
    if(!run){
      const {mask,count}=straight(a,b);
      run=measureLine(map,src,mask,count);
    }
    assert(run,from+' to '+to);
    assert.deepEqual(feet(run.body),{x:b.x,y:b.y,z:b.z,grounded:true});
    const sim={...src},approx={...src};
    for(const [i,row] of run.steps.entries()){
      const hit=exactStep(map,sim,row[0],i+1);
      forecastStep(approx,row,i+1);
      assert.equal(hit,row[8]);
      assert.deepEqual(approx,sim,from+' to '+to+' native step '+(i+1));
    }
    const bends=measureBends(map,src,run.steps);
    for(const [index,arc] of bends.entries()){
      if(!arc)continue;
      const route=index<2?arc.concat(run.steps.slice(span)):run.steps.slice(0,-span).concat(arc);
      const real={...src},prediction={...src};
      for(const [i,row] of route.entries()){
        assert.equal(exactStep(map,real,row[0],i+1,row[9]),row[8]);
        forecastStep(prediction,row,i+1);
        assert.deepEqual(prediction,real,from+' to '+to+' bend '+index+' native step '+(i+1));
      }
      assert.deepEqual(feet(real),feet(run.body));
    }
    paths.push([from,to,run.steps.map(encode).join(''),...bends.map(arc=>arc?.map(encode).join('')||'')]);
  }
  connect('stage','landing',descent);
  for(const list of [both,down])for(const chain of list){
    const keys=chain.split(' ');
    for(let i=1;i<keys.length;i++){
      connect(keys[i-1],keys[i]);
      if(list===both)connect(keys[i],keys[i-1]);
    }
  }
  const data={source:registration(map),points:[...nodes.values()].map(node=>pointFields.map(id=>node[id])),moves,paths};
  const graph=decodeRoutes(map,data);
  for(const id of graph.keys())for(const destination of graph.keys())
    if(nodes.get(destination).support!==stage.support||nodes.get(id).support===stage.support)
      assert(findPath(graph,id,destination),id+' cannot reach '+destination);
  const records=rows=>'[\n'+rows.map(r=>'  '+JSON.stringify(r)).join(',\n')+'\n]';
  const code='// Generated by tools/measure-demo-network.mjs. Two characters select a measured stride.\n'+
    'export const demoNetwork={source:'+JSON.stringify(data.source)+',\npoints:'+records(data.points)+
    ',\nmoves:'+records(moves)+',\npaths:'+records(paths)+'};\n';
  const file=new URL('../plate/demo-network.js',import.meta.url);
  if(process.argv.includes('--check'))assert.equal(await readFile(file,'utf8'),code);
  else await writeFile(file,code);
  console.log(graph.size,'places,',paths.length,'directed runs,',moves.length,'stride patterns');
}finally{game.destroy();}
