// Coordinates are plate units. Overview uses north at the top. Both
// driving views rotate around the avatar. Relief and ink share this fit.
const frames=new WeakMap();
function overview(model,n,glass,tour){
 let memo=frames.get(model);
 if(!memo)frames.set(model,memo=new Map());
 const key=tour?201:glass?100+n:n;
 if(memo.has(key))return memo.get(key);
 const {table,districts}=model.atlas,t=table[n-1];
 let {minX,maxX,minZ,maxZ,top,bottom}=t.extent;
 // The glass includes the entire next junction in each direction.
 // Focusing closes in on the local track including its wider detours.
 if((glass||tour)&&n!==87){
  const include=p=>{
   minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);
   minZ=Math.min(minZ,p.z);maxZ=Math.max(maxZ,p.z);
   top=Math.min(top,p.y);bottom=Math.max(bottom,p.y);
  };
  for(const d of districts)if(d.a===n||d.b===n)for(const p of d.through)include(p);
  if(tour)for(const p of tour)include(p);
  else for(const k of t.adjacent)include(table[k-1].entry);
 }
 const box={x:(minX+maxX)/2,y:(top+bottom)/2,z:(minZ+maxZ)/2,
  w:Math.max(1600,maxX-minX),h:Math.max(1200,(maxZ-minZ)*.86+(bottom-top)*.18)};
 memo.set(key,box);return box;
}
export function atlasFrame(model,state,width,height){
 const follow=!!state.actor&&(state.layer==='avatar'||state.layer==='inside');
 const glass=state.layer==='glass',box=follow?state.actor:overview(model,state.selected,glass,state.tour?state.plan:null);
 const scale=follow?Math.min(width/3600,height/2270):
  Math.min((width-(glass?134:92))/box.w,(height-(glass?98:66))/box.h);
 const angle=follow?Math.atan2(box.lookX,box.lookZ):Math.PI;
 const sin=follow?Math.sin(angle):0,cos=follow?Math.cos(angle):-1;
 function point(x,y,z){
  const u=x-box.x,v=z-box.z,altitude=(y-box.y)*.18;
  return [width*.5+(-u*cos+v*sin)*scale,
   height*(follow?.605:.5)+((-u*sin-v*cos)*.86+altitude)*scale];
 }
 return {point,trace:p=>point(p.x,p.y,p.z),scale,follow,box};
}
