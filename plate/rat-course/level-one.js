// A single course object serves mounting, the actual Gravy field and local
// control. Leave the resident outside the heat and every prior tape alone.
import {pairedStartMap} from '../paired-starts.js';
import {survey} from '../recovered-blocks.js';
import {jungleModel,mountJungleWorld} from './ground.js';
import {levelOneStage,galleryGrid,levelOneId,levelOneFormation} from './level-one-stage.js';
export {levelOneId,levelOneFormation};

const worlds=new WeakMap();
let model;
const positions=[
 ['palm','reed','lower-arch','high-arch','doorstep','fern-1','fern-3','inside-2','inside-4'],
 ['high-fin','back-fin','liana','arch-step','wicket','cut-land','outer-rail','overlook','cut-return'],
 ['south','pale-bend','blade','nook','wall-turn','flint','outcrop','pearl','limestone']
];
export function bindLevelOne(jungle,race,source){
 // The high chicane is still accessible from the back fin. A shorter
 // ascending fork threads the hollow below the coil, with a clear view
 // of the arch on the outside of its bend.
 jungle.path('canopy-pass',['back-fin',
  ['liana',-2840,246,8740,486,414,'leaf',32,'raised'],
  ['fold',-3560,384,10630,535,462,'jade',36,'raised'],
  ['arch-step',-3260,422,12720,564,470,'leaf',36,'raised'],
  'wicket'],{width:i=>[0,280,251,293,310][i],tint:'moss',role:'forward',
   note:'Take the green lane below the coil or stay on the high chicane. Both meet at the wicket.'});
 jungle.arch('leaf-arch','arch-step','z',376,253,37,'oak',84,92);
 // Match the native 27-pickup field, including its denominations. Both
 // floor identity and elevation belong to the same raised surface.
 race.coins=positions.flatMap((names,i)=>names.map((name,j)=>{
  const {id,support,x,y,z}=jungle.axis(name);
  const {value}=source.coins[i*9+j];
  if(!support||y>=430)throw Error('Unraised pickup '+id);
  return {id,course:jungle.id,area:i+1,value,support,x,y,z};
 }));
 race.checkpoints=race.checkpoints.map((gate,i)=>({...gate,axis:'z',reverse:i===1}));
 race.entryFee=1;
}
export function levelOneMap(resident){
 const source=resident?.sharedJungle;
 if(!source)return;
 if(source.raceRecordId===levelOneId)
  return source.lineup?.formation===levelOneFormation&&resident.space?.terrainRevision===levelOneId&&
   resident.ratWorld===model&&model&&source.lineup===model.lineup?resident:undefined;
 if(!resident.worldFoundation||!resident.jungleGround||resident.ratWorld||
    source.raceRecordId!=='rat-001/super-s9-r11-1'||resident.space.terrainRevision!==survey.sha256||
    source.lineup?.formation||source.lineup?.seats?.length!==100||source.coins?.length!==27||source.checkpoints?.length!==3)return;
 if(!worlds.has(resident)){
  if(!model){
   const first=pairedStartMap(resident);
   if(!first)return;
   const geometry=levelOneStage(),lineup=galleryGrid(first.sharedJungle.lineup,geometry.space);
   model=jungleModel(source,geometry,lineup,(j,r)=>bindLevelOne(j,r,source));
  }
  worlds.set(resident,mountJungleWorld(resident,model,levelOneId));
 }
 return worlds.get(resident);
}
