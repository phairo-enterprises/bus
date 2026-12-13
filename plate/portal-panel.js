import {locusReading as locusText} from './locus-canvas.js';
import {ARCHITECT_GATES,crossesAperture,portalExit} from './digital-portals.js';
import {worldToPlate,plateToWorld} from './world-coordinates.js';

export function createPortalOverlay(root,scene){
  const canvas=root.ownerDocument.createElement('canvas');
  canvas.setAttribute('aria-hidden','true');
  // Keep the bitmap at its intrinsic CSS size. The root also contains the map band.
  canvas.style.cssText='position:absolute;left:0;top:0;pointer-events:none;z-index:1';
  root.append(canvas);
  const ctx=canvas.getContext('2d');
  let painted=false;
  return (gates,project,show)=>{
    const hide=!show;
    if(canvas.hidden!==hide)canvas.hidden=hide;
    if(!show||!ctx)return;
    const w=scene.clientWidth,h=scene.clientHeight;
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    if(!w||!h)return;
    // An empty overlay stays transparent until a complete gate reaches the screen.
    if(painted){ctx.clearRect(0,0,w,h);painted=false;}
    for(const g of gates){
      const at=(dx,dy)=>{
        const p=worldToPlate((g.x+dx)/1000,(g.y+dy)/1000,g.z/1000);
        // The projection API raises a speech label 48 plate units above its anchor.
        return project({...p,y:p.y+48});
      };
      const centre=at(0,1050),top=at(0,2220);
      if(!centre||!top)continue;
      ctx.beginPath();let complete=true;
      for(let i=0;i<=20;i++){
        const a=i*Math.PI/10,s=at(880*Math.cos(a),1050+1170*Math.sin(a));
        if(!s){complete=false;break;}
        if(i)ctx.lineTo(s.x*w,s.y*h);else ctx.moveTo(s.x*w,s.y*h);
      }
      if(!complete)continue;
      const digital=g.kind==='digital';
      ctx.fillStyle=digital?'rgba(10,6,32,.72)':'rgba(18,63,59,.22)';
      ctx.strokeStyle=digital?'#cbb6fc':'#a3ead4';
      painted=true;
      ctx.lineWidth=2;ctx.fill();ctx.stroke();
      if(Math.abs(top.y-centre.y)*h<6)continue;
      ctx.font='600 12px monospace';ctx.textAlign='center';ctx.strokeStyle='#100f18';ctx.lineWidth=3;
      locusText.stroke(ctx,g.label,top.x*w,top.y*h-4);
      ctx.fillStyle='#fff';locusText.fill(ctx,g.label,top.x*w,top.y*h-4);
    }
  };
}

export function createLocalPortalWalk(game,notice){
  let last=null;
  return state=>{
    if(!state){last=null;return;}
    const metres=plateToWorld(state.actor.x,state.actor.y,state.actor.z);
    const pose={x:Math.round(metres.x*1000),y:Math.round(metres.y*1000),z:Math.round(metres.z*1000),
      arrival:state.arrival,warp:state.warpSequence};
    const prior=last;last=pose;
    if(!prior||prior.arrival!==pose.arrival||prior.warp!==pose.warp)return;
    const gate=ARCHITECT_GATES.find(g=>g.to&&crossesAperture(prior,pose,g));
    if(!gate)return;
    last=null;
    const exit=portalExit(gate.to,pose.z-prior.z);
    game.placeActor(worldToPlate(exit.x/1000,exit.y/1000,exit.z/1000),{arrival:true});
    notice(gate.to.label);
  };
}

export function portalPanel(world){
  const el=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
  const root=el('section'),status=el('p'),fields=el('div');
  status.setAttribute('role','status');
  root.append(el('p','Cross the Point trial in the cabinet court to earn the first placement. A point marks a race checkpoint. Complete a link by crossing its two points in order. A digital link also opens a walk-through portal to its owner’s hub.'),fields,status);
  root.append(el('p','The architect’s violet ring is in the western half of the cabinet court at X −12.6 m, Z −7.4 m. Walk through to the central berth at X −8.2 m, Z −5.35 m. Turn and cross the arrival ring to return.'));
  if(!world.live()){status.textContent='The architect’s two-way portal works on this device. Join the shared World to earn point, link, and digital portal uses.';return root;}
  let current,busy=false;
  async function send(command){
    if(busy)return;
    busy=true;fields.inert=true;
    try{
      const result=await world.portalCommand({...command,revision:current?.player.revision});
      current=result.view;display();
      status.textContent=result.stale?'Portal progress changed. Review the updated choices.':command.op==='list'?'':'Portal network updated.';
    }catch(error){status.textContent=error.message;}
    finally{busy=false;fields.inert=false;}
  }
  function field(title,input){
    const label=el('label',title);label.className='field-label';label.append(input);fields.append(label);return input;
  }
  function button(title,run){
    const b=el('button',title);b.type='button';b.className='panel-option';b.onclick=run;fields.append(b);return b;
  }
  function select(title,items){
    const list=el('select');
    for(const item of items)list.add(new Option(item.label,item.id));
    return field(title,list);
  }
  function display(){
    fields.replaceChildren();
    const {player:p,points,links,control,result,race}=current;
    fields.append(el('p',(p.trial?'Trial complete':'Point trial pending')+' · '+p.points+' points · '+p.links+' links · '+p.slots+'/12 hub berths'));
    fields.append(el('p','Earned visitor uses · Point '+p.pointUses+' · Link '+p.linkUses+' · Digital '+p.digitalUses));
    button(control?'Return to free movement':'Walk with verified portal timing',()=>send({op:'walk',enabled:!control}));
    fields.append(el('p','Approach a point on foot to start verified walking automatically. The trial is beside the cabinet aisles at World coordinates X −6.9 m, Z −10.2 m.'));
    const name=field('Portal or race name',el('input'));name.maxLength=48;
    button('Place a point here',()=>send({op:'point',label:name.value})).disabled=!p.trial||p.points>=1+p.pointUses;
    const starts=select('Start point',points.filter(g=>g.mine));
    const ends=select('Finish point',points);
    button('Connect points · 1 point-use credit',()=>send({op:'link',label:name.value,a:starts.value,b:ends.value})).disabled=!starts.value;
    if(links.length){
      const choice=select('Race link',links.map(l=>({...l,label:l.label+' · '+l.start+' → '+l.finish+(l.digital?' · digital':'')})));
      const req=el('input');req.type='checkbox';field('Require the digital crossing',req);
      button('Run the selected link',()=>send({op:'race',id:choice.value,requireDigital:req.checked}));
      button('Upgrade link · 1 point and 2 link-use credits',()=>send({op:'digital',id:choice.value}));
    }
    if(race){fields.append(el('p','Active race · '+race.label));button('End race',()=>send({op:'cancel'}));}
    if(result)fields.append(el('p',result.label+' · '+(result.milliseconds/1000).toFixed(2)+' s'+(result.requiredDigital?' · digital crossing verified':'')));
    const owned=[...points,...links].filter(g=>g.mine);
    if(owned.length){
      const target=select('Manage access',owned),open=el('input');open.type='checkbox';
      const fill=()=>{open.checked=Boolean(owned.find(x=>x.id===target.value)?.open);};fill();target.onchange=fill;
      field('Open for public use',open);
      const member=field('Share use and linking with an online player',el('input'));member.maxLength=20;
      const clear=el('input');clear.type='checkbox';field('Clear previous shares',clear);
      button('Save access',()=>send({op:'access',id:target.value,open:open.checked,member:member.value.trim(),clearShared:clear.checked}));
    }
    button('Refresh portal records',()=>send({op:'list'}));
  }
  void send({op:'list'});return root;
}
