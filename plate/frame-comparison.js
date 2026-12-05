// Copy synchronously before WebGL presents or reuses its default framebuffer.
export function copyComparisonFrame(source){
  const copy=source.ownerDocument.createElement('canvas');
  copy.width=source.width;copy.height=source.height;
  copy.getContext('2d',{alpha:false}).drawImage(source,0,0);
  return copy;
}

export function comparisonPanel(fields,sphere,button){
  const doc=fields.ownerDocument,root=doc.createElement('section'),actions=doc.createElement('div');
  const view=doc.createElement('div'),sample=doc.createElement('output');
  root.className='frame-comparison';actions.className='comparison-actions';
  sample.textContent=fields.width+' × '+fields.height+' px · Select a pixel to compare RGB values.';
  const frames=new Map([['Fields',fields],['Outer sphere',sphere]]);
  function select(name){
    if(!frames.has(name)){
      const difference=copyComparisonFrame(fields),ctx=difference.getContext('2d');
      ctx.globalCompositeOperation='difference';ctx.drawImage(sphere,0,0);
      frames.set(name,difference);
    }
    const image=frames.get(name);
    image.setAttribute('aria-label',name+' at the captured pose');
    view.replaceChildren(image);
    for(const control of actions.children)control.setAttribute('aria-pressed',String(control.textContent===name));
  }
  for(const name of ['Fields','Outer sphere','Difference'])actions.append(button(name,()=>select(name)));
  view.addEventListener('click',event=>{
    const image=view.firstChild,rect=image.getBoundingClientRect();
    if(!rect.width || !rect.height)return;
    const x=Math.min(fields.width-1,Math.max(0,Math.floor((event.clientX-rect.left)*fields.width/rect.width)));
    const y=Math.min(fields.height-1,Math.max(0,Math.floor((event.clientY-rect.top)*fields.height/rect.height)));
    try{
      const rgb=canvas=>Array.from(canvas.getContext('2d').getImageData(x,y,1,1).data.subarray(0,3)).join(', ');
      sample.textContent='('+x+', '+y+') · Fields RGB ('+rgb(fields)+') · Outer sphere RGB ('+rgb(sphere)+')';
    }catch(error){
      if(error.name!=='SecurityError')throw error;
      sample.textContent='Pixel readback is restricted for this frame.';
    }
  });
  select('Fields');root.append(actions,view,sample);return root;
}
