import {createCourtyardMap} from './courtyard-map.js';
import {sharedJungleWorld} from './shared-jungle-world.js';
import {practiceGround} from './rat-course/ground.js';
import {createWorkshop} from './plate-workshop.js';
import {openWorkshopCommands} from './workshop-commands.js';
import {withWorkshopLock} from './workshop-revisions.js';
import {createPlateRenderer} from './plate-render.js';

export function openWorkshop(canvas,storage){
  const renderer=createPlateRenderer(canvas);
  const atlas=practiceGround(sharedJungleWorld(createCourtyardMap(null,true)));
  const commands=openWorkshopCommands({atlas,storage},{
    workshop:store=>createWorkshop({storage:store,atlas:true}),
    changed:renderer.mount,frameSelection:renderer.frameSelection,lock:withWorkshopLock
  });
  const start=new URLSearchParams(location.search).get('plate');
  commands.attach(start??commands.summary().selected??'rat-001-palm');
  let drag;
  canvas.addEventListener('pointerdown',e=>{
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,pan:e.shiftKey||e.button!==0,x:e.clientX,y:e.clientY};
  });
  canvas.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    renderer.navigate({[drag.pan?'pan':'orbit']:[e.clientX-drag.x,e.clientY-drag.y]});
    drag.x=e.clientX;drag.y=e.clientY;
  });
  canvas.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId)drag=null;});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    const z=renderer.inspect().zoom*Math.exp(-e.deltaY*.001);
    renderer.navigate({magnification:Math.min(1e6,Math.max(.000001,z))});
  },{passive:false});
  return Object.freeze({...commands,navigate:renderer.navigate,view:renderer.inspect});
}
