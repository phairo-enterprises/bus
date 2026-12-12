// The avatar origin comes from the rendered eye, including the current
// cinematic station and the renderer's own rounding. DOM planes project
// through the same focal length; text and key hits remain live.
export function hudPose(anchor,basis,actor,zoom,height){
  if(!anchor||!basis||!(zoom>0&&zoom<1)||!(anchor.radius>0))return null;
  const focal=height*.5*basis.projection.y;
  if(!(focal>0))return null;
  const length=Math.hypot(actor.lookX,actor.lookZ)||1;
  const across=(basis.right.x*actor.lookX+basis.right.z*actor.lookZ)/length;
  const up=(basis.up.x*actor.lookX+basis.up.z*actor.lookZ)/length;
  const pull=1-zoom;
  return {anchor,focal,zoom,depth:anchor.radius/16,
    yaw:pull*across*.42,pitch:pull*(up*.35-(actor.lookPitch||0)*.12),
    roll:pull*(actor.lookRoll||0)};
}

export function layerTransform(pose,left,top,depth,center=''){
  const {anchor,focal,zoom,yaw,pitch,roll}=pose;
  const x=anchor.x-left,y=anchor.y-top;
  return 'translate3d('+x+'px,'+y+'px,0) perspective('+focal+'px) '+
    'rotateZ('+roll+'rad) rotateX('+pitch+'rad) rotateY('+yaw+'rad) '+
    'translateZ('+(pose.depth*depth*(1-zoom))+'px) scale3d('+zoom+','+zoom+',1) '+
    'translate3d('+(-x)+'px,'+(-y)+'px,0)'+center;
}

export function createAvatarHud(root,renderer){
  const doc=root.ownerDocument;
  const attached=new Set();
  const detach=node=>{
    node.removeAttribute('data-avatar-plane');
    node.style.removeProperty('--avatar-transform');
    attached.delete(node);
  };
  function clear(){for(const node of attached)detach(node);}
  function update(actor,visible){
    if(!visible)return clear();
    const [view,,,zoom]=renderer.viewAngles();
    if(view!=='director'||zoom>=1)return clear();
    const pose=hudPose(renderer.mapAnchor(),renderer.opticalBasis(),actor,zoom,renderer.frameSource().clientHeight);
    if(!pose)return clear();
    const nodes=new Map();
    function add(selector,depth,scope=root){
      for(const el of scope.querySelectorAll(selector)){
        if(!el.offsetWidth||!el.offsetHeight)continue;
        let left=0,top=0;
        for(let p=el;p;p=p.offsetParent){left+=p.offsetLeft;top+=p.offsetTop;}
        const dock=el.classList.contains('observation-map')&&root.dataset.viewLayout==='second';
        // The compact minimap remains in its reserved strip even on pullback.
        const frame=dock?{...pose,anchor:{x:left+el.offsetWidth/2,y:top+el.offsetHeight/2}}:pose;
        const center=el.hasAttribute('data-loadout-placed')||el.classList.contains('cb-widget')||el.classList.contains('cb-stick')?
          ' translate(-50%,-50%)':el.id==='play-turn'?' translateX(-50%)':'';
        nodes.set(el,[depth,layerTransform(frame,left,top,depth,center)]);
      }
    }
    add('.command-board .cb-grid',5);
    add('.command-board .cb-stick',9);
    add('.cb-widgets .cb-widget',12);
    add('#toast,#play-turn,#playhud,#playbar',16);
    add('#map-dock .observation-map',-8);
    add('.cave-bumper > .bumper-edge,.cave-bumper > .bumper-handle',7,doc);
    for(const node of attached)if(!nodes.has(node))detach(node);
    for(const [node,[depth,matrix]] of nodes){
      if(!attached.has(node)){
        attached.add(node);node.dataset.avatarPlane=String(depth);
      }
      node.style.setProperty('--avatar-transform',matrix);
    }
  }
  return {update,clear};
}
